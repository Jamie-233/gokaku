import { describe, expect, it } from "vitest";
import { parseMarkup } from "../content/markup.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import { linkTerms, patternKeys, plainText, pointTag, pointsOf, termIdsIn, type TermKey } from "./terms.ts";

const key = (text: string): TermKey => ({ key: text, id: text });

describe("patternKeys", () => {
  it.each([
    ["〜とともに", ["とともに"]],
    ["〜をもとに（して）", ["をもとに", "をもとにして"]],
    ["〜そうだ（様態）", ["そうだ"]],
    ["〜んです／〜のです", ["んです", "のです"]],
    ["〜ば〜ほど", ["ば〜ほど"]],
    ["二度と〜ない", ["二度と〜ない", "二度と"]],
    ["〜に〜があります／います", ["に〜があります", "があります"]],
    ["しかし／だが", ["しかし", "だが"]],
    ["〜は〜が＋形容詞", []],
    ["〜と（条件）", []],
  ])("derives the searchable forms of %s", (pattern, keys) => {
    expect(patternKeys(pattern)).toEqual(keys);
  });
});

describe("termIdsIn", () => {
  it.each<[string, LanguageCode, string, string, boolean]>([
    ["a quoted pattern", "zh", "「わけだ」表示自然的结论", "わけだ", true],
    ["a pattern between Chinese characters", "zh", "此处にもかかわらず表示转折", "にもかかわらず", true],
    ["part of a longer kana word", "zh", "「ありがちな」是常有的", "がち", false],
    ["short kana inside another word", "zh", "「当たり前」是理所当然", "たり", false],
    ["a Chinese word with the same characters", "zh", "说明原因和经过", "原因", false],
    ["a quoted word of kanji", "zh", "「原因」是起因", "原因", true],
    ["a kanji word followed by kana", "zh", "「大切だ」是重要", "大切", true],
    ["a word in an English sentence", "en", "影響で means because of", "影響", true],
    ["part of a longer kanji word", "en", "悪影響 is a set word", "影響", false],
    ["a common word in Japanese prose", "ja", "意味が異なります", "意味", false],
    ["a quoted word in Japanese prose", "ja", "「意味」は名詞です", "意味", true],
    ["a pattern written with another gap sign", "vi", "ば…ほど nghĩa là càng", "ば〜ほど", true],
  ])("handles %s", (_, language, text, term, found) => {
    expect(termIdsIn(text, language, [key(term)])).toEqual(found ? [term] : []);
  });

  it("prefers the longest term and links each entry once", () => {
    expect(termIdsIn("をもとにして, をもとに, をもとにして", "en", [key("をもとに"), key("をもとにして")])).toEqual(["をもとにして", "をもとに"]);
  });
});

describe("linkTerms", () => {
  const link = (text: string, keys: TermKey[]) => {
    const parsed = parseMarkup(text);
    if (!parsed.ok) throw new Error(parsed.message);
    return linkTerms(parsed.nodes, "en", keys);
  };

  it("keeps the text, the furigana and the underline", () => {
    const parts = link("Use {原因|げんいん} with [[only]] care", [key("原因")]);
    expect(parts.map(({ nodes }) => plainText(nodes)).join("")).toBe("Use 原因 with only care");
    expect(parts.filter(({ id }) => id)).toEqual([{ id: "原因", nodes: [{ kind: "ruby", base: "原因", reading: "げんいん" }] }]);
    expect(parts.at(-1)?.nodes).toContainEqual({ kind: "underline", children: [{ kind: "text", text: "only" }] });
  });

  it("does not cut furigana in half", () => {
    expect(link("{食べ物|たべもの} is food", [key("食べ")]).every(({ id }) => id === null)).toBe(true);
  });
});

it("reads the tested points from the tags", () => {
  expect(pointsOf(["target:600", pointTag("N2-GRAM-0031")])).toEqual(["N2-GRAM-0031"]);
});
