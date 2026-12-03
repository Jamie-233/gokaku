import { describe, expect, it } from "vitest";
import { parseMarkup } from "./markup.ts";

describe("parseMarkup", () => {
  it("parses furigana and underlines, including furigana inside an underline", () => {
    expect(parseMarkup("[[{山|やま}]]に のぼる")).toEqual({
      ok: true,
      nodes: [
        { kind: "underline", children: [{ kind: "ruby", base: "山", reading: "やま" }] },
        { kind: "text", text: "に のぼる" },
      ],
    });
  });

  it("keeps plain Japanese text including （　　） blanks", () => {
    expect(parseMarkup("パン（　　）たべます")).toEqual({ ok: true, nodes: [{ kind: "text", text: "パン（　　）たべます" }] });
  });

  it.each(["[[山", "山]]", "{山}", "{山|}", "山|やま", "[[[[山]]]]", "[[]]", "山}"])("rejects %s", (input) => {
    expect(parseMarkup(input).ok).toBe(false);
  });
});
