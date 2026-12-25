import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkFinishedDiagnostic, saveAccountDiagnostic } from "./diagnosticFinish";

const state = vi.hoisted(() => ({ cookie: "" as string | null, createServiceClient: vi.fn(), afterTasks: [] as (() => unknown)[] }));

vi.mock("./admin", () => ({ createServiceClient: state.createServiceClient }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => state.afterTasks.push(task) }));
vi.mock("next/headers", () => ({
  cookies: async () => {
    if (state.cookie === null) throw new Error("no request");
    return { get: () => ({ value: state.cookie }) };
  },
}));

const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
const finish = { finishedOn: "2026-12-26", campaign: "n2_trial_01", locale: "zh" } as const;

beforeEach(() => {
  state.cookie = JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh" });
  state.afterTasks.length = 0;
  state.createServiceClient.mockReset();
  errorLog.mockClear();
});

describe("linking a diagnostic to an account", () => {
  it("waits until the response is sent", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-26T03:00:00Z"), toFake: ["Date"] });
    await linkFinishedDiagnostic("user-1");
    expect(state.afterTasks).toHaveLength(1);
    expect(state.createServiceClient).not.toHaveBeenCalled();
  });

  it("never throws into sign-in or checkout", async () => {
    state.cookie = null;
    await expect(linkFinishedDiagnostic("user-1")).resolves.toBeUndefined();
    state.createServiceClient.mockImplementation(() => {
      throw new Error("misconfigured");
    });
    await expect(saveAccountDiagnostic("user-1", finish)).resolves.toBeUndefined();
    state.createServiceClient.mockReturnValue({ from: () => ({ upsert: async () => ({ error: { code: "42P01" } }) }) });
    await expect(saveAccountDiagnostic("user-1", finish)).resolves.toBeUndefined();
    expect(errorLog.mock.calls.flat().join(" ")).not.toContain("user-1");
    expect(errorLog).toHaveBeenCalledTimes(3);
  });
});
