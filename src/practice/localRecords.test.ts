import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";

const userA = "user-a";
const userB = "user-b";
const PROGRESS = "gokaku:progress:v1";
const [first, second] = ["N2-VOC-0001", "N2-GRA-0001"];

let browser: FakeBrowser;

beforeEach(() => {
  browser = fakeBrowser();
});

afterEach(() => vi.unstubAllGlobals());

async function openPage(userId: string | null) {
  browser.signIn(userId);
  vi.resetModules();
  const [records, learner] = await Promise.all([import("./localRecords"), import("./useLearner")]);
  records.refreshLocalOwner();
  return { ...records, ...learner };
}

type Page = Awaited<ReturnType<typeof openPage>>;

const solve = (page: Page, id: string, owner = page.localOwner()) =>
  page.updateProgress((current) => ({ ...current, xp: current.xp + 10, solved: { ...current.solved, [id]: true } }), owner);

const solved = (page: Page) => Object.keys(page.readProgress().solved);

const progressWith = (id: string) => JSON.stringify({ version: 1, xp: 10, solved: { [id]: true } });

describe("whose records a learner sees", () => {
  it("gives guest progress to the first account that signs in and to nobody else", async () => {
    solve(await openPage(null), first);
    expect(solved(await openPage(userA))).toEqual([first]);
    expect(solved(await openPage(null))).toEqual([]);
    expect(solved(await openPage(userB))).toEqual([]);
  });

  it("starts clean after signing out and brings everything back on return", async () => {
    solve(await openPage(userA), first);
    const guest = await openPage(null);
    expect(solved(guest)).toEqual([]);
    solve(guest, second);
    const returned = await openPage(userA);
    expect(solved(returned).sort()).toEqual([first, second].sort());
    expect(returned.readProgress().xp).toBe(20);
  });

  it("follows the account when it changes without a page load", async () => {
    const page = await openPage(userA);
    solve(page, first);
    browser.signIn(userB);
    expect(page.ownerChangedElsewhere()).toBe(true);
    page.refreshLocalOwner();
    expect(page.ownerChangedElsewhere()).toBe(false);
    expect(solved(page)).toEqual([]);
  });

  it("keeps an answer that was still being graded with the account that gave it", async () => {
    const page = await openPage(userA);
    browser.signIn(userB);
    page.refreshLocalOwner();
    solve(page, first, userA);
    expect(solved(page)).toEqual([]);
    expect(solved(await openPage(userA))).toEqual([first]);
  });

  it("claims a guest answer that arrives after signing in", async () => {
    const page = await openPage(userA);
    solve(page, first, null);
    page.settleLocalRecords();
    expect(solved(page)).toEqual([first]);
  });

  it("claims guest marks, goals, tasks and bookmarks of every exam at once", async () => {
    const task = { exam: "jlpt", level: "n3", dateIso: "2026-12-25", questionIds: [first], outcomes: { [first]: true } };
    browser.store.set("gokaku:mastered:v1:guest:jlpt", JSON.stringify([first]));
    browser.store.set("gokaku:mastered:v1:guest:toeic", JSON.stringify(["TOEIC-REA-0001"]));
    browser.store.set(`gokaku:mastered:v1:user:${userA}:jlpt`, JSON.stringify([second]));
    browser.store.set("gokaku:goal:v1:guest:toeic", JSON.stringify({ target: "700" }));
    browser.store.set("gokaku:study:daily:v1:guest:n3:2026-12-25", JSON.stringify(task));
    browser.store.set("gokaku:practice-resume:v1:guest:jlpt", "/jlpt/n5/practice/voc");
    browser.store.set("gokaku:practice-resume:v1:guest:jlpt:/jlpt/n5/practice/voc", JSON.stringify({ index: 3 }));
    await openPage(userA);
    const kept = new Map(browser.store);
    expect([...kept.keys()].filter((key) => key.includes(":guest"))).toEqual([]);
    expect(JSON.parse(kept.get(`gokaku:mastered:v1:user:${userA}:jlpt`)!)).toEqual([second, first]);
    expect(JSON.parse(kept.get(`gokaku:mastered:v1:user:${userA}:toeic`)!)).toEqual(["TOEIC-REA-0001"]);
    expect(JSON.parse(kept.get(`gokaku:goal:v1:user:${userA}:toeic`)!)).toEqual({ target: "700" });
    expect(JSON.parse(kept.get(`gokaku:study:daily:v1:user:${userA}:n3:2026-12-25`)!)).toEqual(task);
    expect(kept.get(`gokaku:practice-resume:v1:user:${userA}:jlpt`)).toBe("/jlpt/n5/practice/voc");
    await openPage(userB);
    expect([...browser.store.keys()].filter((key) => key.includes(userB))).toEqual([]);
  });

  it("tells a guest that an unfinished mock belongs to an account without showing it", async () => {
    const draft = "gokaku:mock-draft:v1:n5-01";
    const page = await openPage(userA);
    page.writeRecord(draft, JSON.stringify({ sessionId: "s" }));
    const guest = await openPage(null);
    expect(guest.readRecord(draft)).toBeNull();
    expect(guest.accountHoldsRecord(draft)).toBe(true);
    expect(guest.accountHoldsRecord("gokaku:mock-draft:v1:n5-02")).toBe(false);
  });

  it("leaves display preferences shared by everyone on the browser", async () => {
    const preferences = new Map([
      ["gokaku:theme:v1", "arcade"],
      ["gokaku:furigana:v1", "hidden"],
      ["gokaku:split:v1", "60"],
    ]);
    for (const [key, value] of preferences) browser.store.set(key, value);
    await openPage(userA);
    await openPage(userB);
    for (const [key, value] of preferences) expect(browser.store.get(key)).toBe(value);
  });
});

