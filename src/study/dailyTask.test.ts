import { describe, expect, it } from "vitest";
import type { Level, Section } from "@/domain/jlpt";
import type { ReviewItem } from "@/practice/progress";
import {
  buildDailyTaskSet,
  createDailyTaskRecord,
  expandMockReservedIds,
  inferWeakSections,
  mergeDailyTaskRecord,
  sanitizeDailyTaskRecord,
  summarizeDailyTask,
  type DailyTaskQuestion,
} from "./dailyTask";
import type { DiagnosticResult } from "./diagnostic";

function makeQ(id: string, section: Section, level: Level = "n2"): DailyTaskQuestion {
  return {
    id,
    level,
    section,
    questionType: section === "VOC" ? "context" : section === "GRA" ? "grammar_form" : section === "REA" ? "short_passage" : "quick_response",
    stem: `stem-${id}`,
    choices: ["1", "2", "3", "4"],
    passage: section === "REA" ? "passage" : null,
    readingAudioId: null,
    audioId: section === "LIS" ? id : null,
  };
}

function makePool(): DailyTaskQuestion[] {
  return [
    ...Array.from({ length: 15 }, (_, i) => makeQ(`N2-VOC-${String(i + 1).padStart(4, "0")}`, "VOC")),
    ...Array.from({ length: 15 }, (_, i) => makeQ(`N2-GRA-${String(i + 1).padStart(4, "0")}`, "GRA")),
    ...Array.from({ length: 10 }, (_, i) => makeQ(`N2-REA-${String(i + 1).padStart(4, "0")}`, "REA")),
    ...Array.from({ length: 10 }, (_, i) => makeQ(`N2-LIS-${String(i + 1).padStart(4, "0")}`, "LIS")),
  ];
}

