import { describe, expect, it, vi } from "vitest";
import type { ReminderCandidate } from "@/practice/reminder";
import type { EmailMessage, EmailResult } from "./email";
import { parseRemindersSetting, runStudyReminders, type ReminderStore } from "./studyReminders";

const now = Date.parse("2027-01-10T11:00:00Z");

function candidate(overrides: Partial<ReminderCandidate> = {}): ReminderCandidate {
  return {
    userId: "tokyo",
    exam: "jlpt",
    level: "n3",
    examDate: "2027-07-04",
    reminderHour: 20,
    timezone: "Asia/Tokyo",
    unsubscribeToken: "00000000-0000-4000-8000-000000000001",
    locale: "ja",
    ...overrides,
  };
}

function memoryStore(candidates: ReminderCandidate[], options: { enabled?: boolean; today?: number } = {}) {
  const claims = new Set<string>();
  const store: ReminderStore = {
    remindersEnabled: async () => options.enabled ?? true,
    listCandidates: vi.fn(async () => candidates),
    progress: async () => ({ total: 300, solved: 0, today: options.today ?? 2 }),
    claim: async (userId, sentOn) => {
      const key = `${userId}:${sentOn}`;
      if (claims.has(key)) return false;
      claims.add(key);
      return true;
    },
    release: async (userId, sentOn) => {
      claims.delete(`${userId}:${sentOn}`);
    },
    recipient: async (userId) => `${userId}@example.com`,
  };
  return store;
}

function sender() {
  const sent: EmailMessage[] = [];
  const send = vi.fn(async (message: EmailMessage) => {
    sent.push(message);
    return { sent: true as const };
  });
  return { sent, send };
}

describe("runStudyReminders", () => {
  it("sends nothing while the setting is off", async () => {
    const store = memoryStore([candidate()], { enabled: false });
    const { send } = sender();
    const summary = await runStudyReminders(store, send, now);
    expect(summary).toMatchObject({ enabled: false, sent: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(store.listCandidates).not.toHaveBeenCalled();
  });

  it("sends only to users whose local reminder window is open", async () => {
    const { sent, send } = sender();
    const summary = await runStudyReminders(memoryStore([candidate(), candidate({ userId: "london", timezone: "Europe/London" })]), send, now);
    expect(summary).toMatchObject({ enabled: true, due: 1, sent: 1 });
    expect(sent.map((message) => message.to)).toEqual(["tokyo@example.com"]);
  });

  it("sends a localized email from the study address with a one-click unsubscribe header", async () => {
    const { sent, send } = sender();
    await runStudyReminders(memoryStore([candidate()]), send, now);
    const [message] = sent;
    expect(message.from).toBe("Gokaku <study@gokaku.me>");
    expect(message.subject).toContain("JLPT N3");
    expect(message.text).toContain("今日の目標");
    expect(message.text).toContain("/ja/unsubscribe?token=00000000-0000-4000-8000-000000000001");
    expect(message.headers).toEqual({
      "List-Unsubscribe": "<https://gokaku.me/api/reminders/unsubscribe?token=00000000-0000-4000-8000-000000000001&locale=ja>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  it("skips users who already reached today's target", async () => {
    const { send } = sender();
    const summary = await runStudyReminders(memoryStore([candidate()], { today: 40 }), send, now);
    expect(summary).toMatchObject({ due: 1, reachedTarget: 1, sent: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it("sends at most one email per user per local day", async () => {
    const store = memoryStore([candidate()]);
    const { send } = sender();
    await runStudyReminders(store, send, now);
    await runStudyReminders(store, send, now + 30 * 60 * 1000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("catches up when the hourly run at the chosen hour was missed", async () => {
    const { send } = sender();
    const summary = await runStudyReminders(memoryStore([candidate()]), send, now + 2 * 60 * 60 * 1000);
    expect(summary).toMatchObject({ due: 1, sent: 1 });
  });

  it("retries a failed send on a later run the same day, then stops after it succeeds", async () => {
    const store = memoryStore([candidate()]);
    const send = vi
      .fn<(message: EmailMessage) => Promise<EmailResult>>()
      .mockResolvedValueOnce({ sent: false, reason: "http_error" })
      .mockResolvedValue({ sent: true });
    const first = await runStudyReminders(store, send, now);
    const second = await runStudyReminders(store, send, now + 60 * 60 * 1000);
    const third = await runStudyReminders(store, send, now + 2 * 60 * 60 * 1000);
    expect([first.failures, second.sent, third.sent]).toEqual([1, 1, 0]);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("parseRemindersSetting", () => {
  it.each([
    [{ enabled: true }, true],
    [{ enabled: "true" }, false],
    [null, false],
    [undefined, false],
  ])("reads %j as %s", (value, expected) => {
    expect(parseRemindersSetting(value)).toBe(expected);
  });
});
