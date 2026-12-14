import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMS } from "@/domain/exams";
import { claimFreeExamRun, resolveMockAccess } from "./mockAccess";

const mocks = vi.hoisted(() => ({
  service: null as Record<string, unknown> | null,
  user: null as { id: string } | null,
  hasAccess: vi.fn<(...args: unknown[]) => Promise<boolean>>(),
}));

vi.mock("./admin", () => ({
  createServiceClient: () => mocks.service,
}));

vi.mock("./access", () => ({
  getSignedInUser: async () => mocks.user,
  hasAccess: (...args: unknown[]) => mocks.hasAccess(...args),
}));

function createFreeRunQuery(rows: { user_id: string; exam: string; level: string }[], error: unknown = null) {
  const filters: Record<string, string> = {};
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      filters[column] = value;
      return builder;
    },
    maybeSingle: async () => {
      if (error) return { data: null, error };
      const hit = rows.find(
        (row) => row.user_id === filters.user_id && row.exam === filters.exam && row.level === filters.level,
      );
      return { data: hit ? { user_id: hit.user_id } : null, error: null };
    },
    upsert: (payload: { user_id: string; exam: string; level: string }) => ({
      select: async () => {
        if (error) return { data: null, error };
        const exists = rows.some(
          (row) => row.user_id === payload.user_id && row.exam === payload.exam && row.level === payload.level,
        );
        if (exists) return { data: [], error: null };
        rows.push(payload);
        return { data: [{ user_id: payload.user_id }], error: null };
      },
    }),
  };
  return {
    filters,
    client: {
      from: (table: string) => {
        if (table !== "free_exam_runs") throw new Error(`unexpected table ${table}`);
        return builder;
      },
    },
  };
}

const initialToeicPricing = EXAMS.toeic.pricing;

beforeEach(() => {
  mocks.service = null;
  mocks.user = { id: "user-1" };
  mocks.hasAccess.mockReset();
  mocks.hasAccess.mockResolvedValue(false);
});

afterEach(() => {
  EXAMS.toeic.pricing = initialToeicPricing;
});

describe("resolveMockAccess", () => {
  it("grants unlimited exam mode and full breakdown for signed-in users while an exam is free", async () => {
    EXAMS.toeic.pricing = "free";
    const toeic = await resolveMockAccess({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(toeic.access).toEqual({ study: true, exam: { kind: "unlimited" }, breakdown: true });
  });

  it("isolates free exam runs by exam and level so JLPT usage does not block TOEIC when paid", async () => {
    EXAMS.toeic.pricing = "paid";
    const query = createFreeRunQuery([{ user_id: "user-1", exam: "jlpt", level: "n3" }]);
    mocks.service = query.client;

    const toeic = await resolveMockAccess({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(query.filters).toEqual({ user_id: "user-1", exam: "toeic", level: "all" });
    expect(toeic.access.exam).toEqual({ kind: "free", remaining: 1, total: 1 });

    const jlpt = await resolveMockAccess({ exam: "jlpt", level: "n3", mockId: "n3-01" });
    expect(jlpt.access.exam).toEqual({ kind: "usedUp", total: 1 });
  });

  it("denies free exam runs when the service client is missing or errors on a paid exam", async () => {
    EXAMS.toeic.pricing = "paid";
    const noClient = await resolveMockAccess({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(noClient.access.exam).toEqual({ kind: "usedUp", total: 1 });

    mocks.service = createFreeRunQuery([], { message: "boom" }).client;
    const errored = await resolveMockAccess({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(errored.access.exam).toEqual({ kind: "usedUp", total: 1 });
  });
});

describe("claimFreeExamRun", () => {
  it("claims once per exam and level and rejects duplicates", async () => {
    const rows: { user_id: string; exam: string; level: string }[] = [];
    mocks.service = createFreeRunQuery(rows).client;

    expect(await claimFreeExamRun("user-1", { exam: "toeic", level: "all", mockId: "toeic-01" })).toBe(true);
    expect(await claimFreeExamRun("user-1", { exam: "toeic", level: "all", mockId: "toeic-01" })).toBe(false);
    expect(await claimFreeExamRun("user-1", { exam: "jlpt", level: "n3", mockId: "n3-01" })).toBe(true);
    expect(rows).toHaveLength(2);
  });

  it("returns false when service client is unavailable", async () => {
    expect(await claimFreeExamRun("user-1", { exam: "toeic", level: "all", mockId: "toeic-01" })).toBe(false);
  });
});
