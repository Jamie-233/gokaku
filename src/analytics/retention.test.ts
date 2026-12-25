import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { learnerDay } from "./retention";

const at = (iso: string) => Date.parse(iso);
const on = () => true;
const PROGRESS_KEY = "gokaku:records:v1:guest:progress:v1";

describe("learnerDay", () => {
  it("counts Japanese calendar days since the first answered day", () => {
    const days = { "2026-12-26": 4, "2026-12-24": 1 };
    expect(learnerDay(days, at("2026-12-24T14:59:59Z"))).toBe(0);
    expect(learnerDay(days, at("2026-12-24T15:00:00Z"))).toBe(1);
    expect(learnerDay(days, at("2026-12-31T03:00:00Z"))).toBe(7);
  });

  it("ignores empty, future and malformed days", () => {
    expect(learnerDay({}, at("2026-12-24T03:00:00Z"))).toBeNull();
    expect(learnerDay({ "2027-01-01": 3, oops: 1, "2026-02-45": 2, "2026-12-20": 0 }, at("2026-12-24T03:00:00Z"))).toBeNull();
  });
});

describe("learner events", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubGlobal("window", {
      localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const practisedOn = (day: string) => store.set(PROGRESS_KEY, JSON.stringify({ version: 1, days: { [day]: 2 } }));

  it("stays silent for new visitors and on the first practice day", async () => {
    const { observeReturn } = await import("./retention");
    const emit = vi.fn();
    observeReturn(at("2026-12-24T03:00:00Z"), emit, on);
    practisedOn("2026-12-24");
    observeReturn(at("2026-12-24T14:59:59Z"), emit, on);
    expect(emit).not.toHaveBeenCalled();
  });

  it("reports the first answered day once, wherever the answer was given", async () => {
    const { observeStart } = await import("./retention");
    const emit = vi.fn();
    observeStart(at("2026-12-24T03:00:00Z"), emit, on);
    expect(emit).not.toHaveBeenCalled();
    practisedOn("2026-12-24");
    store.set("gokaku:exam:v1", "jlpt");
    observeStart(at("2026-12-24T03:00:00Z"), emit, on);
    observeStart(at("2026-12-24T14:59:59Z"), emit, on);
    observeStart(at("2026-12-24T15:00:00Z"), emit, on);
    expect(emit.mock.calls).toEqual([["learner_started", { learner_day: 0, exam: "jlpt" }]]);
  });

  it("starts again only after the learner's saved progress is gone", async () => {
    const { observeStart } = await import("./retention");
    const emit = vi.fn();
    practisedOn("2026-12-24");
    observeStart(at("2026-12-24T03:00:00Z"), emit, on);
    practisedOn("2026-12-28");
    observeStart(at("2026-12-28T03:00:00Z"), emit, on);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it("reports a return once per Japanese day", async () => {
    const { observeReturn } = await import("./retention");
    const emit = vi.fn();
    practisedOn("2026-12-24");
    store.set("gokaku:exam:v1", "toeic");
    observeReturn(at("2026-12-24T15:00:00Z"), emit, on);
    observeReturn(at("2026-12-25T10:00:00Z"), emit, on);
    observeReturn(at("2026-12-31T03:00:00Z"), emit, on);
    expect(emit.mock.calls).toEqual([
      ["learner_returned", { learner_day: 1, exam: "toeic" }],
      ["learner_returned", { learner_day: 7, exam: "toeic" }],
    ]);
  });

  it("leaves no mark in browsers excluded from analytics", async () => {
    const { observeReturn, observeStart, RETURNED_KEY, STARTED_KEY } = await import("./retention");
    const emit = vi.fn();
    practisedOn("2026-12-24");
    observeStart(at("2026-12-24T03:00:00Z"), emit, () => false);
    observeReturn(at("2026-12-26T03:00:00Z"), emit, () => false);
    expect(emit).not.toHaveBeenCalled();
    expect(store.has(STARTED_KEY)).toBe(false);
    expect(store.has(RETURNED_KEY)).toBe(false);
  });

  it("does nothing when storage is blocked", async () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
    const { observeReturn, observeStart } = await import("./retention");
    const emit = vi.fn();
    expect(() => observeStart(at("2026-12-24T03:00:00Z"), emit, on)).not.toThrow();
    expect(() => observeReturn(at("2026-12-24T03:00:00Z"), emit, on)).not.toThrow();
    expect(emit).not.toHaveBeenCalled();
  });
});
