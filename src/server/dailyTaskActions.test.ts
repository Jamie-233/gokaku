import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DailyTaskRecord } from "@/study/dailyTask";
import { loadDailyTask, saveDailyTask } from "./dailyTaskActions";

type Row = Record<string, unknown>;

const userId = "00000000-0000-4000-8000-00000000000a";
let rows: Map<string, Row>;
let simulateError = false;

const fakeSupabase = {
  auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
  from: () => ({
    select: () => {
      const filters: Record<string, string> = {};
      const chain = {
        eq: (col: string, val: string) => {
          filters[col] = val;
          return chain;
        },
        maybeSingle: async () => {
          if (simulateError) return { data: null, error: { code: "42P01" } };
          const key = `${filters.user_id}:${filters.exam}:${filters.level}:${filters.task_date}`;
          return { data: rows.get(key) ?? null, error: null };
        },
      };
      return chain;
    },
    upsert: async (row: Row) => {
      if (simulateError) return { error: { code: "42P01" } };
      const key = `${row.user_id}:${row.exam}:${row.level}:${row.task_date}`;
      rows.set(key, row);
      return { error: null };
    },
  }),
};

vi.mock("@/auth/server", () => ({ createSupabaseServer: async () => fakeSupabase }));

const sampleTask: DailyTaskRecord = {
  exam: "jlpt",
  level: "n2",
  dateIso: "2026-12-24",
  dailyMinutes: 20,
  questionIds: ["N2-VOC-0001", "N2-GRA-0001"],
  buckets: { "N2-VOC-0001": "weak", "N2-GRA-0001": "due" },
  outcomes: { "N2-VOC-0001": true },
  currentIndex: 1,
  elapsedSeconds: 45,
  startedAt: 1700000000000,
  completedAt: null,
};

beforeEach(() => {
  rows = new Map();
  simulateError = false;
});

describe("dailyTaskActions", () => {
  it("saves and reloads a user's daily task", async () => {
    expect(await saveDailyTask(sampleTask)).toEqual({ ok: true });
    const loaded = await loadDailyTask("n2", "2026-12-24");
    expect(loaded).toEqual({ ok: true, task: sampleTask });
  });

  it("rejects invalid levels or dates cleanly", async () => {
    expect(await loadDailyTask("n9", "2026-12-24")).toEqual({ ok: false, task: null });
    expect(await loadDailyTask("n2", "bad-date")).toEqual({ ok: false, task: null });
    expect(await saveDailyTask({ ...sampleTask, questionIds: [] })).toEqual({ ok: false });
  });

  it("degrades gracefully when the daily_tasks table is unavailable", async () => {
    simulateError = true;
    expect(await saveDailyTask(sampleTask)).toEqual({ ok: false });
    expect(await loadDailyTask("n2", "2026-12-24")).toEqual({ ok: false, task: null });
  });
});
