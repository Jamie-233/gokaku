import { describe, expect, it } from "vitest";
import {
  REVIEW_INTERVALS,
  answeredToday,
  dayStreak,
  dueReviews,
  dueReviewsForExam,
  emptyProgress,
  jstDay,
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
});
