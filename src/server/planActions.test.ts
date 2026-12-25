import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudyPlan } from "@/practice/plan";
import { saveStudyPlan, syncStudyPlan } from "./planActions";

type Row = Record<string, unknown>;

const userId = "00000000-0000-4000-8000-00000000000a";
let rows: Map<string, Row>;

const fakeSupabase = {
  auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
  from: () => ({
    select: () => ({
      eq: (_: string, id: string) => ({
        maybeSingle: async () => ({ data: rows.get(id) ?? null, error: null }),
      }),
    }),
    upsert: async (row: Row) => {
      const id = row.user_id as string;
      rows.set(id, { reminder_enabled: false, timezone: null, ...rows.get(id), ...row });
      return { error: null };
    },
  }),
};

vi.mock("@/auth/server", () => ({ createSupabaseServer: async () => fakeSupabase }));

const plan: StudyPlan = { exam: "jlpt", level: "n3", examDate: "2099-01-01", createdAt: 0 };

beforeEach(() => {
  rows = new Map();
  vi.useFakeTimers({ now: Date.parse("2098-06-01T00:00:00Z"), toFake: ["Date"] });
});

describe("study plan sync", () => {
  it("does not resurrect a plan deleted on another device", async () => {
    await saveStudyPlan(plan, "Asia/Tokyo", userId);
    const deviceB = await syncStudyPlan(plan, false, "Asia/Tokyo", userId);
    expect(deviceB).toEqual({ plan });

    expect(await saveStudyPlan(null, "Asia/Tokyo", userId)).toEqual({ ok: true });
    expect(await syncStudyPlan(plan, false, "Asia/Tokyo", userId)).toEqual({ plan: null });
    expect(rows.get(userId)).toMatchObject({ exam: null, level: null, exam_date: null, reminder_enabled: false });
  });

  it("uploads a local plan when the account never had one", async () => {
    expect(await syncStudyPlan(plan, false, "Asia/Tokyo", userId)).toEqual({ plan });
    expect(rows.get(userId)).toMatchObject({ exam: "jlpt", level: "n3", exam_date: "2099-01-01" });
  });

  it("uploads an unsynced local edit over the cloud", async () => {
    await saveStudyPlan(null, "Asia/Tokyo", userId);
    expect(await syncStudyPlan(plan, true, "Asia/Tokyo", userId)).toEqual({ plan });
    expect(rows.get(userId)).toMatchObject({ exam: "jlpt" });
  });

  it("neither reads nor writes when another account is signed in by the time the request arrives", async () => {
    await saveStudyPlan(plan, "Asia/Tokyo", userId);
    const stored = { ...rows.get(userId) };
    for (const learnerId of ["00000000-0000-4000-8000-00000000000b", null, undefined]) {
      expect(await syncStudyPlan({ ...plan, level: "n1" }, true, "Asia/Tokyo", learnerId)).toBeNull();
      expect(await saveStudyPlan(null, "Asia/Tokyo", learnerId)).toEqual({ ok: false });
    }
    expect(rows.get(userId)).toEqual(stored);
  });

  it("keeps the stored timezone when the browser's is unknown", async () => {
    await saveStudyPlan(plan, "Asia/Tokyo", userId);
    await saveStudyPlan({ ...plan, level: "n2" }, "Mars/Olympus", userId);
    expect(rows.get(userId)).toMatchObject({ level: "n2", timezone: "Asia/Tokyo" });
  });
});
