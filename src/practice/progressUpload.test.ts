import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";
import type { LocalSyncEntry } from "./localSync";

const cloud = vi.hoisted(() => ({
  uploads: [] as { learnerId: string; ids: string[] }[],
  gate: Promise.resolve() as Promise<void>,
  accepts: true,
}));

vi.mock("@/server/practiceActions", () => ({
  syncLocalProgress: async (entries: LocalSyncEntry[], learnerId: string) => {
    cloud.uploads.push({ learnerId, ids: entries.map((entry) => entry.questionId) });
    await cloud.gate;
    return cloud.accepts ? { ok: true, synced: entries.length } : { ok: false, synced: 0 };
  },
}));

const userA = "user-a";
const userB = "user-b";
const [first, second] = ["N2-VOC-0001", "N2-GRA-0001"];

let browser: FakeBrowser;

beforeEach(() => {
  browser = fakeBrowser();
  cloud.uploads = [];
  cloud.gate = Promise.resolve();
  cloud.accepts = true;
});

afterEach(() => vi.unstubAllGlobals());

async function openPage(userId: string | null) {
  browser.signIn(userId);
  vi.resetModules();
  const [records, learner, upload] = await Promise.all([import("./localRecords"), import("./useLearner"), import("./progressUpload")]);
  records.refreshLocalOwner();
  const solve = (id: string) => learner.updateProgress((current) => ({ ...current, solved: { ...current.solved, [id]: true } }));
  return { ...records, ...upload, solve };
}

describe("uploading answers saved in the browser", () => {
  it("sends guest answers to the first account that signs in and to no other", async () => {
    (await openPage(null)).solve(first);
    expect(await (await openPage(userA)).uploadLocalProgress(userA)).toBe(1);
    expect(await (await openPage(userA)).uploadLocalProgress(userA)).toBe(0);
    expect(await (await openPage(userB)).uploadLocalProgress(userB)).toBe(0);
    expect(cloud.uploads).toEqual([{ learnerId: userA, ids: [first] }]);
  });

  it("keeps answers that could not be uploaded for when their account returns", async () => {
    cloud.accepts = false;
    const page = await openPage(userA);
    page.solve(first);
    expect(await page.uploadLocalProgress(userA)).toBe(0);
    cloud.accepts = true;
    await (await openPage(userB)).uploadLocalProgress(userB);
    expect(await (await openPage(userA)).uploadLocalProgress(userA)).toBe(1);
    expect(cloud.uploads.map((upload) => upload.learnerId)).toEqual([userA, userA]);
  });

  it("finishes an upload under the account that started it when the account changes meanwhile", async () => {
    let release = () => {};
    cloud.gate = new Promise((resolve) => {
      release = resolve;
    });
    const page = await openPage(userA);
    page.solve(first);
    const pending = page.uploadLocalProgress(userA);
    browser.signIn(userB);
    page.refreshLocalOwner();
    page.solve(second);
    const other = page.uploadLocalProgress(userB);
    release();
    await Promise.all([pending, other]);
    expect(cloud.uploads).toEqual([
      { learnerId: userA, ids: [first] },
      { learnerId: userB, ids: [second] },
    ]);
    expect(browser.store.get(`gokaku:synced:v2:${userA}`)).toContain(first);
    expect(browser.store.get(`gokaku:synced:v2:${userB}`)).toBe(`${second}:1`);
  });

  it("never sends the answers of one account as those of another", async () => {
    const page = await openPage(userA);
    page.solve(first);
    expect(await page.uploadLocalProgress(userB)).toBe(0);
    expect(cloud.uploads).toEqual([]);
  });
});
