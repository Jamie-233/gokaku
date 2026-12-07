import { describe, expect, it } from "vitest";
import { JLPT_2026_SESSIONS, isPastJstDate, jstDateIso, nextJlptExam } from "./jlptSchedule";

const at = (iso: string) => Date.parse(iso);

describe("jstDateIso", () => {
  it("switches to the next calendar day at midnight JST", () => {
    expect(jstDateIso(at("2026-07-04T14:59:59.999Z"))).toBe("2026-07-04");
    expect(jstDateIso(at("2026-07-04T15:00:00Z"))).toBe("2026-07-05");
  });
});

describe("nextJlptExam", () => {
  it("counts whole JST days until the next test", () => {
    const next = nextJlptExam(at("2026-07-04T14:59:59Z"));
    expect(next?.session.examDateIso).toBe("2026-07-05");
    expect(next?.daysLeft).toBe(1);
  });

  it("reports zero days for the whole test day in JST", () => {
    expect(nextJlptExam(at("2026-07-04T15:00:00Z"))?.daysLeft).toBe(0);
    const lastMoment = nextJlptExam(at("2026-07-05T14:59:59Z"));
    expect(lastMoment?.session.examDateIso).toBe("2026-07-05");
    expect(lastMoment?.daysLeft).toBe(0);
  });

  it("rolls to the following test once the test day ends in JST", () => {
    const next = nextJlptExam(at("2026-07-05T15:00:00Z"));
    expect(next?.session.examDateIso).toBe("2026-12-06");
    expect(next?.daysLeft).toBe(153);
  });

  it("returns null once no announced test is still ahead", () => {
    expect(nextJlptExam(at("2026-12-06T14:59:59Z"))?.daysLeft).toBe(0);
    expect(nextJlptExam(at("2026-12-06T15:00:00Z"))).toBeNull();
  });

  it("picks the earliest upcoming test whatever the list order", () => {
    const reversed = [...JLPT_2026_SESSIONS].reverse();
    expect(nextJlptExam(at("2026-01-01T00:00:00Z"), reversed)?.session.id).toBe("2026-1");
  });
});

describe("isPastJstDate", () => {
  it("treats a date as past only after it ends in JST", () => {
    expect(isPastJstDate("2026-12-06", new Date("2026-12-06T14:59:59Z"))).toBe(false);
    expect(isPastJstDate("2026-12-06", new Date("2026-12-06T15:00:00Z"))).toBe(true);
  });
});
