import { describe, expect, it } from "vitest";
import { fontUrlOf, HEADING_ZH_FACE, HEADING_ZH_URL, headingCharacters, headingStylesheetUrl } from "./headingZh";

describe("Chinese heading font", () => {
  it("asks for every Chinese character of the home page once, and no punctuation", () => {
    const characters = headingCharacters([{ title: "每天 10 题，\n饿扁忘题怪。" }, { eiken: "英检" }, "每天"]);
    const chinese = characters.replace(/[A-Za-z0-9]/g, "");
    expect([...chinese].sort()).toEqual([..."每天题饿扁忘怪英检"].sort());
    expect(new Set(characters).size).toBe(characters.length);
  });

  it("stays short enough for one stylesheet request", () => {
    expect(headingStylesheetUrl(headingCharacters()).length).toBeLessThan(6000);
  });

  it("changes its address when the texts change, so browsers never keep an old subset", () => {
    expect(HEADING_ZH_URL).toMatch(/^\/heading-zh\.woff2\?v=[0-9a-f]{10}$/);
    expect(HEADING_ZH_FACE).toContain(HEADING_ZH_URL);
  });

  it("takes only a woff2 file from Google's font host", () => {
    expect(fontUrlOf("src: url(https://fonts.gstatic.com/l/font?kit=abc&v=1) format('woff2');")).toBe("https://fonts.gstatic.com/l/font?kit=abc&v=1");
    expect(fontUrlOf("src: url(https://example.com/font.woff2) format('woff2');")).toBeNull();
  });
});
