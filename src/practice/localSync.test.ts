import { describe, expect, it } from "vitest";
import { buildLocalSyncEntries, buildSyncSignature, syncMarkerKey } from "./localSync";
import { REVIEW_INTERVALS, emptyProgress, mergeProgress, recordAnswer, type AnsweredQuestion, type Progress } from "./progress";

const HOUR = 60 * 60 * 1000;
const start = Date.parse("2026-12-25T03:00:00Z");
const startIso = "2026-12-25T03:00:00.000Z";

const missed = (questionId: string, answer: number, choice?: number): AnsweredQuestion => ({
  questionId,
  level: "n5",
  section: "VOC",
  correct: false,
  ...(choice === undefined ? {} : { choice }),
  snapshot: { stem: "s", choices: ["a", "b", "c"], answer, explanation: "e", passage: null },
});

const withMiss = (answered: AnsweredQuestion): Progress => recordAnswer(emptyProgress, answered, start);

describe("buildLocalSyncEntries", () => {
  it("uploads the choice and answer time the learner made", () => {
    expect(buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", 1, 3)))).toEqual([
      { questionId: "N5-VOC-0001", choice: 3, correct: false, answeredAt: startIso },
    ]);
  });

  it.each([
    [1, 2],
    [3, 1],
  ])("keeps a wrong choice for older mistakes saved without one when the answer is %i", (answer, expected) => {
    expect(buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", answer)))).toEqual([
      { questionId: "N5-VOC-0001", choice: expected, correct: false, answeredAt: startIso },
    ]);
  });

  it.each([0, 1, 4, 1.5, "2", null])("does not upload the saved value %j as a wrong choice", (choice) => {
    const progress = withMiss(missed("N5-VOC-0001", 1, 2));
    const damaged = {
      ...progress,
      reviews: { "N5-VOC-0001": { ...progress.reviews["N5-VOC-0001"], choice: choice as number } },
    };
    expect(buildLocalSyncEntries(damaged)).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: startIso },
    ]);
  });

  it("uploads the latest correct time for solved questions", () => {
    const first = recordAnswer(emptyProgress, { ...missed("N5-VOC-0001", 1, 1), correct: true }, start);
    const second = recordAnswer(first, { ...missed("N5-VOC-0001", 1, 1), correct: true }, start + HOUR);
    expect(buildLocalSyncEntries(second)).toEqual([
      { questionId: "N5-VOC-0001", choice: 1, correct: true, answeredAt: new Date(start + HOUR).toISOString() },
    ]);
  });

  it("omits answeredAt for old saved progress without timestamps", () => {
    const legacy: Progress = {
      ...emptyProgress,
      reviews: {
        "N5-VOC-0001": {
          questionId: "N5-VOC-0001",
          level: "n5",
          section: "VOC",
          stage: 0,
          dueAt: start + REVIEW_INTERVALS[0],
          misses: 1,
          choice: 2,
          snapshot: missed("N5-VOC-0001", 1, 2).snapshot,
        },
      },
      solved: { "N5-VOC-0002": true },
    };
    const entries = buildLocalSyncEntries(legacy);
    expect(entries).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false },
      { questionId: "N5-VOC-0002", choice: 1, correct: true },
    ]);
    expect(entries[0]).not.toHaveProperty("answeredAt");
    expect(entries[1]).not.toHaveProperty("answeredAt");
  });

  it("omits invalid timestamps from damaged progress without throwing", () => {
    const base = withMiss(missed("N5-VOC-0001", 1, 2));
    const damaged: Progress = {
      ...base,
      reviews: {
        "N5-VOC-0001": { ...base.reviews["N5-VOC-0001"], answeredAt: 1e20 },
      },
      solved: { "N5-VOC-0002": true },
      solvedAt: { "N5-VOC-0002": Number.NaN },
    };
    const entries = buildLocalSyncEntries(damaged);
    expect(entries).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false },
      { questionId: "N5-VOC-0002", choice: 1, correct: true },
    ]);
    expect(entries[0]).not.toHaveProperty("answeredAt");
    expect(entries[1]).not.toHaveProperty("answeredAt");
  });

  it("uses the wrong answer time when answered wrongly then later correctly while still in reviews", () => {
    const t1 = start;
    const t2 = start + REVIEW_INTERVALS[0];
    const wrong = recordAnswer(emptyProgress, missed("N5-VOC-0001", 1, 3), t1);
    const recalled = recordAnswer(wrong, { ...missed("N5-VOC-0001", 1, 1), correct: true }, t2);
    expect(buildLocalSyncEntries(recalled)).toEqual([
      {
        questionId: "N5-VOC-0001",
        choice: 3,
        correct: false,
        answeredAt: new Date(t1).toISOString(),
        checkpoint: {
          stage: 1,
          dueAt: new Date(t2 + REVIEW_INTERVALS[1]).toISOString(),
          misses: 1,
          progressedAt: new Date(t2).toISOString(),
        },
      },
    ]);
  });

  it.each([1, 2, 3])("preserves the due time reached at review stage %i without inventing attempts", (targetStage) => {
    let at = start;
    let progress = recordAnswer(emptyProgress, missed("N5-VOC-0001", 1, 3), at);
    for (let stage = 0; stage < targetStage; stage += 1) {
      at += REVIEW_INTERVALS[stage];
      progress = recordAnswer(progress, { ...missed("N5-VOC-0001", 1, 1), correct: true }, at);
    }
    expect(buildLocalSyncEntries(progress)).toEqual([
      {
        questionId: "N5-VOC-0001",
        choice: 3,
        correct: false,
        answeredAt: startIso,
        checkpoint: {
          stage: targetStage,
          dueAt: new Date(at + REVIEW_INTERVALS[targetStage]).toISOString(),
          misses: 1,
          progressedAt: new Date(at).toISOString(),
        },
      },
    ]);
    expect(buildLocalSyncEntries(progress)).toHaveLength(1);
  });

  it("uses the final correct answer time once a missed question graduates out of reviews", () => {
    let now = start;
    let progress = recordAnswer(emptyProgress, missed("N5-VOC-0001", 1, 3), now);
    for (const interval of REVIEW_INTERVALS) {
      now += interval;
      progress = recordAnswer(progress, { ...missed("N5-VOC-0001", 1, 1), correct: true }, now);
    }
    expect(buildLocalSyncEntries(progress)).toEqual([
      { questionId: "N5-VOC-0001", choice: 1, correct: true, answeredAt: new Date(now).toISOString() },
    ]);
  });

  it("uploads a legacy review without attributing the fallback choice to a historical answer", () => {
    const questionId = "N5-VOC-0001";
    const recall = start + REVIEW_INTERVALS[0];
    const progress = recordAnswer(withMiss(missed(questionId, 1)), { ...missed(questionId, 1, 1), correct: true }, recall);
    expect(buildLocalSyncEntries(progress)).toEqual([{
      questionId,
      choice: 2,
      correct: false,
      checkpoint: {
        stage: 1,
        dueAt: new Date(recall + REVIEW_INTERVALS[1]).toISOString(),
        misses: 1,
        progressedAt: new Date(recall).toISOString(),
      },
    }]);
  });

  it("keeps guest progress made after the account's last local mistake when claiming records", () => {
    const questionId = "N5-VOC-0001";
    const recall = start + REVIEW_INTERVALS[0];
    const guest = recordAnswer(withMiss(missed(questionId, 1, 3)), { ...missed(questionId, 1, 1), correct: true }, recall);
    const own = recordAnswer(emptyProgress, missed(questionId, 1, 2), recall - 1);
    expect(buildLocalSyncEntries(mergeProgress(guest, own))).toMatchObject([{
      questionId,
      checkpoint: { stage: 1, dueAt: new Date(recall + REVIEW_INTERVALS[1]).toISOString(), misses: 2 },
    }]);
  });

  it("uses the latest wrong answer time when missed again", () => {
    const t1 = start;
    const t2 = start + 2 * HOUR;
    const first = recordAnswer(emptyProgress, missed("N5-VOC-0001", 1, 3), t1);
    const second = recordAnswer(first, missed("N5-VOC-0001", 1, 2), t2);
    expect(buildLocalSyncEntries(second)).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: new Date(t2).toISOString() },
    ]);
  });

  it("uses the wrong answer time when answered correctly first and wrongly later", () => {
    const t1 = start;
    const t2 = start + HOUR;
    const solved = recordAnswer(emptyProgress, { ...missed("N5-VOC-0001", 1, 1), correct: true }, t1);
    const progress = recordAnswer(solved, missed("N5-VOC-0001", 1, 2), t2);
    expect(buildLocalSyncEntries(progress)).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: new Date(t2).toISOString() },
    ]);
  });

  it("does not fall back to solvedAt when a review item has no answeredAt", () => {
    const legacyReviewWithSolvedAt: Progress = {
      ...emptyProgress,
      reviews: {
        "N5-VOC-0001": {
          questionId: "N5-VOC-0001",
          level: "n5",
          section: "VOC",
          stage: 0,
          dueAt: start + REVIEW_INTERVALS[0],
          misses: 1,
          choice: 2,
          snapshot: missed("N5-VOC-0001", 1, 2).snapshot,
        },
      },
      solved: { "N5-VOC-0001": true },
      solvedAt: { "N5-VOC-0001": start + HOUR },
    };
    const entries = buildLocalSyncEntries(legacyReviewWithSolvedAt);
    expect(entries).toEqual([{ questionId: "N5-VOC-0001", choice: 2, correct: false }]);
    expect(entries[0]).not.toHaveProperty("answeredAt");
  });

  it("handles a damaged old review snapshot missing choices without throwing", () => {
    const base = withMiss(missed("N5-VOC-0001", 1, 2));
    const damaged: Progress = {
      ...base,
      reviews: {
        "N5-VOC-0001": {
          ...base.reviews["N5-VOC-0001"],
          snapshot: { stem: "s", answer: 1, explanation: "e", passage: null } as unknown as Progress["reviews"][string]["snapshot"],
        },
      },
    };
    expect(buildLocalSyncEntries(damaged)).toEqual([
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: startIso },
    ]);
  });
});

