import { EXAMS, parseContentId, type ExamId } from "./exams.ts";
import type { MockScoreResult } from "./jlptScore.ts";
import { mockPath, parseMockTarget } from "./mockExam.ts";
import { toeicPartOfQuestionType, type ToeicPartNumber } from "./toeic.ts";
import type { ToeicMockScore } from "./toeicScore.ts";
import { jstDay } from "../practice/progress.ts";

export type LevelBreakdownRow = {
  kind: "level";
  level: string;
  attempts: number;
  correct: number;
  vocabMastered: number;
  grammarMastered: number;
};

export type PartBreakdownRow = {
  kind: "part";
  part: ToeicPartNumber;
  attempts: number;
  correct: number;
};

export type ExamBreakdownRow = LevelBreakdownRow | PartBreakdownRow;

export type RecentMock =
  | { exam: "jlpt"; id: string; mockId: string; href: string; submittedAt: string; totalScore: number; totalMax: number; passed: boolean }
  | { exam: Exclude<ExamId, "jlpt">; id: string; mockId: string; href: string; submittedAt: string; correct: number; total: number };

export type ExamAttemptRow = {
  question_id: string;
  is_correct: boolean;
  answered_at: string;
  question_type?: string | null;
};

export type ExamProgressRow = {
  item_type: string;
  item_id: string;
  status: string;
};

export type ExamMockRow = {
  id: string;
  mock_id: string;
  submitted_at: string | null;
  score: unknown;
};

export type ExamPersonalStats = {
  exam: ExamId;
  totalAttempts: number;
  accuracyPercent: number;
  vocabMastered: number;
  grammarMastered: number;
  breakdown: ExamBreakdownRow[];
  dailyActivity: { day: string; count: number }[];
  recentMocks: RecentMock[];
};

export type LocalBreakdownRow =
  | { kind: "level"; level: string; practiced: number; vocabMastered: number; grammarMastered: number }
  | { kind: "part"; part: ToeicPartNumber; practiced: number };

export type LocalExamStats = {
  exam: ExamId;
  practiced: number;
  vocabMastered: number;
  grammarMastered: number;
  breakdown: LocalBreakdownRow[];
};

export function recentMocksForExam(exam: ExamId, rows: readonly ExamMockRow[], limit = 5): RecentMock[] {
  const results: RecentMock[] = [];
  for (const row of rows) {
    const target = parseMockTarget(row.mock_id);
    if (!target || target.exam !== exam || !row.submitted_at || !row.score) continue;
    const base = { id: row.id, mockId: row.mock_id, href: `${mockPath(target)}/result/${row.id}`, submittedAt: row.submitted_at };
    if (target.exam === "jlpt") {
      const score = row.score as MockScoreResult;
      results.push({ ...base, exam: "jlpt", totalScore: score.totalScore, totalMax: score.totalMax, passed: score.passed });
    } else {
      const sections = (row.score as ToeicMockScore).sections ?? [];
      results.push({
        ...base,
        exam: target.exam,
        correct: sections.reduce((sum, section) => sum + section.correct, 0),
        total: sections.reduce((sum, section) => sum + section.total, 0),
      });
    }
    if (results.length >= limit) break;
  }
  return results;
}

export function buildExamPersonalStats(
  exam: ExamId,
  attempts: readonly ExamAttemptRow[],
  progress: readonly ExamProgressRow[],
  mocks: readonly ExamMockRow[],
  nowMs = Date.now(),
): ExamPersonalStats {
  const examAttempts = attempts.filter((row) => parseContentId(row.question_id)?.exam === exam);
  const examProgress = progress.filter((row) => row.status === "mastered" && parseContentId(row.item_id)?.exam === exam);
  const dayCounts = new Map<string, number>();
  let correct = 0;

  for (const row of examAttempts) {
    if (row.is_correct) correct += 1;
    const ms = Date.parse(row.answered_at);
    if (!Number.isNaN(ms)) {
      const dayKey = jstDay(ms);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);
    }
  }

  const dailyActivity = Array.from({ length: 7 }, (_, index) => {
    const day = jstDay(nowMs - (6 - index) * 86_400_000);
    return { day, count: dayCounts.get(day) ?? 0 };
  });

  const vocabMastered = examProgress.filter((item) => item.item_type === "vocab").length;
  const grammarMastered = examProgress.filter((item) => item.item_type === "grammar").length;
  const breakdown = buildBreakdown(exam, examAttempts, examProgress);

  return {
    exam,
    totalAttempts: examAttempts.length,
    accuracyPercent: examAttempts.length > 0 ? Math.round((correct / examAttempts.length) * 100) : 0,
    vocabMastered,
    grammarMastered,
    breakdown,
    dailyActivity,
    recentMocks: recentMocksForExam(exam, mocks),
  };
}

