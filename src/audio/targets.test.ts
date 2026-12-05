import { describe, expect, it } from "vitest";
import { parseAudioId } from "./keys.ts";
import {
  audioFingerprint,
  buildAudioTargets,
  generatedAudioMetadata,
  isAudioCurrent,
  MANUAL_AUDIO_METADATA,
  selectAudioTargets,
  type AudioSource,
} from "./targets.ts";

const sources: AudioSource[] = [
  {
    kind: "passage",
    id: "N3-LIS-G001",
    level: "n3",
    section: "LIS",
    body: null,
    transcript: "ナレーター：話しています。\n男：おはよう。",
    audioId: "N3-LIS-G001",
  },
  { kind: "passage", id: "N3-LIS-G002", level: "n3", section: "LIS", body: null, transcript: "女：こんにちは。", audioId: null },
  { kind: "passage", id: "N2-REA-G004", level: "n2", section: "REA", body: "{本文|ほんぶん}です。", transcript: null, audioId: null },
  { kind: "passage", id: "N2-REA-G005", level: "n2", section: "REA", body: null, transcript: null, audioId: null },
  {
    kind: "vocab",
    id: "N5-WORD-0001",
    level: "n5",
    word: "食べる",
    reading: "たべる",
    examples: ["パンを {食|た}べます。", "{何|なに}を {食|た}べますか。"],
  },
  { kind: "grammar", id: "N4-GRAM-0002", level: "n4", examples: ["{手|て}を {洗|あら}ってから {食|た}べます。"] },
];

function speechOf(key: string) {
  const target = buildAudioTargets(sources).targets.find((item) => item.key === key);
  return target?.segments.flatMap((segment) => (segment.kind === "speech" ? [`${segment.role}:${segment.text}`] : []));
}

describe("buildAudioTargets", () => {
  it("turns each content row into keyed audio targets of the right kind", () => {
    const { targets, errors } = buildAudioTargets(sources);
    expect(errors).toEqual([]);
    expect(targets.map(({ key, kind, level }) => [key, kind, level])).toEqual([
      ["N3-LIS-G001.mp3", "listening", "n3"],
      ["N3-LIS-G002.mp3", "listening", "n3"],
      ["N2-REA-G004.mp3", "reading", "n2"],
      ["N5-WORD-0001.mp3", "word", "n5"],
      ["N5-WORD-0001-EX1.mp3", "example", "n5"],
      ["N5-WORD-0001-EX2.mp3", "example", "n5"],
      ["N4-GRAM-0002-EX1.mp3", "example", "n4"],
    ]);
  });

  it("produces keys the audio route understands", () => {
    for (const target of buildAudioTargets(sources).targets) {
      expect(parseAudioId(target.key.replace(/\.mp3$/, ""))).not.toBeNull();
    }
  });

  it("speaks the reading of a word and each example sentence on its own", () => {
    expect(speechOf("N5-WORD-0001.mp3")).toEqual(["narrator:たべる"]);
    expect(speechOf("N5-WORD-0001-EX2.mp3")).toEqual(["narrator:何を食べますか。"]);
    expect(speechOf("N2-REA-G004.mp3")).toEqual(["narrator:本文です。"]);
  });

  it("reports scripts that cannot be read under their key", () => {
    const { targets, errors } = buildAudioTargets([
      { kind: "passage", id: "N3-LIS-G009", level: "n3", section: "LIS", body: null, transcript: "店長：どうぞ。", audioId: null },
    ]);
    expect(targets).toEqual([]);
    expect(errors).toEqual([{ key: "N3-LIS-G009.mp3", kind: "listening", level: "n3", message: 'line 1: unknown speaker "店長"' }]);
  });
});

describe("selectAudioTargets", () => {
  const { targets } = buildAudioTargets(sources);
  const keys = (filter: Parameters<typeof selectAudioTargets>[1]) => selectAudioTargets(targets, filter).map((target) => target.key);

  it("filters by kind and level", () => {
    expect(keys({ kind: "example", level: "n5", ids: [] })).toEqual(["N5-WORD-0001-EX1.mp3", "N5-WORD-0001-EX2.mp3"]);
    expect(keys({ kind: null, level: "n2", ids: [] })).toEqual(["N2-REA-G004.mp3"]);
  });

  it("selects an entry with its examples by id, or one exact audio id", () => {
    expect(keys({ kind: null, level: null, ids: ["N5-WORD-0001"] })).toEqual([
      "N5-WORD-0001.mp3",
      "N5-WORD-0001-EX1.mp3",
      "N5-WORD-0001-EX2.mp3",
    ]);
    expect(keys({ kind: null, level: null, ids: ["N5-WORD-0001-EX2", "N3-LIS-G002"] })).toEqual([
      "N3-LIS-G002.mp3",
      "N5-WORD-0001-EX2.mp3",
    ]);
  });
});

describe("audioFingerprint", () => {
  const listening = (transcript: string) =>
    buildAudioTargets([{ kind: "passage", id: "N3-LIS-G001", level: "n3", section: "LIS", body: null, transcript, audioId: null }])
      .targets[0];

  it("is stable for the same script and changes when the script changes", () => {
    const original = audioFingerprint(listening("男：おはよう。\n女：おはよう。"));
    expect(audioFingerprint(listening("男：おはよう。\n\n女：おはよう。"))).toBe(original);
    expect(audioFingerprint(listening("男：おはよう。\n女：こんにちは。"))).not.toBe(original);
    expect(audioFingerprint(listening("女：おはよう。\n女：おはよう。"))).not.toBe(original);
  });

  it("changes when the pacing for the level changes", () => {
    const at = (level: "n3" | "n4") =>
      audioFingerprint(
        buildAudioTargets([
          { kind: "passage", id: "N3-LIS-G001", level, section: "LIS", body: null, transcript: "男：はい。\n女：はい。", audioId: null },
        ]).targets[0],
      );
    expect(at("n3")).not.toBe(at("n4"));
  });
});

describe("isAudioCurrent", () => {
  it("regenerates missing or outdated audio and keeps matching or manually uploaded audio", () => {
    expect(isAudioCurrent("abc", null)).toBe(false);
    expect(isAudioCurrent("abc", {})).toBe(false);
    expect(isAudioCurrent("abc", generatedAudioMetadata("old"))).toBe(false);
    expect(isAudioCurrent("abc", generatedAudioMetadata("abc"))).toBe(true);
    expect(isAudioCurrent("abc", MANUAL_AUDIO_METADATA)).toBe(true);
  });
});
