export const EXAM_IDS = ["jlpt", "toeic", "itpassport", "eiken"] as const;

export type ExamId = (typeof EXAM_IDS)[number];

export type ExamDefinition = {
  id: ExamId;
  questionLanguage: "ja" | "en";
  status: "live" | "coming_soon";
  levels: readonly string[];
  sections: readonly string[];
  idPrefix: (level: string) => string;
  mockPrefix: (level: string) => string;
  levelScope: ((level: string) => string) | null;
};

export const EXAMS: Record<ExamId, ExamDefinition> = {
  jlpt: {
    id: "jlpt",
    questionLanguage: "ja",
    status: "live",
    levels: ["n5", "n4", "n3", "n2", "n1"],
    sections: ["VOC", "GRA", "REA", "LIS"],
    idPrefix: (level) => level.toUpperCase(),
    mockPrefix: (level) => level,
    levelScope: (level) => `level:${level}`,
  },
  toeic: {
    id: "toeic",
    questionLanguage: "en",
    status: "coming_soon",
    levels: ["all"],
    sections: ["LIS", "REA"],
    idPrefix: () => "TOEIC",
    mockPrefix: () => "toeic",
    levelScope: null,
  },
  itpassport: {
    id: "itpassport",
    questionLanguage: "ja",
    status: "coming_soon",
    levels: ["all"],
    sections: ["STR", "MGT", "TEC"],
    idPrefix: () => "ITPASS",
    mockPrefix: () => "itpassport",
    levelScope: null,
  },
  eiken: {
    id: "eiken",
    questionLanguage: "en",
    status: "coming_soon",
    levels: ["3", "pre2", "pre2plus", "2", "pre1", "1"],
    sections: ["REA", "LIS", "WRI"],
    idPrefix: (level) => `EIKEN-${level.toUpperCase()}`,
    mockPrefix: (level) => `eiken-${level}`,
    levelScope: (level) => `level:eiken:${level}`,
  },
};

export function parseExamId(value: string): ExamId | null {
  return (EXAM_IDS as readonly string[]).includes(value) ? (value as ExamId) : null;
}
