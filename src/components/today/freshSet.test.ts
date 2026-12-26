import { describe, expect, it } from "vitest";
import { dailySet } from "@/practice/dailySet";
import { freshSetHref, parseSetHref, type SetQuestion } from "./freshSet";

const NOW = Date.parse("2026-12-26T03:00:00Z");

function pool(size: number): SetQuestion[] {
  return Array.from({ length: size }, (_, index) => ({ id: `N2-GRA-${String(index + 1).padStart(4, "0")}`, passage: null, audioId: null }));
}

function request(href: string) {
  const parsed = parseSetHref(href);
  if (!parsed) throw new Error(href);
  return parsed;
}

function idsOf(href: string, questions: SetQuestion[]) {
  const round = Number(new URLSearchParams(href.split("?")[1]).get("round") ?? 0);
  return dailySet(questions, 10, NOW, round).map(({ id }) => id);
}

describe("parseSetHref", () => {
  it("accepts only short sets of registered practice pages", () => {
    expect(request("/jlpt/n2/practice/gra?set=10&round=2").scope).toEqual({ exam: "jlpt", level: "n2", section: "GRA", questionTypes: null });
    expect(request("/toeic/practice/part-5?set=10&target=700")).toMatchObject({ target: "700", scope: { exam: "toeic", level: "all", section: "REA" } });
    expect(request("/itpassport/practice/str?set=10").scope).toEqual({ exam: "itpassport", level: "all", section: "STR", questionTypes: null });
    expect(request("/itpassport/all/practice/mgt?set=10").scope).toEqual({ exam: "itpassport", level: "all", section: "MGT", questionTypes: null });
    expect(request("/eiken/pre2/practice/rea?set=10&round=2").scope).toEqual({ exam: "eiken", level: "pre2", section: "REA", questionTypes: null });
    for (const href of [
      "/jlpt/n2/practice/gra",
      "/jlpt/n9/practice/gra?set=10",
      "/toeic/practice/part-9?set=10",
      "/itpassport/practice/voc?set=10",
      "/eiken/n2/practice/rea?set=10",
      "https://example.com/?set=10",
    ]) {
      expect(parseSetHref(href)).toBeNull();
    }
  });
});

describe("freshSetHref", () => {
  it("skips rounds with answered questions and rounds from the reserved mock", () => {
    const questions = pool(30);
    const answered = idsOf("?round=0", questions);
    const reserved = idsOf("?round=1", questions);
    const href = freshSetHref(request("/jlpt/n2/practice/gra?set=10"), questions, reserved, answered, NOW);
    const chosen = idsOf(href, questions);
    expect(href).toBe("/jlpt/n2/practice/gra?set=10&round=2");
    expect(chosen.some((id) => answered.includes(id) || reserved.includes(id))).toBe(false);
  });

  it("keeps the whole passage group of a reserved question out", () => {
    const questions = pool(20).map((question, index) => ({ ...question, passage: { id: `G${Math.floor(index / 5)}` } }));
    const [reserved] = idsOf("?round=0", questions);
    expect(freshSetHref(request("/jlpt/n2/practice/rea?set=10"), questions, [reserved], [], NOW)).toBe("/jlpt/n2/practice/rea?set=10&round=1");
  });

  it("keeps the TOEIC target in the link", () => {
    expect(freshSetHref(request("/toeic/practice/part-5?set=10&target=700&round=4"), pool(40), [], [], NOW)).toBe("/toeic/practice/part-5?set=10&target=700");
  });
});
