import { describe, expect, it } from "vitest";
import { isReminderDue, localClock, type ReminderCandidate } from "./reminder";

const candidate: ReminderCandidate = {
  userId: "u",
  exam: "jlpt",
  level: "n3",
  examDate: "2027-07-04",
  reminderHour: 20,
  timezone: "Asia/Tokyo",
  unsubscribeToken: "00000000-0000-4000-8000-000000000001",
  locale: "en",
};

describe("localClock", () => {
  it("reads the wall clock and local midnight in the user's timezone", () => {
    const now = Date.parse("2027-01-10T11:30:00Z");
    expect(localClock(now, "Asia/Tokyo")).toEqual({ date: "2027-01-10", hour: 20, dayStart: Date.parse("2027-01-09T15:00:00Z") });
    expect(localClock(now, "America/New_York")).toEqual({ date: "2027-01-10", hour: 6, dayStart: Date.parse("2027-01-10T05:00:00Z") });
  });

  it("falls back to UTC for an unknown timezone", () => {
    expect(localClock(Date.parse("2027-01-10T23:00:00Z"), "Mars/Base").date).toBe("2027-01-10");
  });
});

describe("isReminderDue", () => {
  it("is due only during the chosen local hour", () => {
    expect(isReminderDue(candidate, Date.parse("2027-01-10T11:00:00Z"))).toBe(true);
    expect(isReminderDue(candidate, Date.parse("2027-01-10T11:59:00Z"))).toBe(true);
    expect(isReminderDue(candidate, Date.parse("2027-01-10T12:00:00Z"))).toBe(false);
    expect(isReminderDue({ ...candidate, timezone: "Europe/London" }, Date.parse("2027-01-10T11:00:00Z"))).toBe(false);
  });

  it("uses the default hour when none is set", () => {
    expect(isReminderDue({ ...candidate, reminderHour: null, timezone: null }, Date.parse("2027-01-10T20:00:00Z"))).toBe(true);
  });

  it("stops after the exam date", () => {
    expect(isReminderDue({ ...candidate, examDate: "2027-01-09" }, Date.parse("2027-01-10T11:00:00Z"))).toBe(false);
  });
});
