import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";
import type { SrsCardState, SrsMap } from "./srs";
import type { StudyStatusEntry } from "./useStudyProgress";

const cloud = vi.hoisted(() => ({
  cards: new Map<string, unknown>(),
  sentCards: [] as { learnerId: string; ids: string[] }[],
  sentStatuses: [] as { learnerId: string; count: number }[],
  duringUpload: () => {},
}));

vi.mock("react", () => ({
  useCallback: (fn: () => unknown) => fn,
  useEffect: (run: () => void) => run(),
  useState: (initial: unknown) => [initial, () => {}],
  useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}));

vi.mock("@/server/studyActions", () => ({
  loadStudySrsCards: async (_kind: string, learnerId: string) => ({ ok: true, cards: cloud.cards.get(learnerId) ?? {} }),
  saveStudySrsCard: async () => ({ ok: true }),
  setStudyItemStatus: async () => ({ ok: true }),
  syncLocalStudySrs: async (entries: { itemId: string }[], learnerId: string) => {
    cloud.sentCards.push({ learnerId, ids: entries.map((entry) => entry.itemId) });
    return { ok: true, count: entries.length };
  },
  syncLocalStudyProgress: async (entries: unknown[], learnerId: string) => {
    cloud.sentStatuses.push({ learnerId, count: entries.length });
    cloud.duringUpload();
    return { ok: true, count: entries.length };
  },
}));

const userA = "user-a";
const userB = "user-b";
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const card = (lastReviewedAt: number): SrsCardState => ({ dueAt: lastReviewedAt + 1, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, lastReviewedAt });

let browser: FakeBrowser;

beforeEach(() => {
  browser = fakeBrowser();
  cloud.cards = new Map();
  cloud.sentCards = [];
  cloud.sentStatuses = [];
  cloud.duringUpload = () => {};
  vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());

async function openPage() {
  const [records, srs, progress] = await Promise.all([
    import("@/practice/localRecords"),
    import("./useStudySrs"),
    import("./useStudyProgress"),
  ]);
  const switchTo = (userId: string | null) => {
    browser.signIn(userId);
    records.refreshLocalOwner();
  };
  return { ...records, ...srs, ...progress, switchTo };
}

describe("word review cards", () => {
  it("go from a guest to the first account and never from one account to another", async () => {
    const page = await openPage();
    const guestCards: SrsMap = { "N2-WORD-0001": card(1_000) };
    page.writeRecord("gokaku:study:srs:vocab", JSON.stringify(guestCards));
    cloud.cards.set(userA, { "N2-WORD-0002": card(2_000) });
    cloud.cards.set(userB, { "N2-WORD-0003": card(3_000) });

    page.switchTo(userA);
    page.useStudySrs("vocab", true);
    await settle();
    expect(cloud.sentCards).toEqual([{ learnerId: userA, ids: ["N2-WORD-0001"] }]);
    expect(Object.keys(page.useStudySrs("vocab", true)[0]).sort()).toEqual(["N2-WORD-0001", "N2-WORD-0002"]);

    page.switchTo(userB);
    page.useStudySrs("vocab", true);
    await settle();
    expect(cloud.sentCards).toHaveLength(1);
    expect(Object.keys(page.useStudySrs("vocab", true)[0])).toEqual(["N2-WORD-0003"]);
  });
});

describe("study settings and diagnostics", () => {
  it("are kept per account", async () => {
    const page = await openPage();
    page.switchTo(userA);
    page.useStudyPlanSettings("n2")[1]({ dailyMinutes: 45 });
    page.recordRecentDiagnosticIds("n2", ["N2-VOC-0001"]);
    page.useDiagnosticPretest("n2")[1]({ experience: "retake" });

    page.switchTo(userB);
    expect(page.useHasStudyPlan("n2")).toBe(false);
    expect(page.useStudyPlanSettings("n2")[0].dailyMinutes).toBe(20);
    expect(page.readRecentDiagnosticIds("n2")).toEqual([]);
    expect(page.useDiagnosticPretest("n2")[0]).toEqual({ experience: null });

    page.switchTo(userA);
    expect(page.useStudyPlanSettings("n2")[0].dailyMinutes).toBe(45);
    expect(page.readRecentDiagnosticIds("n2")).toEqual(["N2-VOC-0001"]);
  });
});

describe("word and grammar marks waiting to be uploaded", () => {
  const entry = (index: number): StudyStatusEntry => ({
    itemType: "vocab",
    itemId: `N2-WORD-${String(index).padStart(4, "0")}`,
    status: "learning",
  });

  it("are all sent in batches and only the sent ones are removed", async () => {
    const page = await openPage();
    page.switchTo(userA);
    const entries = Array.from({ length: 501 }, (_, index) => entry(index + 1));
    const marks = Object.fromEntries([...entries, entry(900)].map(({ itemId, status }) => [itemId, status]));
    page.writeRecord("gokaku:study:vocab", JSON.stringify(marks));
    cloud.duringUpload = () => {
      cloud.duringUpload = () => {};
      page.writeRecord("gokaku:study:vocab", JSON.stringify({ ...marks, [entry(1).itemId]: "mastered" }), userA);
      page.switchTo(userB);
    };

    expect(await page.uploadStudyStatuses(entries, userA)).toBe(true);
    expect(cloud.sentStatuses).toEqual([
      { learnerId: userA, count: 500 },
      { learnerId: userA, count: 1 },
    ]);
    expect(page.useLocalStudyProgress("vocab")).toEqual({});
    page.switchTo(userA);
    expect(page.useLocalStudyProgress("vocab")).toEqual({ "N2-WORD-0001": "mastered", "N2-WORD-0900": "learning" });
  });
});