describe("records saved before they carried an owner", () => {
  it.each([
    PROGRESS,
    "gokaku:study:vocab",
    "gokaku:study:grammar",
    "gokaku:study:srs:vocab",
    "gokaku:study:srs:grammar",
    "gokaku:study:plan:n2",
    "gokaku:study:diagnostic:n2",
    "gokaku:study:diagnostic:draft:n2",
    "gokaku:study:diagnostic:recent:n2",
    "gokaku:study:diagnostic:pretest:n2",
    "gokaku:mock-draft:v1:n5-01",
  ])("adopts %s", async (key) => {
    browser.store.set(key, '{"kept":1}');
    const page = await openPage(null);
    expect(browser.store.has(key)).toBe(false);
    expect(page.readRecord(key)).toBe('{"kept":1}');
  });

  it("belong to the guest, then to the first account, when no account was used here", async () => {
    browser.store.set(PROGRESS, progressWith(first));
    expect(solved(await openPage(null))).toEqual([first]);
    expect(solved(await openPage(userA))).toEqual([first]);
    expect(solved(await openPage(userB))).toEqual([]);
  });

  it.each([
    `gokaku:synced:v2:${userA}`,
    `gokaku:goal:v1:user:${userA}:jlpt`,
    `gokaku:mastered:v1:user:${userA}:jlpt`,
    `gokaku:practice-resume:v1:user:${userA}:jlpt`,
    `gokaku:study:daily:v1:user:${userA}:n2:2026-12-25`,
  ])("belong to the only account that left %s, whoever is signed in now", async (trace) => {
    browser.store.set(PROGRESS, progressWith(first));
    browser.store.set(trace, "x");
    expect(solved(await openPage(userB))).toEqual([]);
    expect(solved(await openPage(null))).toEqual([]);
    expect(solved(await openPage(userA))).toEqual([first]);
  });

  it("stay stored but unused when several accounts were used here", async () => {
    browser.store.set(PROGRESS, progressWith(first));
    browser.store.set(`gokaku:synced:v2:${userA}`, "x");
    browser.store.set(`gokaku:synced:v2:${userB}`, "x");
    for (const user of [userA, userB, null]) expect(solved(await openPage(user))).toEqual([]);
    expect(browser.store.get(PROGRESS)).toBe(progressWith(first));
  });

  it("are added to what the account already has when an old tab writes them again", async () => {
    solve(await openPage(userA), first);
    browser.store.set(PROGRESS, progressWith(second));
    const page = await openPage(userA);
    expect(solved(page).sort()).toEqual([first, second].sort());
    expect(page.readProgress().xp).toBe(20);
  });

  it("do not damage what the account has when they are corrupt", async () => {
    solve(await openPage(userA), first);
    browser.store.set(PROGRESS, "{broken");
    expect(solved(await openPage(userA))).toEqual([first]);
  });
});

describe("storage that is full, blocked or unreadable", () => {
  it("moves records even when there is no room for a second copy", async () => {
    const saved = JSON.stringify({ version: 1, xp: 10, solved: { [first]: true }, padding: "x".repeat(5_000) });
    browser.store.set(PROGRESS, saved);
    browser.capacity = PROGRESS.length + saved.length + 200;
    expect(solved(await openPage(userA))).toEqual([first]);
    expect(browser.store.has(PROGRESS)).toBe(false);
  });

  it("keeps the guest copy when the account copy cannot be written", async () => {
    browser.store.set("gokaku:mastered:v1:guest:jlpt", JSON.stringify([first]));
    browser.refuses = (key) => key.includes(":user:");
    await openPage(userA);
    expect(browser.store.get("gokaku:mastered:v1:guest:jlpt")).toBe(JSON.stringify([first]));
  });

  it("keeps practice working in memory and still separates accounts", async () => {
    browser.blocked = true;
    const page = await openPage(userA);
    expect(solve(page, first)).toBe(false);
    expect(solved(page)).toEqual([first]);
    browser.signIn(userB);
    page.refreshLocalOwner();
    expect(solved(page)).toEqual([]);
  });

  it("saves nothing under a session it cannot identify", async () => {
    browser.signIn(null);
    const page = await openPage(null);
    solve(page, first);
    browser.document.cookie = "sb-testproject-auth-token=base64-broken";
    page.refreshLocalOwner();
    const before = new Map(browser.store);
    expect(solved(page)).toEqual([]);
    expect(solve(page, second)).toBe(false);
    expect(solved(page)).toEqual([second]);
    expect([...browser.store]).toEqual([...before]);
  });
});
