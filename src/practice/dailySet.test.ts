import { describe, expect, it } from "vitest";
import { dailySet, parseDailyLimit } from "./dailySet";

describe("JLPT plan practice", () => {
  it("accepts only a single count in the range produced by daily plans", () => {
    for (const bad of [undefined, null, ["11"], "11x", "11.5", "04", "0", "4", "26", "900", "-5"]) {
      expect(parseDailyLimit(bad)).toBeNull();
    }
    expect(["5", "11", "25"].map(parseDailyLimit)).toEqual([5, 11, 25]);
  });

  it("gives eleven distinct questions from a 289-question pool and rotates on the JST day boundary", () => {
    const pool = Array.from({ length: 289 }, (_, i) => ({ id: String(i), passage: null }));
    const date = Date.parse("2026-12-20T15:00:00Z");
    const questions = dailySet(pool, 11, date);
    expect(new Set(questions).size).toBe(11);
    expect(dailySet(pool, 11, date + 86_399_999)).toEqual(questions);
    expect(dailySet(pool, 11, date + 86_400_000)).not.toEqual(questions);
    expect(pool).toHaveLength(289);
    expect(dailySet(pool.slice(0, 3), 11, date)).toEqual(pool.slice(0, 3));
    expect(dailySet([], 11, date)).toEqual([]);
  });

  it("preserves complete passage groups in order where they fit the limit", () => {
    const pool = ["a", "a", "a", "b", "b", "b", "c", "c"].map((id, i) => ({ id: String(i), passage: { id } }));
    for (let day = 1; day < 5; day++) {
      const questions = dailySet(pool, 5, day * 86_400_000);
      expect(questions).toHaveLength(5);
      for (const question of questions) {
        const same = (item: typeof question) => item.passage.id === question.passage.id;
        expect(questions.filter(same)).toEqual(pool.filter(same));
      }
    }
  });

  it("picks distinct question slices across rounds within the same JST day", () => {
    const pool = Array.from({ length: 45 }, (_, i) => ({ id: `Q-${i}`, passage: null }));
    const now = Date.parse("2026-12-21T03:00:00Z");
    const firstRound = dailySet(pool, 10, now, 0);
    const secondRound = dailySet(pool, 10, now, 1);
    const thirdRound = dailySet(pool, 10, now, 2);

    expect(firstRound).toEqual(dailySet(pool, 10, now));
    expect(firstRound).toHaveLength(10);
    expect(secondRound).toHaveLength(10);
    expect(thirdRound).toHaveLength(10);
    expect(new Set([...firstRound, ...secondRound, ...thirdRound].map((item) => item.id)).size).toBe(30);
  });
});
