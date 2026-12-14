import { isJlptQuestionType, type QuestionType } from "../content/questionTypes.ts";
import { parseMockId } from "./exams.ts";
import { parseLevel, parseSection, type Level } from "./jlpt.ts";
import { EXAM_STRUCTURE, type ExamPartKey } from "./jlptExam.ts";
import { scoreMockExam, type MockScoreResult } from "./jlptScore.ts";
import { breakdownView, type BreakdownView, type JlptQuestionTypeResult } from "./questionTypeBreakdown.ts";
import { TOEIC_EXAM_STRUCTURE, toeicPartOfQuestionType, type ToeicExamPartKey } from "./toeic.ts";
import { scoreToeicMock, toeicPartBreakdown, type ToeicMockScore, type ToeicPartAccuracy } from "./toeicScore.ts";

export type MockTarget = { exam: "jlpt"; level: Level; mockId: string } | { exam: "toeic"; level: "all"; mockId: string };

export type MockExamId = MockTarget["exam"];

export type MockPartKey = ExamPartKey | ToeicExamPartKey;

export type MockPartSpec = { key: MockPartKey; officialName: string; sections: readonly string[]; minutes: number };

export function parseMockTarget(mockId: string): MockTarget | null {
  const owner = parseMockId(mockId);
  if (owner?.exam === "toeic") return { exam: "toeic", level: "all", mockId };
  const level = owner?.exam === "jlpt" ? parseLevel(owner.level) : null;
  return level ? { exam: "jlpt", level, mockId } : null;
}

export function mockParts(target: MockTarget): readonly MockPartSpec[] {
  return target.exam === "jlpt" ? EXAM_STRUCTURE[target.level] : TOEIC_EXAM_STRUCTURE;
}

export function mockMinutes(target: MockTarget): number {
  return mockParts(target).reduce((sum, part) => sum + part.minutes, 0);
}

export function examHomePath(target: { exam: MockExamId; level: string }): string {
  return target.exam === "jlpt" ? `/jlpt/${target.level}` : `/${target.exam}`;
}

export function mockPath(target: MockTarget): string {
  return `${examHomePath(target)}/mock/${target.mockId}`;
}

export function mockQuestionTag(question: { section: string; questionType: QuestionType | null }): string {
  const part = question.questionType === null ? null : toeicPartOfQuestionType(question.questionType);
  return part === null ? question.section : `Part ${part}`;
}

export type GradedMockQuestion = { section: string; questionType: QuestionType | null; correct: boolean };

export type MockGrade =
  | { exam: "jlpt"; score: MockScoreResult; breakdown: BreakdownView<JlptQuestionTypeResult> }
  | { exam: "toeic"; score: ToeicMockScore; breakdown: BreakdownView<ToeicPartAccuracy> };

export function gradeMock(
  target: MockTarget,
  items: readonly GradedMockQuestion[],
  breakdownVisible: boolean,
  storedScore?: unknown,
): MockGrade {
  if (target.exam === "toeic") {
    return {
      exam: "toeic",
      score: (storedScore as ToeicMockScore | undefined) ?? scoreToeicMock(items),
      breakdown: toeicPartBreakdown(breakdownVisible, items),
    };
  }
  const sectioned = items.flatMap(({ section, correct }) => {
    const parsed = parseSection(section);
    return parsed ? [{ section: parsed, correct }] : [];
  });
  const typed = items.map(({ questionType, correct }) => ({
    questionType: questionType !== null && isJlptQuestionType(questionType) ? questionType : null,
    correct,
  }));
  return {
    exam: "jlpt",
    score: (storedScore as MockScoreResult | undefined) ?? scoreMockExam(target.level, sectioned),
    breakdown: breakdownView(breakdownVisible, typed),
  };
}
