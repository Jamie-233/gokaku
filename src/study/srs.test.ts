import { describe, expect, it } from "vitest";
import {
  buildSrsQueue,
  diffUnsyncedSrs,
  gradeSrsCard,
  isSrsDue,
  memoryStrength,
  mergeSrsMaps,
  previewIntervals,
  sanitizeSrsCard,
  studyStatusFromSrs,
} from "./srs";

const BASE_TIME = Date.UTC(2026, 11, 14, 0, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

describe("SRS scheduling", () => {
  it("schedules progressive intervals across good reviews", () => {
    const first = gradeSrsCard(undefined, "good", BASE_TIME);
    expect(first.intervalDays).toBe(1);
    expect(first.reps).toBe(1);

    const second = gradeSrsCard(first, "good", BASE_TIME + DAY_MS);
    expect(second.intervalDays).toBe(3);
    expect(second.reps).toBe(2);

    const third = gradeSrsCard(second, "good", BASE_TIME + 4 * DAY_MS);
    expect(third.intervalDays).toBe(8);
    expect(third.reps).toBe(3);
    expect(studyStatusFromSrs(third, "good")).toBe("mastered");
  });

  it("resets reps and schedules 10-minute retry on again", () => {
    const good = gradeSrsCard(undefined, "easy", BASE_TIME);
    const lapsed = gradeSrsCard(good, "again", BASE_TIME + DAY_MS);
    expect(lapsed.reps).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.intervalDays).toBe(0);
    expect(lapsed.dueAt).toBe(BASE_TIME + DAY_MS + 10 * 60 * 1000);
    expect(studyStatusFromSrs(lapsed, "again")).toBe("learning");
  });

  it("clamps ease at minimum floor across repeated hard/again ratings", () => {
    let card = gradeSrsCard(undefined, "again", BASE_TIME);
    for (let i = 0; i < 10; i++) {
      card = gradeSrsCard(card, "again", BASE_TIME + i * 1000);
    }
    expect(card.ease).toBe(1.3);
  });

  it("orders due cards oldest-first before learning and fresh cards", () => {
    const entries = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }, { id: "E" }];
    const srs = {
      B: { dueAt: BASE_TIME - 1000, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, lastReviewedAt: BASE_TIME - DAY_MS },
      C: { dueAt: BASE_TIME - 5000, intervalDays: 3, ease: 2.5, reps: 2, lapses: 0, lastReviewedAt: BASE_TIME - 3 * DAY_MS },
      E: { dueAt: BASE_TIME + DAY_MS, intervalDays: 7, ease: 2.5, reps: 3, lapses: 0, lastReviewedAt: BASE_TIME },
    };
    const progress = { D: "learning" as const, E: "mastered" as const };
    const { due, learning, fresh, queue } = buildSrsQueue(entries, srs, progress, BASE_TIME);

    expect(due.map((item) => item.id)).toEqual(["C", "B"]);
    expect(learning.map((item) => item.id)).toEqual(["D"]);
    expect(fresh.map((item) => item.id)).toEqual(["A"]);
    expect(queue.map((item) => item.id)).toEqual(["C", "B", "D", "A"]);
    expect(isSrsDue(srs.B, BASE_TIME)).toBe(true);
    expect(isSrsDue(srs.E, BASE_TIME)).toBe(false);
  });

  it("computes memory strength and interval previews", () => {
    expect(memoryStrength(undefined, undefined)).toBe("new");
    expect(memoryStrength(undefined, "mastered")).toBe("strong");
    const preview = previewIntervals(undefined, BASE_TIME);
    expect(preview.again.minutes).toBe(10);
    expect(preview.hard.days).toBe(1);
    expect(preview.good.days).toBe(1);
    expect(preview.easy.days).toBe(4);
  });

  it("merges local and remote SRS maps by latest review timestamp and computes upload delta", () => {
    const older = gradeSrsCard(undefined, "good", BASE_TIME);
    const newer = gradeSrsCard(older, "good", BASE_TIME + DAY_MS);
    const localOnly = gradeSrsCard(undefined, "easy", BASE_TIME + 2 * DAY_MS);
    const remoteOnly = gradeSrsCard(undefined, "hard", BASE_TIME + 3 * DAY_MS);

    const local = { A: newer, B: older, C: localOnly };
    const remote = { A: older, B: newer, D: remoteOnly };
    const merged = mergeSrsMaps(local, remote);

    expect(merged.A).toEqual(newer);
    expect(merged.B).toEqual(newer);
    expect(merged.C).toEqual(localOnly);
    expect(merged.D).toEqual(remoteOnly);

    const delta = diffUnsyncedSrs(merged, remote);
    expect(delta.map((item) => item.id).sort()).toEqual(["A", "C"]);
  });

  it("sanitizes SRS card payloads within database check bounds", () => {
    expect(sanitizeSrsCard(null)).toBeNull();
    expect(sanitizeSrsCard({ dueAt: BASE_TIME })).toBeNull();
    const cleaned = sanitizeSrsCard({
      dueAt: BASE_TIME + 0.4,
      intervalDays: 500,
      ease: 9.5,
      reps: 4,
      lapses: 1,
      lastReviewedAt: BASE_TIME,
    });
    expect(cleaned).toEqual({
      dueAt: BASE_TIME,
      intervalDays: 365,
      ease: 4,
      reps: 4,
      lapses: 1,
      lastReviewedAt: BASE_TIME,
    });
  });
});
