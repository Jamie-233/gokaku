import { describe, expect, it } from "vitest";
import { draftAnsweredIds, draftSessionId, parseMockDraft } from "./mockDraft";

const ids = ["N5-VOC-0001", "N5-VOC-0002", "N5-LIS-0001"];

describe("parseMockDraft", () => {
  it("restores a saved exam draft", () => {
    const saved = {
      sessionId: "00000000-0000-4000-8000-000000000001",
      paperKey: "session:00000000-0000-4000-8000-000000000001",
      mode: "exam",
      startedAt: 1000,
      answers: { "N5-VOC-0001": 2 },
      flagged: { "N5-VOC-0002": true },
      index: 1,
      exam: { partIndex: 1, partStartedAt: 5000 },
      audio: { "N5-LIS-G001": 12.5, "N5-LIS-G002": "done" },
    };
    expect(parseMockDraft(saved, ids, 2)).toEqual(saved);
  });

  it("drops answers for unknown questions or out-of-range choices", () => {
    const draft = parseMockDraft(
      { mode: "study", startedAt: 1000, answers: { "N5-VOC-0001": 5, "N5-VOC-0002": 3, "N9-XXX-0000": 1 } },
      ids,
      2,
    );
    expect(draft?.answers).toEqual({ "N5-VOC-0002": 3 });
    expect(draft?.exam).toBeNull();
  });

  it("clamps positions that point outside the mock", () => {
    const draft = parseMockDraft({ mode: "exam", startedAt: 1000, index: 99, exam: { partIndex: 7 } }, ids, 2);
    expect(draft?.index).toBe(2);
    expect(draft?.exam).toEqual({ partIndex: 1, partStartedAt: 1000 });
  });

  it("treats drafts saved before paper keys as keyless", () => {
    expect(parseMockDraft({ mode: "study", startedAt: 1000, answers: { "N5-VOC-0001": 2 } }, ids, 2)?.paperKey).toBeNull();
  });

  it("reads the session and answered ids from a raw draft before the paper is known", () => {
    const raw = { sessionId: "00000000-0000-4000-8000-000000000001", answers: { "N2-GRA-0037": 2, "N2-GRA-0038": 1 } };
    expect(draftSessionId(raw)).toBe(raw.sessionId);
    expect(draftAnsweredIds(raw)).toEqual(["N2-GRA-0037", "N2-GRA-0038"]);
    expect(draftSessionId("broken")).toBeNull();
    expect(draftAnsweredIds(null)).toEqual([]);
  });

  it("rejects drafts without a mode or start time", () => {
    expect(parseMockDraft({ startedAt: 1000 }, ids, 2)).toBeNull();
    expect(parseMockDraft({ mode: "exam" }, ids, 2)).toBeNull();
    expect(parseMockDraft("broken", ids, 2)).toBeNull();
  });
});
