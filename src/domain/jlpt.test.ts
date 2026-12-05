import { describe, expect, it } from "vitest";
import { LEVELS, SECTIONS, parseLevel, parseSection } from "./jlpt";

describe("parseLevel", () => {
  it.each(LEVELS)("accepts %s", (level) => {
    expect(parseLevel(level)).toBe(level);
  });

  it.each(["N3", "n0", "n6", "", " n3", "jlpt"])("rejects %j", (value) => {
    expect(parseLevel(value)).toBeNull();
  });
});

describe("parseSection", () => {
  it.each(SECTIONS)("accepts %s", (section) => {
    expect(parseSection(section)).toBe(section);
  });

  it.each(["voc", "VOCA", "", "LIS ", "KAN"])("rejects %j", (value) => {
    expect(parseSection(value)).toBeNull();
  });
});
