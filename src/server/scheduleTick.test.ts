import { describe, expect, it } from "vitest";
import type { ScheduleDefault, ScheduledTask, TaskKind } from "@/schedule/model";
import type { NotifyResult } from "./scheduleNotify";
import { runTick, type ScheduleTickPorts } from "./scheduleTick";

const MONDAY_0800_JST = new Date("2026-12-13T23:00:00.000Z");

function rule(kind: TaskKind, overrides: Partial<ScheduleDefault> = {}): ScheduleDefault {
  return {
    kind,
    enabled: true,
    defaultTimeJst: "12:00",
    weekday: null,
    notifyBeforeMinutes: 240,
    defaultPlatforms: [],
    notifyEmail: "owner@gokaku.me",
    updatedAt: "2026-12-08T00:00:00.000Z",
    ...overrides,
  };
}

function task(id: string, overrides: Partial<ScheduledTask> = {}): ScheduledTask {
  return {
    id,
    kind: "daily_question",
    scheduledDate: "2026-12-14",
    scheduledAt: "2026-12-14T03:00:00.000Z",
    status: "pending_review",
    title: id,
    platforms: [],
    questionId: null,
    payload: { blocks: [] },
    notes: "",
    publishedUrls: {},
    notifiedAt: null,
    approvedAt: null,
    publishedAt: null,
    createdAt: "2026-12-13T23:00:00.000Z",
    updatedAt: "2026-12-13T23:00:00.000Z",
    ...overrides,
  };
}

function fakePorts(overrides: Partial<ScheduleTickPorts>) {
  const notified: string[] = [];
  const ports: ScheduleTickPorts = {
    loadDefaults: async () => [rule("daily_question"), rule("seo_index_check", { weekday: 1, defaultTimeJst: "09:30", notifyBeforeMinutes: 90 })],
    createDraftIfMissing: async () => true,
    loadPendingUnnotified: async () => [],
    loadApprovedDue: async () => [],
    notify: async (): Promise<NotifyResult> => ({ sent: true }),
    markNotified: async (id) => {
      notified.push(id);
    },
    ...overrides,
  };
  return { ports, notified };
}

describe("runTick", () => {
  it("keeps going when one kind's draft or one task's email fails, and reports each failure", async () => {
    const { ports, notified } = fakePorts({
      createDraftIfMissing: async (taskDefault) => {
        if (taskDefault.kind === "daily_question") throw new Error("content unreadable");
        return true;
      },
      loadPendingUnnotified: async () => [task("bad"), task("good"), task("http")],
      notify: async (pending) => {
        if (pending.id === "bad") throw new Error("boom");
        if (pending.id === "http") return { sent: false, reason: "http_error" };
        return { sent: true };
      },
    });

    const summary = await runTick(ports, MONDAY_0800_JST);

    expect(summary).toEqual({
      ok: true,
      created: 1,
      notified: 1,
      reminded: 0,
      unsent: 0,
      failures: [
        { step: "create_draft", kind: "daily_question", error: "content unreadable" },
        { step: "notify", kind: "daily_question", taskId: "bad", error: "boom" },
        { step: "notify", kind: "daily_question", taskId: "http", error: "http_error" },
      ],
    });
    expect(notified).toEqual(["good"]);
  });

  it("still sends due emails when loading pending tasks fails", async () => {
    const { ports, notified } = fakePorts({
      loadPendingUnnotified: async () => {
        throw new Error("timeout");
      },
      loadApprovedDue: async () => [task("due", { status: "approved", scheduledAt: "2026-12-13T22:00:00.000Z" })],
    });

    const summary = await runTick(ports, MONDAY_0800_JST);

    expect(summary).toMatchObject({ ok: true, reminded: 1, failures: [{ step: "load_tasks", error: "timeout" }] });
    expect(notified).toEqual(["due"]);
  });

  it("counts unconfigured email as unsent, not as a failure", async () => {
    const { ports } = fakePorts({
      loadPendingUnnotified: async () => [task("pending")],
      notify: async () => ({ sent: false, reason: "missing_api_key" }),
    });

    expect(await runTick(ports, MONDAY_0800_JST)).toMatchObject({ ok: true, notified: 0, unsent: 1, failures: [] });
  });

  it("sends the review email at the 08:00 run only once the lead time has started", async () => {
    const sent: string[] = [];
    const { ports } = fakePorts({
      loadPendingUnnotified: async () => [
        task("noon", { scheduledAt: "2026-12-14T03:00:00.000Z" }),
        task("evening", { scheduledAt: "2026-12-14T10:00:00.000Z" }),
      ],
      notify: async (pending) => {
        sent.push(pending.id);
        return { sent: true };
      },
    });

    await runTick(ports, MONDAY_0800_JST);

    expect(sent).toEqual(["noon"]);
  });

  it("does not repeat the due email after one was sent at or after the scheduled time", async () => {
    const { ports, notified } = fakePorts({
      loadApprovedDue: async () => [
        task("reminded", { status: "approved", scheduledAt: "2026-12-13T22:00:00.000Z", notifiedAt: "2026-12-13T22:30:00.000Z" }),
        task("fresh", { status: "approved", scheduledAt: "2026-12-13T22:00:00.000Z", notifiedAt: "2026-12-13T20:00:00.000Z" }),
      ],
    });

    expect(await runTick(ports, MONDAY_0800_JST)).toMatchObject({ reminded: 1 });
    expect(notified).toEqual(["fresh"]);
  });

  it("creates only the drafts whose cadence matches the JST weekday", async () => {
    const created: TaskKind[] = [];
    const { ports } = fakePorts({
      createDraftIfMissing: async (taskDefault) => {
        created.push(taskDefault.kind);
        return true;
      },
    });

    await runTick(ports, new Date("2026-12-14T23:00:00.000Z"));

    expect(created).toEqual(["daily_question"]);
  });

  it("reports unavailable when defaults cannot be loaded", async () => {
    const { ports } = fakePorts({
      loadDefaults: async () => {
        throw new Error("db down");
      },
    });

    expect(await runTick(ports, MONDAY_0800_JST)).toEqual({ ok: false, reason: "unavailable" });
  });
});
