import { describe, expect, it } from "vitest";
import { examFromPathname } from "./examMemory.ts";

describe("examFromPathname", () => {
  it("extracts registered exam ids from exam routes", () => {
    expect(examFromPathname("/jlpt")).toBe("jlpt");
    expect(examFromPathname("/jlpt/n3/practice/voc")).toBe("jlpt");
    expect(examFromPathname("/toeic/practice/part-5")).toBe("toeic");
    expect(examFromPathname("/toeic/mock/toeic-01")).toBe("toeic");
    expect(examFromPathname("/itpassport")).toBe("itpassport");
    expect(examFromPathname("/eiken/2")).toBe("eiken");
  });

  it("returns null for non-exam routes", () => {
    expect(examFromPathname("/")).toBeNull();
    expect(examFromPathname("/pricing")).toBeNull();
    expect(examFromPathname("/mistakes")).toBeNull();
    expect(examFromPathname("/account")).toBeNull();
  });
});
