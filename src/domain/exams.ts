export const EXAM_IDS = ["jlpt", "toeic", "itpassport", "eiken"] as const;

export type ExamId = (typeof EXAM_IDS)[number];

export const EXAM_CATEGORIES = ["language", "it", "finance", "qualification", "admission"] as const;

export type ExamCategory = (typeof EXAM_CATEGORIES)[number];

export type ExamSample = { questionId: string; label: string };

export type ExamDefinition = {
  id: ExamId;
  category: ExamCategory;
  searchTerms: readonly string[];
  sample: ExamSample | null;
  targets: readonly string[];
  startingTarget: string | null;
  firstSet: ((target: string) => string) | null;
  questionLanguage: "ja" | "en";
  status: "live" | "coming_soon";
  pricing: "free" | "paid";
  levels: readonly string[];
  sections: readonly string[];
  idPrefix: (level: string) => string;
  mockPrefix: (level: string) => string;
  levelScope: ((level: string) => string) | null;
  choiceMarkers: readonly string[];
};

const NUMBER_MARKERS = ["1", "2", "3", "4"] as const;
const LETTER_MARKERS = ["A", "B", "C", "D"] as const;
const KATAKANA_MARKERS = ["ア", "イ", "ウ", "エ"] as const;

export const EXAMS: Record<ExamId, ExamDefinition> = {
  jlpt: {
    id: "jlpt",
    category: "language",
    searchTerms: ["日语", "日本語", "日本語能力試験", "日语能力考", "能力考", "日检", "日檢", "japanese", "tiếng nhật", "nhật ngữ"],
    sample: { questionId: "N2-GRA-0001", label: "JLPT N2" },
    targets: ["n5", "n4", "n3", "n2", "n1"],
    startingTarget: "n2",
    firstSet: (target) => `/jlpt/${target}/practice/gra?set=10`,
    questionLanguage: "ja",
    status: "live",
    pricing: "paid",
    levels: ["n5", "n4", "n3", "n2", "n1"],
    sections: ["VOC", "GRA", "REA", "LIS"],
    idPrefix: (level) => level.toUpperCase(),
    mockPrefix: (level) => level,
    levelScope: (level) => `level:${level}`,
    choiceMarkers: NUMBER_MARKERS,
  },
  toeic: {
    id: "toeic",
    category: "language",
    searchTerms: ["托业", "多益", "英语", "英語", "トーイック", "english", "tiếng anh"],
    sample: { questionId: "TOEIC-REA-0002", label: "TOEIC Part 5" },
    targets: ["500", "600", "700", "800", "900"],
    startingTarget: "700",
    firstSet: (target) => `/toeic/practice/part-5?set=10&target=${target}`,
    questionLanguage: "en",
    status: "live",
    pricing: "free",
    levels: ["all"],
    sections: ["LIS", "REA"],
    idPrefix: () => "TOEIC",
    mockPrefix: () => "toeic",
    levelScope: null,
    choiceMarkers: LETTER_MARKERS,
  },
  itpassport: {
    id: "itpassport",
    category: "it",
    searchTerms: ["ITパスポート", "iパス", "it护照", "信息技术"],
    sample: null,
    targets: [],
    startingTarget: null,
    firstSet: null,
    questionLanguage: "ja",
    status: "coming_soon",
    pricing: "free",
    levels: ["all"],
    sections: ["STR", "MGT", "TEC"],
    idPrefix: () => "ITPASS",
    mockPrefix: () => "itpassport",
    levelScope: null,
    choiceMarkers: KATAKANA_MARKERS,
  },
  eiken: {
    id: "eiken",
    category: "language",
    searchTerms: ["英检", "英検", "英檢", "実用英語技能検定", "英语", "英語", "english", "tiếng anh"],
    sample: null,
    targets: [],
    startingTarget: null,
    firstSet: null,
    questionLanguage: "en",
    status: "coming_soon",
    pricing: "paid",
    levels: ["3", "pre2", "pre2plus", "2", "pre1", "1"],
    sections: ["REA", "LIS", "WRI"],
    idPrefix: (level) => `EIKEN-${level.toUpperCase()}`,
    mockPrefix: (level) => `eiken-${level}`,
    levelScope: (level) => `level:eiken:${level}`,
    choiceMarkers: NUMBER_MARKERS,
  },
};

export function isFreeExam(exam: ExamId): boolean {
  return EXAMS[exam].pricing === "free";
}

export function parseExamId(value: string): ExamId | null {
  return (EXAM_IDS as readonly string[]).includes(value) ? (value as ExamId) : null;
}

export type ExamLevel = { exam: ExamId; level: string };

export type ContentIdKind = "question" | "passage" | "word" | "grammar";

export type ContentId = ExamLevel & { kind: ContentIdKind; section: string | null };

const examLevelByIdPrefix = new Map<string, ExamLevel>(
  EXAM_IDS.flatMap((exam) => EXAMS[exam].levels.map((level) => [EXAMS[exam].idPrefix(level), { exam, level }] as const)),
);

const examLevelByMockPrefix = new Map<string, ExamLevel>(
  EXAM_IDS.flatMap((exam) => EXAMS[exam].levels.map((level) => [EXAMS[exam].mockPrefix(level), { exam, level }] as const)),
);

const contentIdPattern = /^(.+)-([A-Z]{3,4})-([0-9]{4}|G[0-9]{3})$/;
const mockIdPattern = /^(.+)-([0-9]{2})$/;

export function isExamLevel(exam: ExamId, level: string): boolean {
  return EXAMS[exam].levels.includes(level);
}

export function parseContentId(id: string): ContentId | null {
  const match = contentIdPattern.exec(id);
  if (!match) return null;
  const owner = examLevelByIdPrefix.get(match[1]);
  if (!owner) return null;
  const [, , code, number] = match;
  if (code === "WORD" || code === "GRAM") {
    return number.startsWith("G") ? null : { ...owner, kind: code === "WORD" ? "word" : "grammar", section: null };
  }
  if (!EXAMS[owner.exam].sections.includes(code)) return null;
  return { ...owner, kind: number.startsWith("G") ? "passage" : "question", section: code };
}

export function parseMockId(id: string): ExamLevel | null {
  const match = mockIdPattern.exec(id);
  return match ? (examLevelByMockPrefix.get(match[1]) ?? null) : null;
}

export function exampleContentId(exam: ExamId, level: string, section: string, number = "0001"): string {
  return `${EXAMS[exam].idPrefix(level)}-${section}-${number}`;
}

export function examOfQuestion(questionId: string): ExamId {
  return parseContentId(questionId)?.exam ?? "jlpt";
}
