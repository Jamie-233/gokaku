import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";

const cloud = vi.hoisted(() => ({
  answers: [] as { learnerId: string; ids: string[] }[],
  plans: [] as { learnerId: string; dirty: boolean }[],
  cards: [] as { learnerId: string; ids: string[] }[],
}));

vi.mock("@/server/practiceActions", () => ({
  syncLocalProgress: async (entries: { questionId: string }[], learnerId: string) => {
    cloud.answers.push({ learnerId, ids: entries.map((entry) => entry.questionId) });
    return { ok: true, synced: entries.length };
  },
}));

vi.mock("@/server/planActions", () => ({
  syncStudyPlan: async (plan: unknown, dirty: boolean, _timezone: string, learnerId: string) => {
    cloud.plans.push({ learnerId, dirty });
    return { plan };
  },
  saveStudyPlan: async () => ({ ok: false }),
}));

vi.mock("@/server/studyActions", () => ({
  loadStudySrsCards: async () => ({ ok: true, cards: {} }),
  saveStudySrsCard: async () => ({ ok: true }),
  syncLocalStudySrs: async (entries: { itemId: string }[], learnerId: string) => {
    cloud.cards.push({ learnerId, ids: entries.map((entry) => entry.itemId) });
    return { ok: true };
  },
}));

const userA = "user-a";
const userB = "user-b";
const card = { dueAt: 2, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, lastReviewedAt: 1 };

let browser: FakeBrowser;

beforeEach(() => {
  browser = fakeBrowser();
  cloud.answers = [];
  cloud.plans = [];
  cloud.cards = [];
  vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());

async function openSite() {
  const [records, learner, plans, claimed] = await Promise.all([
    import("./localRecords"),
    import("./useLearner"),
    import("./usePlanSync"),
    import("./claimedUpload"),
  ]);
  records.refreshLocalOwner();
  const signIn = async (userId: string | null) => {
    browser.signIn(userId);
    records.refreshLocalOwner();
    await claimed.uploadClaimedRecords();
  };
  const solve = (id: string) => learner.updateProgress((current) => ({ ...current, solved: { ...current.solved, [id]: true } }));
  return { ...records, ...plans, solve, signIn };
}

describe("saving a visitor's records when they sign in", () => {
  it("sends answers, the plan and word cards to the account at once", async () => {
    const site = await openSite();
    site.solve("N2-VOC-0001");
    site.savePlan({ exam: "jlpt", level: "n2", examDate: "2099-07-04", createdAt: 1 });
    site.writeRecord("gokaku:study:srs:vocab", JSON.stringify({ "N2-WORD-0001": card }));

    await site.signIn(userA);

    expect(cloud.answers).toEqual([{ learnerId: userA, ids: ["N2-VOC-0001"] }]);
    expect(cloud.plans).toEqual([{ learnerId: userA, dirty: true }]);
    expect(cloud.cards).toEqual([{ learnerId: userA, ids: ["N2-WORD-0001"] }]);
  });

  it("sends nothing for a visitor without records or for the next account", async () => {
    const site = await openSite();
    site.solve("N2-VOC-0001");
    await site.signIn(userA);
    await site.signIn(null);
    await site.signIn(userB);
    expect(cloud.answers.map(({ learnerId }) => learnerId)).toEqual([userA]);
  });

  it("sends what was done after signing out when the same account returns", async () => {
    const site = await openSite();
    site.solve("N2-VOC-0001");
    await site.signIn(userA);
    await site.signIn(null);
    site.savePlan({ exam: "jlpt", level: "n1", examDate: "2099-12-05", createdAt: 2 });
    await site.signIn(userA);
    expect(cloud.plans).toHaveLength(2);
  });
});
