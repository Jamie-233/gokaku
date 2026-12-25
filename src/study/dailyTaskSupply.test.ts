import { beforeAll, describe, expect, it } from "vitest";
import { loadContent, type Content } from "@/content/model";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { reservedMockId } from "@/domain/mockAccess";
import { LEVELS, SECTIONS, type Level, type Section } from "@/domain/jlpt";
import { buildDailyTaskSet, expandMockReservedIds, type DailyTaskQuestion } from "./dailyTask";

const DAYS = 14;

let content: Content;

beforeAll(async () => {
  content = loadContent(await readWorkingSnapshot(process.cwd())).content;
}, 30_000);

function levelPool(level: Level) {
  const questions = content.questions.filter((question) => question.exam === "jlpt" && question.level === level && question.isActive);
  const pool: DailyTaskQuestion[] = questions.map((question) => ({
    id: question.id,
    level,
    section: question.section as Section,
    questionType: question.questionType,
    stem: question.stem,
    choices: [...question.choices],
    passage: null,
    readingAudioId: null,
    audioId: question.audioId,
  }));
  const mockQuestionIds = content.mockEntries
    .filter((entry) => entry.mockId === reservedMockId({ exam: "jlpt", level }))
    .map((entry) => entry.questionId);
  const reservedIds = expandMockReservedIds(
    questions.map((question) => ({ id: question.id, groupId: question.group?.id ?? null, audioId: question.audioId })),
    mockQuestionIds,
  );
  return { pool, mockQuestionIds, reservedIds };
}

function simulate(level: Level, weakSections: readonly Section[]) {
  const { pool, reservedIds } = levelPool(level);
  const solvedIds: Record<string, true> = {};
  return Array.from({ length: DAYS }, (_, day) => {
    const { questionIds } = buildDailyTaskSet({
      level,
      dateIso: new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10),
      dailyMinutes: 15,
      pool,
      dueReviewIds: [],
      weakSections,
      solvedIds: { ...solvedIds },
      reservedIds,
    });
    const solvedBefore = questionIds.filter((id) => solvedIds[id]).length;
    for (const id of questionIds) solvedIds[id] = true;
    return { questionIds, solvedBefore };
  });
}

describe.each([...LEVELS])("two weeks of daily tasks from the %s bank", (level) => {
  it.each([[["VOC", "GRA"]], [["LIS", "REA"]]] as [Section[]][])("brings only new questions in the first week when %s are weak", (weakSections) => {
    const days = simulate(level, weakSections);
    for (const { questionIds, solvedBefore } of days.slice(0, 7)) {
      expect(questionIds.length).toBeGreaterThanOrEqual(5);
      expect(solvedBefore).toBe(0);
    }
    for (const [index, { questionIds }] of days.entries()) {
      if (index > 0) expect(questionIds).not.toEqual(days[index - 1].questionIds);
    }
  });

  it("covers every section, listening included", () => {
    const seen = new Set(simulate(level, ["VOC", "GRA"]).flatMap(({ questionIds }) => questionIds.map((id) => id.split("-")[1])));
    expect([...seen].sort()).toEqual([...SECTIONS].sort());
  });

  it("leaves one whole mock paper unseen", () => {
    const { mockQuestionIds } = levelPool(level);
    const served = new Set(simulate(level, ["LIS", "REA"]).flatMap(({ questionIds }) => questionIds));
    expect(mockQuestionIds.length).toBeGreaterThan(0);
    expect(mockQuestionIds.filter((id) => served.has(id))).toEqual([]);
  });
});
