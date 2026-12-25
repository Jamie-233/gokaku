import { describe, expect, it } from "vitest";
import {
  REVIEW_INTERVALS,
  answeredToday,
  dayStreak,
  dueReviews,
  dueReviewsForExam,
  emptyProgress,
  jstDay,
  mergeProgress,
  parseProgress,
  recordAnswer,
  type AnsweredQuestion,
} from "./progress";

const HOUR = 60 * 60 * 1000;
const start = Date.parse("2026-12-03T03:00:00Z");

const answer = (questionId: string, correct: boolean): AnsweredQuestion => ({
  questionId,
  level: "n5",
  section: "VOC",
  correct,
  snapshot: { stem: "s", choices: ["a", "b", "c", "d"], answer: 1, explanation: "e", passage: null },
});

describe("review queue", () => {
  it("schedules a missed question four hours later", () => {
    const progress = recordAnswer(emptyProgress, answer("q", false), start);
    expect(dueReviews(progress, start + 3 * HOUR)).toEqual([]);
    expect(dueReviews(progress, start + 4 * HOUR).map((item) => item.questionId)).toEqual(["q"]);
  });

  it("keeps the learner's latest wrong choice and drops it when a later miss does not record one", () => {
    const missed = recordAnswer(emptyProgress, { ...answer("q", false), choice: 3 }, start);
    expect(missed.reviews.q.choice).toBe(3);
    const recalled = recordAnswer(missed, { ...answer("q", true), choice: 1 }, start + REVIEW_INTERVALS[0]);
    expect(recalled.reviews.q.choice).toBe(3);
    expect(recordAnswer(missed, answer("q", false), start + HOUR).reviews.q).not.toHaveProperty("choice");
  });

  it("graduates a question after a correct answer at every interval", () => {
    let now = start;
    let progress = recordAnswer(emptyProgress, answer("q", false), now);
    for (const interval of REVIEW_INTERVALS) {
      now += interval;
      expect(dueReviews(progress, now)).toHaveLength(1);
      progress = recordAnswer(progress, answer("q", true), now);
    }
    expect(progress.reviews).toEqual({});
  });

  it("does not advance a review answered before it is due", () => {
    const missed = recordAnswer(emptyProgress, answer("q", false), start);
    const early = recordAnswer(missed, answer("q", true), start + HOUR);
    expect(early.reviews.q).toEqual(missed.reviews.q);
  });

  it("sends a question back to the first interval when it is missed again", () => {
    let progress = recordAnswer(emptyProgress, answer("q", false), start);
    progress = recordAnswer(progress, answer("q", true), start + REVIEW_INTERVALS[0]);
    progress = recordAnswer(progress, answer("q", false), start + REVIEW_INTERVALS[0] + HOUR);
    expect(progress.reviews.q).toMatchObject({ stage: 0, misses: 2 });
  });

  it("leaves questions answered correctly the first time out of the queue", () => {
    expect(recordAnswer(emptyProgress, answer("q", true), start).reviews).toEqual({});
  });

  it("filters due reviews by exam", () => {
    let progress = recordAnswer(emptyProgress, answer("N3-VOC-0001", false), start);
    progress = recordAnswer(progress, { ...answer("TOEIC-LIS-0001", false), level: "all", section: "LIS" }, start);
    expect(dueReviewsForExam(progress, "jlpt", start + 4 * HOUR).map((item) => item.questionId)).toEqual(["N3-VOC-0001"]);
    expect(dueReviewsForExam(progress, "toeic", start + 4 * HOUR).map((item) => item.questionId)).toEqual(["TOEIC-LIS-0001"]);
  });

  it("records wrong answer times on review items and latest correct times in solvedAt", () => {
    const missed = recordAnswer(emptyProgress, answer("q", false), start);
    expect(missed.reviews.q.answeredAt).toBe(start);
    expect(missed.solvedAt).toBeUndefined();

    const earlyCorrect = recordAnswer(missed, answer("q", true), start + HOUR);
    expect(earlyCorrect.reviews.q.answeredAt).toBe(start);
    expect(earlyCorrect.solved).toEqual({ q: true });
    expect(earlyCorrect.solvedAt).toEqual({ q: start + HOUR });

    const recalled = recordAnswer(earlyCorrect, answer("q", true), start + REVIEW_INTERVALS[0]);
    expect(recalled.reviews.q.answeredAt).toBe(start);
    expect(recalled.solvedAt).toEqual({ q: start + REVIEW_INTERVALS[0] });

    const remissed = recordAnswer(recalled, answer("q", false), start + REVIEW_INTERVALS[0] + HOUR);
    expect(remissed.reviews.q.answeredAt).toBe(start + REVIEW_INTERVALS[0] + HOUR);
    expect(remissed.solvedAt).toEqual({ q: start + REVIEW_INTERVALS[0] });
  });
});

describe("daily progress", () => {
  it("counts answers per Japan day", () => {
    const lateNightJst = Date.parse("2026-12-03T14:30:00Z");
    expect(jstDay(lateNightJst)).toBe("2026-12-03");
    expect(jstDay(Date.parse("2026-12-03T15:00:00Z"))).toBe("2026-12-04");
    const progress = recordAnswer(recordAnswer(emptyProgress, answer("a", true), start), answer("b", false), start);
    expect(answeredToday(progress, start)).toBe(2);
  });

  it("keeps a streak alive until the end of the next day", () => {
    const day = 24 * HOUR;
    let progress = emptyProgress;
    for (const offset of [0, 1, 2]) progress = recordAnswer(progress, answer(`q${offset}`, true), start + offset * day);
    expect(dayStreak(progress, start + 2 * day)).toBe(3);
    expect(dayStreak(progress, start + 3 * day)).toBe(3);
    expect(dayStreak(progress, start + 4 * day)).toBe(0);
  });
});