describe("daily task recommendation engine", () => {
  it("mixes 50% weak, 30% due, and 20% supplement, fixed for the same JST date", () => {
    const pool = makePool();
    const dueReviewIds = ["N2-LIS-0001", "N2-LIS-0002", "N2-LIS-0003", "N2-LIS-0004", "N2-LIS-0005"];
    const first = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds,
      weakSections: ["GRA"],
    });
    const repeat = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds,
      weakSections: ["GRA"],
    });
    const nextDay = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-25",
      dailyMinutes: 10,
      pool,
      dueReviewIds,
      weakSections: ["GRA"],
    });

    expect(first.questionIds).toEqual(repeat.questionIds);
    expect(first.questionIds).not.toEqual(nextDay.questionIds);

    const counts = { weak: 0, due: 0, supplement: 0 };
    for (const id of first.questionIds) counts[first.buckets[id]] += 1;
    expect(counts.weak).toBe(Math.round(first.questionIds.length * 0.5));
    expect(counts.due).toBe(Math.round(first.questionIds.length * 0.3));
    expect(counts.supplement).toBe(first.questionIds.length - counts.weak - counts.due);
    expect(new Set(first.questionIds).size).toBe(first.questionIds.length);
  });

  it("scales question count by dailyMinutes and question section duration", () => {
    const pool = makePool();
    const shortGram = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds: [],
      weakSections: ["VOC"],
    });
    const longGram = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 30,
      pool,
      dueReviewIds: [],
      weakSections: ["VOC"],
    });
    const readingFocus = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 20,
      pool,
      dueReviewIds: [],
      weakSections: ["REA"],
    });
    const vocabFocus = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 20,
      pool,
      dueReviewIds: [],
      weakSections: ["VOC"],
    });

    expect(longGram.questionIds.length).toBeGreaterThan(shortGram.questionIds.length);
    expect(readingFocus.questionIds.length).toBeLessThan(vocabFocus.questionIds.length);
  });

  it("backfills shortfall from other buckets when due mistakes are empty", () => {
    const pool = makePool();
    const built = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 20,
      pool,
      dueReviewIds: [],
      weakSections: ["GRA"],
    });
    expect(built.questionIds.length).toBeGreaterThanOrEqual(10);
    expect(Object.values(built.buckets).every((bucket) => bucket !== "due")).toBe(true);
  });

  it("excludes mastered questions from both due and fresh pools", () => {
    const pool = [makeQ("N2-VOC-0001", "VOC"), makeQ("N2-GRA-0001", "GRA"), makeQ("N2-LIS-0001", "LIS")];
    const filtered = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds: ["N2-VOC-0001"],
      weakSections: ["VOC"],
      masteredIds: ["N2-VOC-0001"],
    });
    expect(filtered.questionIds).not.toContain("N2-VOC-0001");
    expect(filtered.questionIds).toHaveLength(2);

    const empty = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds: ["N2-VOC-0001"],
      weakSections: ["VOC"],
      masteredIds: ["N2-VOC-0001", "N2-GRA-0001", "N2-LIS-0001"],
    });
    expect(empty.questionIds).toEqual([]);
  });

  it("infers weak sections from diagnostic, falling back to review misses and defaults", () => {
    const diag = { weakestSections: ["LIS", "REA"] } as DiagnosticResult;
    expect(inferWeakSections(diag, {}, "n2")).toEqual(["LIS", "REA"]);

    const reviews: Record<string, ReviewItem> = {
      "N2-REA-0001": {
        questionId: "N2-REA-0001",
        level: "n2",
        section: "REA",
        stage: 0,
        dueAt: 0,
        misses: 3,
        snapshot: { stem: "", choices: [], answer: 1, explanation: "", passage: null },
      },
      "N2-GRA-0001": {
        questionId: "N2-GRA-0001",
        level: "n2",
        section: "GRA",
        stage: 0,
        dueAt: 0,
        misses: 1,
        snapshot: { stem: "", choices: [], answer: 1, explanation: "", passage: null },
      },
    };
    expect(inferWeakSections(null, reviews, "n2")).toEqual(["REA", "GRA"]);
    expect(inferWeakSections(null, {}, "n2")).toEqual(["VOC", "GRA"]);
  });

  it("merges local and cloud records without dropping progress and summarizes accurately", () => {
    const pool = makePool();
    const record = createDailyTaskRecord({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool,
      dueReviewIds: ["N2-LIS-0001"],
      weakSections: ["GRA"],
    })!;
    const firstId = record.questionIds[0];
    const secondId = record.questionIds[1];

    const local = { ...record, outcomes: { [firstId]: true, [secondId]: false }, currentIndex: 2, elapsedSeconds: 95, startedAt: 100 };
    const cloud = { ...record, outcomes: { [firstId]: true }, currentIndex: 1, elapsedSeconds: 40, startedAt: 120 };
    const merged = mergeDailyTaskRecord(local, cloud)!;

    expect(merged.outcomes).toEqual({ [firstId]: true, [secondId]: false });
    expect(merged.currentIndex).toBe(2);
    expect(merged.elapsedSeconds).toBe(95);
    expect(merged.startedAt).toBe(100);

    const summary = summarizeDailyTask(merged, new Map(pool.map((q) => [q.id, q])));
    expect(summary.answered).toBe(2);
    expect(summary.correct).toBe(1);
    expect(summary.missed).toBe(1);
    expect(summary.accuracy).toBe(50);
    expect(summary.isCompleted).toBe(false);

    const conflicting = mergeDailyTaskRecord({ ...record, outcomes: { [firstId]: false } }, { ...cloud, completedAt: 500 })!;
    expect(conflicting.outcomes).toEqual({ [firstId]: true });
    expect(conflicting.completedAt).toBe(500);

    expect(sanitizeDailyTaskRecord({ exam: "jlpt", level: "n2", dateIso: "bad", questionIds: ["a"] })).toBeNull();
  });

  it("keeps the stored question set once it holds an answer", () => {
    const base = createDailyTaskRecord({
      level: "n2",
      dateIso: "2026-12-24",
      dailyMinutes: 10,
      pool: makePool(),
      dueReviewIds: [],
      weakSections: ["GRA"],
    })!;
    const [shared] = base.questionIds;
    const other = {
      ...base,
      questionIds: [shared, "N2-REA-9999"],
      outcomes: { [shared]: true, "N2-REA-9999": true },
      completedAt: 900,
    };

    expect(mergeDailyTaskRecord(other, base)).toEqual(other);
    const stored = { ...base, outcomes: { [base.questionIds[1]]: false } };
    expect(mergeDailyTaskRecord(other, stored)).toMatchObject({
      questionIds: base.questionIds,
      outcomes: { [shared]: true, [base.questionIds[1]]: false },
      completedAt: null,
    });
  });

  it("keeps the reserved paper out of daily tasks, even once every other question is solved", () => {
    const pool = makePool();
    const reservedIds = pool.filter((question) => question.id.endsWith("1")).map((question) => question.id);
    const solvedIds = Object.fromEntries(pool.filter((question) => !reservedIds.includes(question.id)).map((question) => [question.id, true as const]));
    const input = { level: "n2", dateIso: "2026-12-25", dailyMinutes: 15, pool, dueReviewIds: [], weakSections: ["GRA"], reservedIds } as const;

    for (const built of [buildDailyTaskSet(input), buildDailyTaskSet({ ...input, solvedIds })]) {
      expect(built.questionIds.length).toBeGreaterThanOrEqual(5);
      expect(built.questionIds.filter((id) => reservedIds.includes(id))).toEqual([]);
    }
  });

  it("still reviews a reserved question the learner has already met", () => {
    const pool = makePool();
    const built = buildDailyTaskSet({
      level: "n2",
      dateIso: "2026-12-25",
      dailyMinutes: 10,
      pool,
      dueReviewIds: ["N2-GRA-0001"],
      weakSections: ["GRA"],
      reservedIds: ["N2-GRA-0001", "N2-GRA-0002"],
    });

    expect(built.buckets["N2-GRA-0001"]).toBe("due");
    expect(built.questionIds).not.toContain("N2-GRA-0002");
  });

  it("uses reserved questions only when too few others are left", () => {
    const pool = ["1", "2", "3", "4", "5", "6"].map((n) => makeQ(`N1-VOC-000${n}`, "VOC", "n1"));
    const built = buildDailyTaskSet({
      level: "n1",
      dateIso: "2026-12-25",
      dailyMinutes: 10,
      pool,
      dueReviewIds: [],
      weakSections: ["VOC"],
      reservedIds: pool.slice(0, 4).map((question) => question.id),
    });

    expect(built.questionIds.length).toBeGreaterThanOrEqual(5);
  });

  it("reserves sibling questions that share a mock passage or audio track", () => {
    const reserved = expandMockReservedIds(
      [
        { id: "N2-REA-0001", groupId: "N2-REA-G001", audioId: null },
        { id: "N2-REA-0002", groupId: "N2-REA-G001", audioId: null },
        { id: "N2-LIS-0001", groupId: null, audioId: "N2-LIS-G001" },
        { id: "N2-LIS-0002", groupId: null, audioId: "N2-LIS-G001" },
        { id: "N2-VOC-0001", groupId: null, audioId: null },
      ],
      ["N2-REA-0001", "N2-LIS-0001"],
    );

    expect(reserved.sort()).toEqual(["N2-LIS-0001", "N2-LIS-0002", "N2-REA-0001", "N2-REA-0002"]);
  });
});
