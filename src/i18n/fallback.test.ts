import { describe, expect, it } from "vitest";
import { needsFallback } from "./fallback";

describe("needsFallback", () => {
  it.each([
    ["ja-JP,ja;q=0.9", true],
    ["ko-KR,ko;q=0.9", true],
    ["ja", true],
    ["ja,en;q=0.5", false],
    ["vi-VN,vi;q=0.9", false],
    ["zh-TW,zh;q=0.9", false],
    ["en-US", false],
    ["*", false],
    ["", false],
    [null, false],
  ])("%j → %s", (header, expected) => {
    expect(needsFallback(header)).toBe(expected);
  });
});
