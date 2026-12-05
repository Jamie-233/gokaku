import { describe, expect, it } from "vitest";
import { PAUSE_SECONDS, parseListeningScript, type ScriptSegment } from "./listeningScript.ts";

function speech(segments: ScriptSegment[]) {
  return segments.flatMap((segment) => (segment.kind === "speech" ? [[segment.role, segment.text]] : []));
}

describe("parseListeningScript", () => {
  it("assigns a voice role to each speaker line", () => {
    const result = parseListeningScript("ナレーター：会社で話しています。\n男：資料、できた？\n女：はい。");
    expect(result.ok && speech(result.segments)).toEqual([
      ["narrator", "会社で話しています。"],
      ["male", "資料、できた？"],
      ["female", "はい。"],
    ]);
  });

  it("reads furigana base text and drops underline markers", () => {
    const result = parseListeningScript("先生：{明日|あした}は [[{公園|こうえん}]]で かきます。");
    expect(result.ok && speech(result.segments)).toEqual([["male", "明日は 公園で かきます。"]]);
  });

  it("reads numbered choices in the voice of the last speaker after the narrator reads the number", () => {
    const result = parseListeningScript("ナレーター：何と言いますか。\n女：\n1. お疲れさまでした。\n2. お先に失礼します。");
    expect(result.ok && speech(result.segments)).toEqual([
      ["narrator", "何と言いますか。"],
      ["narrator", "いち"],
      ["female", "お疲れさまでした。"],
      ["narrator", "に"],
      ["female", "お先に失礼します。"],
    ]);
  });

  it("gives two speakers of the same gender different voices", () => {
    const result = parseListeningScript("男1：案が三つあります。\n男2：それなら決まりですね。\n母：高いわね。\n娘：暑いのは苦手。");
    expect(result.ok && speech(result.segments).map(([role]) => role)).toEqual(["male", "male2", "female", "female2"]);
  });

  it("skips illustration notes", () => {
    const result = parseListeningScript("（イラスト：教室）\n男：おはよう。");
    expect(result.ok && speech(result.segments)).toEqual([["male", "おはよう。"]]);
  });

  it("starts with a lead pause and ends with a tail pause", () => {
    const result = parseListeningScript("男：おはよう。");
    expect(result.ok && result.segments[0]).toEqual({ kind: "pause", seconds: PAUSE_SECONDS.lead });
    expect(result.ok && result.segments.at(-1)).toEqual({ kind: "pause", seconds: PAUSE_SECONDS.tail });
  });

  it("rejects unknown speakers", () => {
    expect(parseListeningScript("店長：いらっしゃい。")).toEqual({ ok: false, message: 'line 1: unknown speaker "店長"' });
  });

  it("rejects choices without a speaker", () => {
    expect(parseListeningScript("1. はい。")).toEqual({ ok: false, message: "line 1: choice before any speaker" });
  });
});
