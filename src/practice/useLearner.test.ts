import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "../../tests/fixtures/browser";

vi.mock("react", () => ({
  useCallback: (fn: () => unknown) => fn,
  useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}));

describe("learner preferences and progress", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("keeps answers and furigana usable in memory when storage is blocked", async () => {
    const { readProgress, updateProgress, useFurigana } = await import("./useLearner");
    vi.stubGlobal("window", Object.defineProperty(new EventTarget(), "localStorage", {
      get() { throw new Error("blocked"); },
    }));
    expect(readProgress().xp).toBe(0);
    const [visible, setVisible] = useFurigana();
    expect(visible).toBe(true);
    setVisible(false);
    expect(useFurigana()[0]).toBe(false);
    expect(updateProgress(current => ({ ...current, xp: current.xp + 10 }))).toBe(false);
    expect(readProgress().xp).toBe(10);
    expect(readProgress()).toBe(readProgress());
  });

  it("does not overwrite unreadable data and picks it up when access returns", async () => {
    const { readProgress, updateProgress } = await import("./useLearner");
    const getItem = vi.fn(() => JSON.stringify({ version: 1, xp: 80 }));
    getItem.mockImplementationOnce(() => { throw new Error("blocked"); });
    const setItem = vi.fn();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: { getItem, setItem } }));
    expect(updateProgress(current => ({ ...current, xp: 10 }))).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
    expect(readProgress().xp).toBe(80);
  });

  it("keeps existing progress on quota errors, retries on the next update and reflects changes in other tabs", async () => {
    const { readProgress, updateProgress, useFurigana } = await import("./useLearner");
    const data = new Map([
      ["gokaku:records:v1:guest:progress:v1", JSON.stringify({ version: 1, xp: 50 })],
      ["gokaku:furigana:v1", "hidden"],
    ]);
    let full = true;
    const localStorage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem(key: string, value: string) {
        if (full) throw new Error("quota");
        data.set(key, value);
      },
    };
    vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage }));
    const [visible, setVisible] = useFurigana();
    expect(visible).toBe(false);
    setVisible(true);
    expect(useFurigana()[0]).toBe(true);
    expect(updateProgress(current => ({ ...current, xp: current.xp + 10 }))).toBe(false);
    expect(readProgress().xp).toBe(60);
    expect(data.get("gokaku:records:v1:guest:progress:v1")).toBe(JSON.stringify({ version: 1, xp: 50 }));
    full = false;
    expect(updateProgress(current => ({ ...current, xp: current.xp + 10 }))).toBe(true);
    expect(JSON.parse(data.get("gokaku:records:v1:guest:progress:v1")!).xp).toBe(70);
    data.set("gokaku:records:v1:guest:progress:v1", JSON.stringify({ version: 1, xp: 90 }));
    expect(readProgress().xp).toBe(90);
  });

  it("records an answer for the account that was signed in when the question was shown", async () => {
    const browser = fakeBrowser();
    browser.signIn("user-a");
    const [{ readProgress, useProgress }, { refreshLocalOwner }] = await Promise.all([import("./useLearner"), import("./localRecords")]);
    const [, record] = useProgress();
    browser.signIn("user-b");
    refreshLocalOwner();
    record({
      questionId: "N2-VOC-0001",
      level: "n2",
      section: "VOC",
      correct: true,
      snapshot: { stem: "s", choices: ["a", "b"], answer: 1, explanation: "e", passage: null },
    });
    expect(readProgress().solved).toEqual({});
    expect(readProgress("user-a").solved).toEqual({ "N2-VOC-0001": true });
  });
});
