import { describe, expect, it } from "vitest";
import { content, mockEntry, partFive, question } from "../../../tests/fixtures/social.ts";
import type { JlptQuestion, Question } from "../../content/model.ts";
import { JLPT_PROFILE } from "../exams/jlpt.ts";
import { MAX_REASON_WIDTH, MUNCH_FIRST_DATE, choiceParts, munchSequence, nextMunch, nextMunchOfDay, pickMunch } from "./pick.ts";

const { maxChoiceChars, maxStemChars } = JLPT_PROFILE.munch;

const explanations = { en: "It is read きょり.", ja: "「きょり」と読みます。", zh: "读作きょり。", vi: "Đọc là きょり." };

function short(id: string, fields: Partial<JlptQuestion> = {}): JlptQuestion {
  return question({ id, explanations, ...fields });
}

function days(count: number): string[] {
  const first = Date.parse(`${MUNCH_FIRST_DATE}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => new Date(first + index * 86_400_000).toISOString().slice(0, 10));
}

function ids(questions: readonly Question[]): string[] {
  return questions.map((item) => item.id).sort();
}

describe("munchSequence", () => {
  const bank = content({
    questions: [
      ...Array.from({ length: 8 }, (_, index) => short(`N2-VOC-000${index + 1}`)),
      ...Array.from({ length: 4 }, (_, index) => short(`N3-VOC-000${index + 1}`)),
    ],
  });

  it("uses every question once before repeating one", () => {
    const sequence = munchSequence(bank, "jlpt");
    const picked = days(sequence.length).map((date) => pickMunch(sequence, date)?.id);
    expect(new Set(picked).size).toBe(12);
    expect(pickMunch(sequence, days(13)[12])?.id).toBe(picked[0]);
  });

  it("starts with the first question on the first date", () => {
    const sequence = munchSequence(bank, "jlpt");
    expect(pickMunch(sequence, MUNCH_FIRST_DATE)).toEqual(sequence[0]);
  });

  it("still picks a question for a date before the first one", () => {
    const sequence = munchSequence(bank, "jlpt");
    expect(pickMunch(sequence, "2026-12-25")).toEqual(sequence[11]);
  });

  it("does not depend on the order of the content files", () => {
    expect(munchSequence(content({ questions: [...bank.questions].reverse() }), "jlpt")).toEqual(munchSequence(bank, "jlpt"));
  });

  it("spreads the levels over the whole sequence", () => {
    const levels = munchSequence(bank, "jlpt").map((item) => item.level);
    expect(levels.slice(0, 6).filter((level) => level === "n3")).toHaveLength(2);
    expect(levels.slice(6).filter((level) => level === "n3")).toHaveLength(2);
  });

  it("keeps to the requested levels", () => {
    expect(ids(munchSequence(bank, "jlpt", ["n3"]))).toEqual(["N3-VOC-0001", "N3-VOC-0002", "N3-VOC-0003", "N3-VOC-0004"]);
  });

  it("returns nothing when no question fits", () => {
    expect(pickMunch(munchSequence(content({}), "jlpt"), MUNCH_FIRST_DATE)).toBeNull();
  });

  it("leaves out questions that must not be posted or do not fit the screen", () => {
    const mixed = content({
      questions: [
        short("N4-VOC-0001"),
        short("N4-VOC-0002", { isActive: false }),
        short("N4-VOC-0003", { isFree: false }),
        short("N4-VOC-0004", { imageId: "N4-VOC-0004" }),
        short("N4-VOC-0005", { explanations: { ...explanations, vi: undefined } }),
        short("N4-VOC-0006", { explanations: { ...explanations, zh: "长".repeat(MAX_REASON_WIDTH + 1) } }),
        short("N4-VOC-0007", { stem: "あ".repeat(maxStemChars + 1) }),
        short("N4-VOC-0008", { choices: ["あ".repeat(maxChoiceChars + 1), "い", "う", "え"] }),
        short("N4-VOC-0009", { choices: ["あ", "い", "う"] }),
        short("N4-VOC-0010", { questionType: "usage" }),
        short("N4-VOC-0011"),
      ],
      mockEntries: [mockEntry("n4-02", "N4-VOC-0011")],
    });
    expect(ids(munchSequence(mixed, "jlpt"))).toEqual(["N4-VOC-0001"]);
  });
});

describe("nextMunch", () => {
  const sequence = munchSequence(content({ questions: ["0001", "0002", "0003"].map((number) => short(`N2-VOC-${number}`)) }), "jlpt");
  const [first, second, third] = sequence;

  it("takes the first question that was never used", () => {
    expect(nextMunch(sequence, new Map([[first.id, "2026-12-26"]]), "2026-12-27")).toEqual(second);
  });

  it("keeps the question already stored for the same day", () => {
    const history = new Map([[first.id, "2026-12-26"], [second.id, "2026-12-27"]]);
    expect(nextMunch(sequence, history, "2026-12-27")).toEqual(second);
  });

  it("returns to the one shown longest ago after all were used", () => {
    const history = new Map([[first.id, "2026-12-28"], [second.id, "2026-12-26"], [third.id, "2026-12-27"]]);
    expect(nextMunch(sequence, history, "2026-12-29")).toEqual(second);
  });

  it("does not repeat a used question when new ones join the bank", () => {
    const larger = munchSequence(content({ questions: ["0001", "0002", "0003", "0004", "0005"].map((number) => short(`N2-VOC-${number}`)) }), "jlpt");
    const history = new Map([[first.id, "2026-12-26"], [second.id, "2026-12-27"], [third.id, "2026-12-28"]]);
    expect(["N2-VOC-0004", "N2-VOC-0005"]).toContain(nextMunch(larger, history, "2026-12-29")?.id);
  });

  it("returns nothing for an empty bank", () => {
    expect(nextMunch([], new Map(), "2026-12-26")).toBeNull();
  });
});

describe("nextMunchOfDay", () => {
  const bank = content({
    questions: [
      ...["0001", "0002"].map((number) => short(`N2-VOC-${number}`)),
      ...["0001", "0002", "0003"].map((number) => partFive({ id: `TOEIC-REA-${number}` })),
    ],
  });

  it("takes the question from the exam of the day", () => {
    expect(nextMunchOfDay(bank, new Map(), "2026-12-28")?.exam).toBe("jlpt");
    expect(nextMunchOfDay(bank, new Map(), "2026-12-29")?.exam).toBe("toeic");
  });

  it("uses every question of an exam before repeating one, whatever the other exam used", () => {
    const history = new Map<string, string>();
    const toeic: string[] = [];
    for (const date of days(14)) {
      const picked = nextMunchOfDay(bank, history, date);
      if (!picked) throw new Error("nothing to post");
      history.set(picked.id, date);
      if (picked.exam === "toeic") toeic.push(picked.id);
    }
    expect(toeic).toHaveLength(4);
    expect(new Set(toeic.slice(0, 3)).size).toBe(3);
    expect(toeic[3]).toBe(toeic[0]);
  });

  it("keeps the question already stored for the day, also when it belongs to another exam", () => {
    expect(nextMunchOfDay(bank, new Map([["N2-VOC-0002", "2026-12-29"]]), "2026-12-29")?.id).toBe("N2-VOC-0002");
  });
});

describe("choiceParts", () => {
  const two = short("N2-GRA-0001", { questionType: "grammar_form", stem: "好き（　）好き（　）たまらない。" });

  it("splits a choice over several blanks", () => {
    expect(choiceParts(two, "で/で")).toEqual(["で", "で"]);
  });

  it("rejects a choice that does not fill every blank", () => {
    expect(choiceParts(two, "で")).toBeNull();
  });

  it("keeps the whole choice for one blank", () => {
    expect(choiceParts(short("N2-GRA-0002", { stem: "窓を開けた（　）、風が入った。" }), "と/たん")).toEqual(["と/たん"]);
  });
});