describe("parseProgress", () => {
  it.each([null, "x", {}, { version: 2 }])("falls back to empty progress for %j", (raw) => {
    expect(parseProgress(raw)).toEqual(emptyProgress);
  });

  it("accepts old saved data without answeredAt or solvedAt without losing saved items", () => {
    const legacyReview = {
      questionId: "N5-VOC-0001",
      level: "n5",
      section: "VOC",
      stage: 1,
      dueAt: start + HOUR,
      misses: 2,
      choice: 3,
      snapshot: answer("N5-VOC-0001", false).snapshot,
    };
    const raw = {
      version: 1,
      reviews: { "N5-VOC-0001": legacyReview },
      days: { "2026-12-03": 2 },
      xp: 20,
      goal: "n5",
      solved: { "N5-VOC-0002": true },
      stamps: {},
      plan: null,
      planDirty: false,
    };
    const parsed = parseProgress(raw);
    expect(parsed.reviews["N5-VOC-0001"]).toEqual(legacyReview);
    expect(parsed.reviews["N5-VOC-0001"]).not.toHaveProperty("answeredAt");
    expect(parsed.solved).toEqual({ "N5-VOC-0002": true });
    expect(parsed.solvedAt).toBeUndefined();
  });

  it("keeps valid timestamps and drops invalid answeredAt and solvedAt values", () => {
    const baseReview = {
      questionId: "N5-VOC-0001",
      level: "n5",
      section: "VOC",
      stage: 0,
      dueAt: start + REVIEW_INTERVALS[0],
      misses: 1,
      snapshot: answer("N5-VOC-0001", false).snapshot,
    };
    const raw = {
      version: 1,
      reviews: {
        valid: { ...baseReview, questionId: "valid", answeredAt: start },
        stringDate: { ...baseReview, questionId: "stringDate", answeredAt: "2026-12-03T03:00:00Z" },
        zero: { ...baseReview, questionId: "zero", answeredAt: 0 },
        negative: { ...baseReview, questionId: "negative", answeredAt: -100 },
        float: { ...baseReview, questionId: "float", answeredAt: 1.5 },
        nan: { ...baseReview, questionId: "nan", answeredAt: Number.NaN },
        inf: { ...baseReview, questionId: "inf", answeredAt: Number.POSITIVE_INFINITY },
        huge: { ...baseReview, questionId: "huge", answeredAt: 1e20 },
        nil: { ...baseReview, questionId: "nil", answeredAt: null },
      },
      days: {},
      xp: 0,
      goal: null,
      solved: { a: true, b: true },
      solvedAt: {
        a: start,
        str: "2026-12-03T03:00:00Z",
        zero: 0,
        negative: -1,
        float: 12.5,
        nan: Number.NaN,
        inf: Number.POSITIVE_INFINITY,
        huge: 1e20,
        nil: null,
      },
      stamps: {},
      plan: null,
      planDirty: false,
    };
    const parsed = parseProgress(raw);
    expect(parsed.reviews.valid.answeredAt).toBe(start);
    for (const key of ["stringDate", "zero", "negative", "float", "nan", "inf", "huge", "nil"]) {
      expect(parsed.reviews[key]).toEqual({ ...baseReview, questionId: key });
      expect(parsed.reviews[key]).not.toHaveProperty("answeredAt");
    }
    expect(parsed.solved).toEqual({ a: true, b: true });
    expect(parsed.solvedAt).toEqual({ a: start });

    expect(parseProgress({ version: 1, reviews: {}, days: {}, solvedAt: "bad" }).solvedAt).toBeUndefined();
    expect(parseProgress({ version: 1, reviews: {}, days: {}, solvedAt: { a: "bad" } }).solvedAt).toBeUndefined();
  });
});

describe("mergeProgress", () => {
  it("adds guest work to an account without losing either side", () => {
    const own = recordAnswer(recordAnswer(emptyProgress, answer("both", false), start), answer("own", true), start);
    const guest = recordAnswer(recordAnswer(emptyProgress, answer("both", false), start + HOUR), answer("guest", true), start + HOUR);
    const merged = mergeProgress(guest, own);
    expect(merged.reviews.both).toMatchObject({ misses: 2, answeredAt: start + HOUR });
    expect(Object.keys(merged.solved).sort()).toEqual(["guest", "own"]);
    expect(merged.solvedAt).toEqual({ own: start, guest: start + HOUR });
    expect(merged.days).toEqual({ [jstDay(start)]: 4 });
    expect(merged.xp).toBe(own.xp + guest.xp);
  });

  it("keeps the exam plan that was made last and still has to be uploaded", () => {
    const plan = (level: string, createdAt: number) => ({ exam: "jlpt" as const, level, examDate: "2099-07-04", createdAt });
    const own = { ...emptyProgress, plan: plan("n3", 1_000) };
    expect(mergeProgress({ ...emptyProgress, plan: plan("n2", 2_000), planDirty: true }, own)).toMatchObject({ plan: { level: "n2" }, planDirty: true });
    expect(mergeProgress({ ...emptyProgress, plan: plan("n2", 500), planDirty: true }, own)).toMatchObject({ plan: { level: "n3" }, planDirty: false });
    expect(mergeProgress({ ...emptyProgress, planDirty: true }, own)).toMatchObject({ plan: { level: "n3" }, planDirty: false });
  });
});
