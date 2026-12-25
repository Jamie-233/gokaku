import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";
import type { StudyPlan } from "./plan";

const cloud = vi.hoisted(() => ({ plans: new Map<string, unknown>(), sent: [] as { learnerId: string; plan: unknown }[] }));

vi.mock("react", () => ({
  useCallback: (fn: () => unknown) => fn,
  useEffect: (run: () => void) => run(),
  useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}));

vi.mock("@/server/planActions", () => ({
  syncStudyPlan: async (plan: unknown, dirty: boolean, _timezone: string, learnerId: string) => {
    cloud.sent.push({ learnerId, plan });
    if (dirty || !cloud.plans.has(learnerId)) cloud.plans.set(learnerId, plan);
    return { plan: cloud.plans.get(learnerId) };
  },
  saveStudyPlan: async () => ({ ok: false }),
}));

const userA = "user-a";
const userB = "user-b";
const plan: StudyPlan = { exam: "jlpt", level: "n2", examDate: "2099-07-04", createdAt: 1 };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let browser: FakeBrowser;

beforeEach(() => {
  browser = fakeBrowser();
  cloud.plans = new Map();
  cloud.sent = [];
  vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());

describe("exam plan sync", () => {
  it("uploads a guest's plan to the first account and offers nothing of it to the next", async () => {
    const [{ savePlan, usePlanSync }, { refreshLocalOwner }, { readProgress }] = await Promise.all([
      import("./usePlanSync"),
      import("./localRecords"),
      import("./useLearner"),
    ]);
    const cloudPlan = { ...plan, level: "n1", createdAt: 0 };
    cloud.plans.set(userB, cloudPlan);
    savePlan(plan);
    usePlanSync();
    expect(cloud.sent).toEqual([]);

    browser.signIn(userA);
    refreshLocalOwner();
    usePlanSync();
    await settle();
    expect(cloud.plans.get(userA)).toEqual(plan);

    browser.signIn(userB);
    refreshLocalOwner();
    usePlanSync();
    await settle();
    expect(cloud.sent).toEqual([
      { learnerId: userA, plan },
      { learnerId: userB, plan: null },
    ]);
    expect(readProgress().plan).toEqual(cloudPlan);
    expect(readProgress(userA).plan).toEqual(plan);
  });

  it("keeps a plan that failed to upload marked for the account that made it", async () => {
    const [{ savePlan }, { readProgress }] = await Promise.all([import("./usePlanSync"), import("./useLearner")]);
    browser.signIn(userA);
    savePlan(plan);
    await settle();
    expect(readProgress(userA)).toMatchObject({ plan, planDirty: true });
    expect(readProgress(null).plan).toBeNull();
  });
});
