import { EXAMS, EXAM_IDS, isFreeExam, parseMockId, type ExamId } from "../domain/exams.ts";
import { isFreeMock } from "../domain/mockAccess.ts";
import { LANGUAGES, LANGUAGE_CODES, type LanguageCode } from "../i18n/languages.ts";
import type { Content, MockEntry, Passage, Question } from "./model.ts";

export const AUDIT_CATEGORIES = ["technical", "missing_material", "needs_verification", "teaching_risk"] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CHECKS = {
  group_unavailable: "technical",
  listening_no_audio_source: "technical",
  mock_question_missing: "technical",
  mock_question_unavailable: "technical",
  required_explanation_missing: "technical",
  optional_explanation_missing: "missing_material",
  listening_no_transcript: "missing_material",
  photograph_no_image: "missing_material",
  listening_manual_audio: "needs_verification",
  source_suspect: "needs_verification",
  answer_only_translation: "missing_material",
  answer_only_explanation: "teaching_risk",
  duplicate_question: "teaching_risk",
  duplicate_stem: "teaching_risk",
  duplicate_passage: "teaching_risk",
  question_in_multiple_mocks: "teaching_risk",
} as const satisfies Record<string, AuditCategory>;

export type AuditCheck = keyof typeof AUDIT_CHECKS;

export const AUDIT_CHECK_IDS = Object.keys(AUDIT_CHECKS) as AuditCheck[];

export type AuditItem = {
  id: string;
  exam: ExamId;
  level: string;
  section: string;
  questionType: string;
  file: string;
  row: number;
  isFree: boolean;
  mocks: string[];
  check: AuditCheck;
  category: AuditCategory;
  detail: string;
};

export type ScopeCount = { exam: ExamId; level: string; status: "live" | "coming_soon"; active: number; inactive: number };

export type MockOverlap = {
  mockId: string;
  exam: ExamId;
  level: string;
  firstSet: boolean;
  freeExam: boolean;
  questions: number;
  inPracticePool: number;
  freeInPractice: number;
  sharedWithOtherMocks: number;
};

export type MockMembership = { mockId: string; position: number; questionId: string; inPracticePool: boolean; isFree: boolean };

export type AuditReport = {
  scope: { audited: number; inactiveExcluded: number; comingSoonExcluded: number; byLevel: ScopeCount[] };
  items: AuditItem[];
  checkCounts: Record<AuditCheck, number>;
  categoryQuestionCounts: Record<AuditCategory, number>;
  flaggedQuestions: number;
  mockOverlap: MockOverlap[];
  mockMembership: MockMembership[];
};

export function isFreeAccessMock(mockId: string): boolean {
  const owner = parseMockId(mockId);
  return owner !== null && (isFreeExam(owner.exam) || isFreeMock(mockId));
}

const ANSWER_PREFIXES: Readonly<Record<LanguageCode, RegExp>> = {
  en: /^(?:the\s+)?correct\s+answer\s*(?:is|:)?\s*:?\s*\(?[1-4A-D]\)?/i,
  ja: /^正解は\s*[（(]?[1-4A-D][)）]?(?:番)?/,
  zh: /^(?:正确答案|正確答案|答案)\s*(?:为|是|為)?\s*[:：]?\s*[（(]?[1-4A-D][)）]?/,
  vi: /^đáp\s+án\s+(?:đúng\s+)?(?:là\s*)?:?\s*\(?[1-4A-D]\)?/i,
};