function buildBreakdown(
  exam: ExamId,
  attempts: readonly ExamAttemptRow[],
  masteredProgress: readonly ExamProgressRow[],
): ExamBreakdownRow[] {
  if (exam === "toeic") {
    const byPart = new Map<ToeicPartNumber, PartBreakdownRow>();
    for (const row of attempts) {
      const part = row.question_type ? toeicPartOfQuestionType(row.question_type) : null;
      if (!part) continue;
      const entry = byPart.get(part) ?? { kind: "part", part, attempts: 0, correct: 0 };
      entry.attempts += 1;
      if (row.is_correct) entry.correct += 1;
      byPart.set(part, entry);
    }
    return [...byPart.values()].sort((a, b) => a.part - b.part);
  }

  const levels = EXAMS[exam].levels;
  const byLevel = new Map<string, LevelBreakdownRow>();
  const rowFor = (level: string): LevelBreakdownRow => {
    let row = byLevel.get(level);
    if (!row) {
      row = { kind: "level", level, attempts: 0, correct: 0, vocabMastered: 0, grammarMastered: 0 };
      byLevel.set(level, row);
    }
    return row;
  };
  for (const row of attempts) {
    const owner = parseContentId(row.question_id);
    if (!owner) continue;
    const entry = rowFor(owner.level);
    entry.attempts += 1;
    if (row.is_correct) entry.correct += 1;
  }
  for (const item of masteredProgress) {
    const owner = parseContentId(item.item_id);
    if (!owner) continue;
    const entry = rowFor(owner.level);
    if (item.item_type === "vocab") entry.vocabMastered += 1;
    if (item.item_type === "grammar") entry.grammarMastered += 1;
  }
  return [...byLevel.values()].sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level));
}

export function buildLocalExamStats(
  exam: ExamId,
  solvedIds: readonly string[],
  reviews: readonly { questionId: string; questionType?: string | null }[],
  localVocab: Readonly<Record<string, string>>,
  localGrammar: Readonly<Record<string, string>>,
): LocalExamStats {
  const uniqueIds = new Set<string>();
  const reviewTypes = new Map<string, string | null>();
  for (const id of solvedIds) {
    if (parseContentId(id)?.exam === exam) uniqueIds.add(id);
  }
  for (const item of reviews) {
    if (parseContentId(item.questionId)?.exam === exam) {
      uniqueIds.add(item.questionId);
      if (item.questionType) reviewTypes.set(item.questionId, item.questionType);
    }
  }

  const vocabIds = Object.entries(localVocab)
    .filter(([id, status]) => status === "mastered" && parseContentId(id)?.exam === exam)
    .map(([id]) => id);
  const grammarIds = Object.entries(localGrammar)
    .filter(([id, status]) => status === "mastered" && parseContentId(id)?.exam === exam)
    .map(([id]) => id);

  let breakdown: LocalBreakdownRow[] = [];
  if (exam === "toeic") {
    const byPart = new Map<ToeicPartNumber, { kind: "part"; part: ToeicPartNumber; practiced: number }>();
    for (const id of uniqueIds) {
      const qType = reviewTypes.get(id);
      const part = qType ? toeicPartOfQuestionType(qType) : null;
      if (!part) continue;
      const entry = byPart.get(part) ?? { kind: "part", part, practiced: 0 };
      entry.practiced += 1;
      byPart.set(part, entry);
    }
    breakdown = [...byPart.values()].sort((a, b) => a.part - b.part);
  } else {
    const levels = EXAMS[exam].levels;
    const byLevel = new Map<string, { kind: "level"; level: string; practiced: number; vocabMastered: number; grammarMastered: number }>();
    const rowFor = (level: string) => {
      let row = byLevel.get(level);
      if (!row) {
        row = { kind: "level", level, practiced: 0, vocabMastered: 0, grammarMastered: 0 };
        byLevel.set(level, row);
      }
      return row;
    };
    for (const id of uniqueIds) {
      const owner = parseContentId(id);
      if (owner) rowFor(owner.level).practiced += 1;
    }
    for (const id of vocabIds) {
      const owner = parseContentId(id);
      if (owner) rowFor(owner.level).vocabMastered += 1;
    }
    for (const id of grammarIds) {
      const owner = parseContentId(id);
      if (owner) rowFor(owner.level).grammarMastered += 1;
    }
    breakdown = [...byLevel.values()].sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level));
  }

  return {
    exam,
    practiced: uniqueIds.size,
    vocabMastered: vocabIds.length,
    grammarMastered: grammarIds.length,
    breakdown,
  };
}
