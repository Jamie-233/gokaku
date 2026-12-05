import { describe, expect, it } from "vitest";
import { audioObjectKey, exampleAudioId, parseAudioId } from "./keys.ts";

describe("parseAudioId", () => {
  it("recognizes question, listening group and reading passage audio", () => {
    expect(parseAudioId("N3-LIS-0001")).toEqual({ kind: "exam", level: "n3", id: "N3-LIS-0001" });
    expect(parseAudioId("N3-LIS-G001")).toEqual({ kind: "exam", level: "n3", id: "N3-LIS-G001" });
    expect(parseAudioId("N1-REA-G012")).toEqual({ kind: "exam", level: "n1", id: "N1-REA-G012" });
  });

  it("recognizes word audio", () => {
    expect(parseAudioId("N5-WORD-0001")).toEqual({ kind: "word", level: "n5", entryId: "N5-WORD-0001" });
  });

  it("recognizes vocab and grammar example audio with a zero-based example index", () => {
    expect(parseAudioId("N5-WORD-0001-EX1")).toEqual({
      kind: "example",
      level: "n5",
      table: "vocab_entries",
      entryId: "N5-WORD-0001",
      exampleIndex: 0,
    });
    expect(parseAudioId(exampleAudioId("N2-GRAM-0040", 2))).toEqual({
      kind: "example",
      level: "n2",
      table: "grammar_entries",
      entryId: "N2-GRAM-0040",
      exampleIndex: 2,
    });
  });

  it("rejects anything else", () => {
    for (const id of ["N6-LIS-0001", "N3-GRAM-0001", "N5-WORD-0001-EX0", "N5-WORD-0001-EX", "../secret", "N3-LIS-0001.mp3"]) {
      expect(parseAudioId(id)).toBeNull();
    }
  });
});

describe("audioObjectKey", () => {
  it("files audio by exam, level and kind", () => {
    const key = (id: string) => {
      const ref = parseAudioId(id);
      return ref && audioObjectKey(ref);
    };
    expect(key("N3-LIS-G009")).toBe("audio/jlpt/n3/listening/N3-LIS-G009.mp3");
    expect(key("N3-LIS-0001")).toBe("audio/jlpt/n3/listening/N3-LIS-0001.mp3");
    expect(key("N1-REA-G012")).toBe("audio/jlpt/n1/reading/N1-REA-G012.mp3");
    expect(key("N5-WORD-0001")).toBe("audio/jlpt/n5/words/N5-WORD-0001.mp3");
    expect(key("N4-GRAM-0002-EX1")).toBe("audio/jlpt/n4/examples/N4-GRAM-0002-EX1.mp3");
  });
});
