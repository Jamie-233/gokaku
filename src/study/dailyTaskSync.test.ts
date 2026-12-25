import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshLocalOwner } from "@/practice/localRecords";
import { fakeBrowser } from "../../tests/fixtures/browser";
import { mergeDailyTaskRecord, type DailyTaskRecord } from "./dailyTask";
import { pullDailyTask, recordDailyTask } from "./dailyTaskSync";
import { readDailyTaskLocal, writeDailyTaskLocal } from "./useStudySrs";

const cloud = vi.hoisted(() => ({
  rows: new Map<string, unknown>(),
  loadGate: Promise.resolve() as Promise<void>,
  saves: [] as { userId: string; task: unknown }[],
}));

vi.mock("@/server/studyActions", () => ({}));
vi.mock("@/server/dailyTaskActions", () => ({
  loadDailyTask: async (_level: string, _dateIso: string, userId: string) => {
    const task = cloud.rows.get(userId) ?? null;
    await cloud.loadGate;
    return { ok: true, task };
  },
  saveDailyTask: async (task: DailyTaskRecord, userId: string) => {
    cloud.saves.push({ userId, task });
    const merged = mergeDailyTaskRecord(task, (cloud.rows.get(userId) as DailyTaskRecord | undefined) ?? null);
    cloud.rows.set(userId, merged);
    return { ok: true, task: merged };
  },
}));

const dateIso = "2026-12-25";
const userA = "user-a";
const userB = "user-b";
const [first, second] = ["N2-VOC-0001", "N2-GRA-0001"];

const task: DailyTaskRecord = {
  exam: "jlpt",
  level: "n2",
  dateIso,
  dailyMinutes: 20,
  questionIds: [first, second],
  buckets: { [first]: "weak", [second]: "due" },
  outcomes: {},
  currentIndex: 0,
  elapsedSeconds: 0,
  startedAt: 1_000,
  completedAt: null,
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  cloud.rows = new Map();
  cloud.loadGate = Promise.resolve();
  cloud.saves = [];
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    dispatchEvent: () => true,
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("daily task completion", () => {
  it("completes when the last answer is recorded and reports it once", () => {
    const onCompleted = vi.fn();
    const context = { userId: null, onCompleted };
    const halfway = recordDailyTask({ ...task, outcomes: { [first]: true } }, context);
    expect(halfway.completedAt).toBeNull();
    expect(onCompleted).not.toHaveBeenCalled();

    const answered = { ...halfway, outcomes: { ...halfway.outcomes, [second]: false } };
    const completed = recordDailyTask(answered, context);
    expect(completed.completedAt).not.toBeNull();
    expect(readDailyTaskLocal("n2", dateIso, null)?.completedAt).toBe(completed.completedAt);

    recordDailyTask(completed, context);
    recordDailyTask(answered, context);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("ignores questions that are no longer offered", () => {
    const onCompleted = vi.fn();
    const saved = recordDailyTask({ ...task, outcomes: { [first]: true } }, { userId: null, onCompleted }, (id) => id === first);
    expect(saved.completedAt).not.toBeNull();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("does not report a task another device already completed", async () => {
    cloud.rows.set(userA, { ...task, outcomes: { [first]: true, [second]: true }, completedAt: 9_000 });
    const onCompleted = vi.fn();
    await pullDailyTask("n2", dateIso, { userId: userA, onCompleted });
    recordDailyTask({ ...task, outcomes: { [first]: true } }, { userId: userA, onCompleted });
    await settle();
    expect(onCompleted).not.toHaveBeenCalled();
    expect(readDailyTaskLocal("n2", dateIso, userA)?.completedAt).toBe(9_000);
  });

  it("completes and uploads once when two devices together answered everything", async () => {
    cloud.rows.set(userA, { ...task, outcomes: { [second]: false } });
    const onCompleted = vi.fn();
    recordDailyTask({ ...task, outcomes: { [first]: true } }, { userId: userA, onCompleted });
    await settle();
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(cloud.rows.get(userA)).toMatchObject({
      outcomes: { [first]: true, [second]: false },
      completedAt: expect.any(Number),
    });
    expect(cloud.saves).toHaveLength(2);
  });
});

describe("daily task across devices", () => {
  it("adopts the cloud question set when the learner starts before it has loaded", async () => {
    const cloudTask = { ...task, outcomes: { [first]: true } };
    cloud.rows.set(userA, cloudTask);
    let release = () => {};
    cloud.loadGate = new Promise((resolve) => {
      release = resolve;
    });
    const context = { userId: userA, onCompleted: vi.fn() };
    const loading = pullDailyTask("n2", dateIso, context);
    recordDailyTask({ ...task, questionIds: ["N2-REA-0001"], buckets: { "N2-REA-0001": "weak" }, startedAt: 5_000 }, context);
    release();
    await loading;
    await settle();
    const local = readDailyTaskLocal("n2", dateIso, userA);
    expect(local?.questionIds).toEqual(task.questionIds);
    expect(local?.outcomes).toEqual({ [first]: true });
    expect(cloud.rows.get(userA)).toMatchObject({ questionIds: task.questionIds, outcomes: { [first]: true } });
  });
});

describe("daily task ownership", () => {
  it("gives a guest task to the first account only", async () => {
    const browser = fakeBrowser(store);
    writeDailyTaskLocal({ ...task, outcomes: { [first]: true } }, null);
    writeDailyTaskLocal({ ...task, level: "n3", outcomes: { [first]: true } }, null);
    browser.signIn(userA);
    refreshLocalOwner();
    await pullDailyTask("n2", dateIso, { userId: userA, onCompleted: vi.fn() });
    expect(cloud.rows.get(userA)).toMatchObject({ outcomes: { [first]: true } });
    expect(readDailyTaskLocal("n2", dateIso, null)).toBeNull();

    browser.signIn(userB);
    refreshLocalOwner();
    await pullDailyTask("n2", dateIso, { userId: userB, onCompleted: vi.fn() });
    await pullDailyTask("n3", dateIso, { userId: userB, onCompleted: vi.fn() });
    expect(readDailyTaskLocal("n2", dateIso, userB)).toBeNull();
    expect(readDailyTaskLocal("n3", dateIso, userB)).toBeNull();
    expect(readDailyTaskLocal("n3", dateIso, userA)).toMatchObject({ outcomes: { [first]: true } });
    expect(cloud.saves.every((save) => save.userId === userA)).toBe(true);
  });

  it("ignores the old key that does not say whose task it is", async () => {
    store.set(`gokaku:study:daily:n2:${dateIso}`, JSON.stringify(task));
    await pullDailyTask("n2", dateIso, { userId: userB, onCompleted: vi.fn() });
    expect(readDailyTaskLocal("n2", dateIso, userB)).toBeNull();
    expect(readDailyTaskLocal("n2", dateIso, null)).toBeNull();
    expect(cloud.saves).toEqual([]);
  });

  it("opens without a saved task when storage is blocked", () => {
    const browser = fakeBrowser(store);
    browser.blocked = true;
    expect(readDailyTaskLocal("n2", dateIso, userA)).toBeNull();
    expect(writeDailyTaskLocal(task, userA)).toBe(false);
  });
});