describe("buildSyncSignature", () => {
  it("still matches the marker stored when the same first-step mistakes were uploaded", () => {
    const entries = buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", 1, 3)));
    expect(buildSyncSignature(entries)).toBe("N5-VOC-0001:0");
    expect(buildSyncSignature(entries)).toBe(buildSyncSignature([{ questionId: "N5-VOC-0001", correct: false }]));
    expect(syncMarkerKey("u1")).toBe("gokaku:synced:v2:u1");
  });

  it("changes when a review advances or is scheduled at a different time", () => {
    const wrong = withMiss(missed("N5-VOC-0001", 1, 3));
    const reviewed = recordAnswer(wrong, { ...missed("N5-VOC-0001", 1, 1), correct: true }, start + REVIEW_INTERVALS[0]);
    const later = recordAnswer(wrong, { ...missed("N5-VOC-0001", 1, 1), correct: true }, start + REVIEW_INTERVALS[0] + HOUR);
    const signatures = [wrong, reviewed, later].map((progress) => buildSyncSignature(buildLocalSyncEntries(progress)));
    expect(new Set(signatures).size).toBe(3);
  });

  it("changes when a new mistake is added", () => {
    const first = withMiss(missed("N5-VOC-0001", 1, 3));
    const second = recordAnswer(first, missed("N5-VOC-0002", 1, 2), start);
    expect(buildSyncSignature(buildLocalSyncEntries(second))).not.toBe(buildSyncSignature(buildLocalSyncEntries(first)));
  });
});
