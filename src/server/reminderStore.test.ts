import { beforeEach, describe, expect, it, vi } from "vitest";

const updates: { values: unknown; token: unknown }[] = [];
let matched: { user_id: string }[] = [];

vi.mock("./admin", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (values: unknown) => ({
        eq: (_column: string, token: unknown) => ({
          select: async () => {
            updates.push({ values, token });
            return { data: matched, error: null };
          },
        }),
      }),
    }),
  }),
}));

const { unsubscribeByToken } = await import("./reminderStore");
const token = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  updates.length = 0;
});

describe("unsubscribeByToken", () => {
  it("turns reminders off for the plan holding the token", async () => {
    matched = [{ user_id: "u" }];
    expect(await unsubscribeByToken(token)).toBe("done");
    expect(updates).toEqual([{ values: { reminder_enabled: false }, token }]);
  });

  it("reports an unknown token as invalid", async () => {
    matched = [];
    expect(await unsubscribeByToken(token)).toBe("invalid");
  });

  it("never queries with a malformed token", async () => {
    expect(await unsubscribeByToken("' or 1=1")).toBe("invalid");
    expect(updates).toEqual([]);
  });
});
