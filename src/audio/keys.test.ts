import { describe, expect, it } from "vitest";
import { audioObjectKey, exampleAudioId, parseAudioId } from "./keys.ts";

describe("parseAudioId", () => {
  it("recognizes question, listening group and reading passage audio", () => {
    expect(parseAudioId("N3-LIS-0001")).toEqual({ exam: "jlpt", level: "n3", kind: "exam", section: "LIS", id: "N3-LIS-0001" });
    expect(parseAudioId("N3-LIS-G001")).toEqual({ exam: "jlpt", level: "n3", kind: "exam", section: "LIS", id: "N3-LIS-G001" });
    expect(parseAudioId("N1-REA-G012")).toEqual({ exam: "jlpt", level: "n1", kind: "exam", section: "REA", id: "N1-REA-G012" });
  });

  it("recognizes word audio", () => {
    expect(parseAudioId("N5-WORD-0001")).toEqual({ exam: "jlpt", level: "n5", kind: "word", entryId: "N5-WORD-0001" });
  });

  it("recognizes vocab and grammar example audio with a zero-based example index", () => {
    expect(parseAudioId("N5-WORD-0001-EX1")).toEqual({
      exam: "jlpt",
      level: "n5",
      kind: "example",
      table: "vocab_entries",
      entryId: "N5-WORD-0001",
      exampleIndex: 0,
    });
    expect(parseAudioId(exampleAudioId("N2-GRAM-0040", 2))).toEqual({
      exam: "jlpt",
      level: "n2",
      kind: "example",
      table: "grammar_entries",
      entryId: "N2-GRAM-0040",
      exampleIndex: 2,
    });
  });

  it("rejects anything else", () => {
    for (const id of ["N6-LIS-0001", "N3-GRAM-0001", "N5-WORD-0001-EX0", "N5-WORD-0001-EX", "../secret", "N3-LIS-0001.mp3", "TOEIC-VOC-0001", "ITPASS-STR-0001-EX1", "EIKEN-5-LIS-0001"]) {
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
    expect(key("TOEIC-LIS-G001")).toBe("audio/toeic/all/listening/TOEIC-LIS-G001.mp3");
    expect(key("EIKEN-PRE2PLUS-LIS-0003")).toBe("audio/eiken/pre2plus/listening/EIKEN-PRE2PLUS-LIS-0003.mp3");
    expect(key("TOEIC-WORD-0001-EX2")).toBe("audio/toeic/all/examples/TOEIC-WORD-0001-EX2.mp3");
  });
});
