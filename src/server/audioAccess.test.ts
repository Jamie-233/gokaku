import { describe, expect, it } from "vitest";
import { examAudioGate, studyAudioGate } from "./audioAccess";

describe("examAudioGate", () => {
  it("serves listening and reading audio freely when any linked active question is free", () => {
    expect(examAudioGate([{ is_free: false }, { is_free: true }])).toBe("free");
  });

  it("serves audio freely when a linked question is in a free mock, as the mock itself is free to study", () => {
    expect(examAudioGate([{ is_free: false }], ["toeic-02", "toeic-01"])).toBe("free");
    expect(examAudioGate([{ is_free: false }], ["toeic-02", "n5-03"])).toBe("paid");
    expect(examAudioGate([], ["toeic-01"])).toBe("missing");
  });

  it("requires access when every linked question is paid, and hides audio with no active question", () => {
    expect(examAudioGate([{ is_free: false }])).toBe("paid");
    expect(examAudioGate([])).toBe("missing");
  });
});

describe("studyAudioGate", () => {
  const examples = [{ ja: "一つ目" }, { ja: "二つ目" }];

  it("follows the entry's is_free flag for word and example audio", () => {
    expect(studyAudioGate({ is_free: true, examples }, null)).toBe("free");
    expect(studyAudioGate({ is_free: false, examples }, null)).toBe("paid");
    expect(studyAudioGate({ is_free: true, examples }, 1)).toBe("free");
    expect(studyAudioGate({ is_free: false, examples }, 0)).toBe("paid");
  });

  it("hides audio for a missing entry or an example that does not exist", () => {
    expect(studyAudioGate(null, null)).toBe("missing");
    expect(studyAudioGate({ is_free: true, examples }, 2)).toBe("missing");
    expect(studyAudioGate({ is_free: true, examples: null }, 0)).toBe("missing");
  });
});