const OPENING_QUOTE = /^\s*[「『(（"]?/;
const CLOSING_QUOTE = /^[」』)）"]?/;
const CITATION_PARENTHESES = /[（(][^（）()]*(?:JLPT|TOEIC|日本語能力試験|(?:19|20)\d{2}\s*[-./年]\s*\d{1,2})[^（）()]*[）)]/gi;
const EXAM_CITATION = /(?:JLPT|TOEIC|日本語能力試験)\s*(?:N[1-5])?\s*(?:19|20)\d{2}\s*[-./年]\s*\d{1,2}月?(?:\s*[·・]\s*[^.。]*)?/gi;
const TEMPLATE_RESIDUE_LIMIT = 4;

function plainText(markup: string): string {
  return markup.replace(/\{([^{}|]+)\|[^{}]+\}/g, "$1").replace(/\[\[|\]\]/g, "");
}

function stripLeadingChoice(rest: string, answerChoice: string): string {
  const opening = OPENING_QUOTE.exec(rest)![0];
  const afterOpening = rest.slice(opening.length);
  for (const choice of [answerChoice.trim(), plainText(answerChoice).trim()]) {
    if (choice !== "" && afterOpening.startsWith(choice)) {
      const remaining = afterOpening.slice(choice.length);
      return remaining.slice(CLOSING_QUOTE.exec(remaining)![0].length);
    }
  }
  return rest;
}

export function isAnswerOnlyExplanation(text: string, language: LanguageCode, answerChoice = ""): boolean {
  const trimmed = text.trim();
  const prefix = ANSWER_PREFIXES[language].exec(trimmed);
  if (!prefix) return false;
  const rest = stripLeadingChoice(trimmed.slice(prefix[0].length), answerChoice);
  const residue = rest.replace(CITATION_PARENTHESES, "").replace(EXAM_CITATION, "").replace(/[\s\p{P}\p{S}]/gu, "");
  return residue.length <= TEMPLATE_RESIDUE_LIMIT;
}

const SESSION_TAG = /^(?:19|20)\d{2}[-./年](?:0?[1-9]|1[0-2])月?$/;
const SOURCE_TAG = /真题|真題|過去問|本試験|本番|官方|公式問題|past\s*(?:paper|exam|test)|official|leak/i;
const SESSION_CITATION = /(?:JLPT|TOEIC|日本語能力試験|能力考)[^\n]{0,16}?(?:19|20)\d{2}\s*[-./年]\s*(?:0?[1-9]|1[0-2])/i;

export function sourceSignals(question: Pick<Question, "tags" | "explanations">): string[] {
  const signals: string[] = [];
  for (const tag of question.tags) {
    if (SESSION_TAG.test(tag)) signals.push(`tag:session:${tag}`);
    else if (SOURCE_TAG.test(tag)) signals.push(`tag:${tag}`);
  }
  const cited = LANGUAGE_CODES.filter((language) => SESSION_CITATION.test(question.explanations[language] ?? ""));
  if (cited.length > 0) signals.push(`explanation_cites_session:${cited.join("/")}`);
  return signals;
}

export function normalizeText(markup: string): string {
  return plainText(markup)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

const STEM_TEMPLATE_SHARE = 3;

function isLive(exam: ExamId): boolean {
  return EXAMS[exam].status === "live";
}

function emptyRecord<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

function scopeCounts(content: Content): ScopeCount[] {
  const counts = new Map<string, ScopeCount>();
  for (const exam of EXAM_IDS) {
    for (const level of EXAMS[exam].levels) {
      counts.set(`${exam}/${level}`, { exam, level, status: EXAMS[exam].status, active: 0, inactive: 0 });
    }
  }
  for (const question of content.questions) {
    const count = counts.get(`${question.exam}/${question.level}`)!;
    if (question.isActive) count.active += 1;
    else count.inactive += 1;
  }
  return [...counts.values()].filter((count) => count.active + count.inactive > 0);
}

export function auditContent(content: Content): AuditReport {
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  const questionsById = new Map(content.questions.map((question) => [question.id, question]));
  const audited = content.questions.filter((question) => question.isActive && isLive(question.exam));
  const liveMockEntries = content.mockEntries.filter((entry) => isLive(entry.exam));
  const mocksByQuestion = new Map<string, string[]>();
  for (const entry of liveMockEntries) {
    const mocks = mocksByQuestion.get(entry.questionId) ?? [];
    if (!mocks.includes(entry.mockId)) mocks.push(entry.mockId);
    mocksByQuestion.set(entry.questionId, mocks);
  }
  const generatedAudio = new Set(
    content.passages
      .filter((passage) => passage.isActive && passage.transcript !== null)
      .map((passage) => passage.audioId ?? passage.id),
  );

  const items: AuditItem[] = [];
  const flag = (question: Question, check: AuditCheck, detail: string) => {
    items.push({
      id: question.id,
      exam: question.exam,
      level: question.level,
      section: question.section,
      questionType: question.questionType,
      file: question.source.file,
      row: question.source.row,
      isFree: question.isFree,
      mocks: [...(mocksByQuestion.get(question.id) ?? [])].sort(),
      check,
      category: AUDIT_CHECKS[check],
      detail,
    });
  };

  for (const question of audited) {
    const group: Passage | null = question.group ? (passages.get(question.group.id) ?? null) : null;
    if (question.group && (!group || !group.isActive)) {
      flag(question, "group_unavailable", `${question.group.id} ${group ? "is inactive" : "is missing"}`);
    }

    const missingRequired = LANGUAGE_CODES.filter((language) => LANGUAGES[language].explanationRequired && !question.explanations[language]);
    const missingOptional = LANGUAGE_CODES.filter((language) => !LANGUAGES[language].explanationRequired && !question.explanations[language]);
    if (missingRequired.length > 0) flag(question, "required_explanation_missing", missingRequired.join("/"));
    if (missingOptional.length > 0) flag(question, "optional_explanation_missing", missingOptional.join("/"));

    const templated = LANGUAGE_CODES.filter((language) => {
      const text = question.explanations[language];
      return text !== undefined && isAnswerOnlyExplanation(text, language, question.choices[question.answer - 1]);
    });
    if (templated.length > 0) {
      const present = LANGUAGE_CODES.filter((language) => question.explanations[language] !== undefined);
      const check = templated.length === present.length ? "answer_only_explanation" : "answer_only_translation";
      flag(question, check, `${templated.join("/")} of ${present.join("/")}`);
    }

    const signals = sourceSignals(question);
    if (signals.length > 0) flag(question, "source_suspect", signals.join(" "));

    if (question.section === "LIS") {
      const groupAudio = group?.isActive ? group.audioId : null;
      if (question.audioId === null && groupAudio === null) {
        flag(question, "listening_no_audio_source", "no audio_id on the question or an active group");
      } else if (question.audioId !== null && !generatedAudio.has(question.audioId)) {
        flag(question, "listening_manual_audio", `${question.audioId} has no active transcript; R2 presence not checked offline`);
      } else if (question.audioId === null && group?.isActive && group.transcript === null) {
        flag(question, "listening_no_transcript", `${group.id} has audio_id but no transcript; R2 presence not checked offline`);
      }
    }

    if (question.questionType === "toeic_photographs" && question.imageId === null && !group?.imageId) {
      flag(question, "photograph_no_image", group?.body ? `${group.id} describes the scene in text` : "no image_id");
    }

    const mocks = mocksByQuestion.get(question.id) ?? [];
    if (mocks.length > 1) flag(question, "question_in_multiple_mocks", mocks.join(" "));
  }

  const contextOf = (question: Question): string => {
    const own = question.audioId ? `audio:${question.audioId}` : "";
    if (!question.group) return own;
    const passage = passages.get(question.group.id);
    const text = passage ? normalizeText(passage.transcript ?? passage.body ?? "") : "";
    return text !== "" ? `${own}#${text}` : `${own}#group:${question.group.id}`;
  };
  const fullSignatures = new Map<string, Question[]>();
  const stemSignatures = new Map<string, Question[]>();
  for (const question of audited) {
    const choices = question.choices.map(normalizeText).sort().join("|");
    const stem = normalizeText(question.stem);
    pushTo(fullSignatures, `${question.exam}#${stem}#${choices}#${contextOf(question)}`, question);
    if (question.group === null && question.section !== "LIS" && stem !== "") pushTo(stemSignatures, `${question.exam}#${stem}`, question);
  }
  const duplicateIds = new Set<string>();
  for (const group of fullSignatures.values()) {
    if (group.length < 2) continue;
    for (const question of group) {
      duplicateIds.add(question.id);
      flag(question, "duplicate_question", `same stem, choices and passage as ${others(group, question)}`);
    }
  }
  for (const group of stemSignatures.values()) {
    if (group.length < 2 || group.length > STEM_TEMPLATE_SHARE || group.every((question) => duplicateIds.has(question.id))) continue;
    for (const question of group) {
      if (!duplicateIds.has(question.id)) flag(question, "duplicate_stem", `same stem as ${others(group, question)}`);
    }
  }

  const passageUsers = new Map<string, Question[]>();
  for (const question of audited) {
    if (question.group) pushTo(passageUsers, question.group.id, question);
  }
  const passageSignatures = new Map<string, Passage[]>();
  for (const passageId of passageUsers.keys()) {
    const passage = passages.get(passageId);
    if (!passage?.isActive) continue;
    const text = normalizeText(passage.transcript ?? passage.body ?? "");
    if (text !== "") pushTo(passageSignatures, `${passage.exam}#${text}`, passage);
  }
  for (const group of passageSignatures.values()) {
    if (group.length < 2) continue;
    for (const passage of group) {
      const peers = group.filter((other) => other.id !== passage.id).map((other) => other.id).join(" ");
      for (const question of passageUsers.get(passage.id) ?? []) {
        flag(question, "duplicate_passage", `${passage.id} has the same text as ${peers}`);
      }
    }
  }

  const entriesByMock = new Map<string, MockEntry[]>();
  for (const entry of liveMockEntries) pushTo(entriesByMock, entry.mockId, entry);
  const unavailableMocks = new Map<string, string[]>();
  const missingMocks = new Map<string, MockEntry[]>();
  const mockOverlap: MockOverlap[] = [];
  const mockMembership: MockMembership[] = [];
  for (const [mockId, entries] of [...entriesByMock].sort(([a], [b]) => a.localeCompare(b))) {
    const { exam, level } = entries[0];
    let inPracticePool = 0;
    let freeInPractice = 0;
    let sharedWithOtherMocks = 0;
    for (const entry of [...entries].sort((a, b) => a.position - b.position)) {
      const question = questionsById.get(entry.questionId);
      const active = question?.isActive === true;
      mockMembership.push({ mockId, position: entry.position, questionId: entry.questionId, inPracticePool: active, isFree: question?.isFree ?? false });
      if (!question) pushTo(missingMocks, entry.questionId, entry);
      else if (!active) pushTo(unavailableMocks, question.id, mockId);
      if (!active) continue;
      inPracticePool += 1;
      if (question.isFree) freeInPractice += 1;
      if ((mocksByQuestion.get(question.id) ?? []).length > 1) sharedWithOtherMocks += 1;
    }
    mockOverlap.push({
      mockId,
      exam,
      level,
      firstSet: isFreeMock(mockId),
      freeExam: isFreeExam(exam),
      questions: entries.length,
      inPracticePool,
      freeInPractice,
      sharedWithOtherMocks,
    });
  }
  for (const [questionId, mockIds] of unavailableMocks) {
    flag(questionsById.get(questionId)!, "mock_question_unavailable", `inactive question used by ${[...new Set(mockIds)].sort().join(" ")}`);
  }
  for (const [questionId, entries] of missingMocks) {
    const first = entries[0];
    items.push({
      id: questionId,
      exam: first.exam,
      level: first.level,
      section: "",
      questionType: "",
      file: first.source.file,
      row: first.source.row,
      isFree: false,
      mocks: [...new Set(entries.map((entry) => entry.mockId))].sort(),
      check: "mock_question_missing",
      category: AUDIT_CHECKS.mock_question_missing,
      detail: "not defined in any question CSV",
    });
  }

  items.sort((a, b) => a.id.localeCompare(b.id) || AUDIT_CHECK_IDS.indexOf(a.check) - AUDIT_CHECK_IDS.indexOf(b.check));

  const checkSets = new Map<AuditCheck, Set<string>>(AUDIT_CHECK_IDS.map((check) => [check, new Set()]));
  const categorySets = new Map<AuditCategory, Set<string>>(AUDIT_CATEGORIES.map((category) => [category, new Set()]));
  for (const item of items) {
    checkSets.get(item.check)!.add(item.id);
    categorySets.get(item.category)!.add(item.id);
  }
  const checkCounts = emptyRecord(AUDIT_CHECK_IDS);
  for (const [check, ids] of checkSets) checkCounts[check] = ids.size;
  const categoryQuestionCounts = emptyRecord(AUDIT_CATEGORIES);
  for (const [category, ids] of categorySets) categoryQuestionCounts[category] = ids.size;

  return {
    scope: {
      audited: audited.length,
      inactiveExcluded: content.questions.filter((question) => !question.isActive && isLive(question.exam)).length,
      comingSoonExcluded: content.questions.filter((question) => !isLive(question.exam)).length,
      byLevel: scopeCounts(content),
    },
    items,
    checkCounts,
    categoryQuestionCounts,
    flaggedQuestions: new Set(items.map((item) => item.id)).size,
    mockOverlap,
    mockMembership,
  };
}

function others(group: Question[], question: Question): string {
  return group
    .filter((other) => other.id !== question.id)
    .map((other) => other.id)
    .join(" ");
}
