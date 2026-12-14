import { beforeEach, describe, expect, it, vi } from "vitest";

const role = vi.hoisted(() => ({ value: "user" as string | null }));
const capture = vi.hoisted(() => vi.fn(async () => true));

vi.mock("./admin", () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: role.value ? { role: role.value } : null }) }),
      }),
    }),
  }),
}));

vi.mock("@/analytics/posthog", () => ({ captureServerEvent: capture }));

import { captureUserEvent } from "./analytics";

describe("captureUserEvent", () => {
  beforeEach(() => {
    capture.mockClear();
  });

  it("sends events for regular users", async () => {
    role.value = "user";
    expect(await captureUserEvent("checkout_started", "user-1", { plan: "annual" })).toBe(true);
    expect(capture).toHaveBeenCalledWith("checkout_started", "user-1", { plan: "annual" });
  });

  it("skips admin accounts", async () => {
    role.value = "admin";
    expect(await captureUserEvent("purchase_completed", "admin-1")).toBe(false);
    expect(capture).not.toHaveBeenCalled();
  });
});
