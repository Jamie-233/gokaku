import { describe, expect, it } from "vitest";
import { content, mockEntry, passage, question } from "../../tests/fixtures/social.ts";
import { LEVELS } from "../domain/jlpt.ts";
import { parseIsoDate, todayInTokyo } from "./dates.ts";
import {
  firstSpokenLine,
  listeningCandidates,
  pickListening,
  planDaily,
  type VideoQuestion,
} from "./pick.ts";

function days(start: string, count: number): string[] {
  const first = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => new Date(first + index * 86_400_000).toISOString().slice(0, 10));
}

describe("planDaily cards", () => {
  const bank = content({
    questions: [
      question({ id: "N3-VOC-0001", questionType: "kanji_reading" }),
      question({ id: "N3-VOC-0002", questionType: "kanji_reading" }),
      question({ id: "N3-VOC-0003", questionType: "kanji_reading" }),
      question({ id: "N3-GRA-0001", questionType: "grammar_form" }),
      question({ id: "N3-GRA-0002", questionType: "grammar_form" }),
      question({ id: "N5-VOC-0001", questionType: "paraphrase" }),
      question({ id: "N1-GRA-0001", questionType: "grammar_form" }),
    ],
  });

  it("returns the same picks for the same date", () => {
    expect(planDaily(bank, "jlpt", "2026-12-07")).toEqual(planDaily(bank, "jlpt", "2026-12-07"));
  });

  it("picks one question per level from N5 to N1, skipping levels with nothing to post", () => {
    expect(planDaily(bank, "jlpt", "2026-12-07").cards.map((card) => card.level)).toEqual(["n5", "n3", "n1"]);
  });

  it("limits the picks to the requested level", () => {
    expect(planDaily(bank, "jlpt", "2026-12-07", ["n3"]).cards.map((card) => card.level)).toEqual(["n3"]);
  });

  it("alternates question types on consecutive days", () => {
    const types = days("2026-12-01", 6).map((date) => planDaily(bank, "jlpt", date, ["n3"]).cards[0].questionType);
    for (let index = 1; index < types.length; index += 1) expect(types[index]).not.toBe(types[index - 1]);
  });

  it("shows every question of a type before repeating one", () => {
    const ids = days("2026-12-01", 6)
      .map((date) => planDaily(bank, "jlpt", date, ["n3"]).cards[0])
      .filter((card) => card.questionType === "kanji_reading")
      .map((card) => card.id);
    expect(new Set(ids)).toEqual(new Set(["N3-VOC-0001", "N3-VOC-0002", "N3-VOC-0003"]));
  });

  it("never posts inactive, members-only, image, passage, past-exam or paid mock set questions", () => {
    const excluded = content({
      questions: [
        question({ id: "N4-VOC-0001" }),
        question({ id: "N4-VOC-0002", isActive: false }),
        question({ id: "N4-VOC-0003", isFree: false }),
        question({ id: "N4-VOC-0004", imageId: "N4-VOC-0004" }),
        question({ id: "N4-GRA-0001", questionType: "text_grammar", group: { id: "N4-GRA-G001", order: 1 } }),
        question({ id: "N4-VOC-0005", tags: ["2016-07", "N2真题"] }),
        question({ id: "N4-VOC-0006" }),
        question({ id: "N4-VOC-0007" }),
      ],
      mockEntries: [mockEntry("n4-01", "N4-VOC-0001"), mockEntry("n4-02", "N4-VOC-0006"), mockEntry("n4-03", "N4-VOC-0007")],
    });
    const picked = new Set(days("2026-01-01", 40).map((date) => planDaily(excluded, "jlpt", date, ["n4"]).cards[0].id));
    expect(picked).toEqual(new Set(["N4-VOC-0001"]));
  });
});

describe("listeningCandidates", () => {
  const bank = content({
    questions: [
      question({
        id: "N3-LIS-0001",
        questionType: "quick_response",
        group: { id: "N3-LIS-G001", order: 1 },
        stem: "（なし。音声のみ）",
        choices: ["うん。", "行ったよ。", "あしただよ。"],
      }),
      question({ id: "N3-LIS-0002", questionType: "task_listening", group: { id: "N3-LIS-G002", order: 1 } }),
      question({ id: "N3-LIS-0003", questionType: "verbal_expression", group: { id: "N3-LIS-G003", order: 1 }, imageId: "N3-LIS-0003" }),
      question({
        id: "N3-LIS-0005",
        questionType: "verbal_expression",
        group: { id: "N3-LIS-G005", order: 1 },
        stem: "（イラスト：電話中の男の人）友達に何と言いますか。",
        choices: ["ちょっと静かにして。", "大きくしてもいい？", "見てもいい？"],
      }),
      question({
        id: "N3-LIS-0004",
        questionType: "quick_response",
        group: { id: "N3-LIS-G004", order: 1 },
        choices: ["うん。", "行ったよ。", "あしただよ。"],
        isFree: false,
      }),
    ],
    passages: [
      passage({ id: "N3-LIS-G001" }),
      passage({ id: "N3-LIS-G002" }),
      passage({ id: "N3-LIS-G003" }),
      passage({ id: "N3-LIS-G004" }),
      passage({ id: "N3-LIS-G005" }),
    ],
  });

  it("offers only public listening items with text choices, with their R2 audio key and spoken prompt", () => {
    expect(listeningCandidates(bank, "jlpt", LEVELS)).toEqual([
      {
        question: expect.objectContaining({ id: "N3-LIS-0001" }),
        audioKey: "audio/jlpt/n3/listening/N3-LIS-G001.mp3",
        spokenPrompt: "女：あした、来られる？",
      },
    ]);
  });

  it("has no listening item when the requested level has none", () => {
    expect(listeningCandidates(bank, "jlpt", ["n5"])).toEqual([]);
    expect(pickListening([], "2026-12-07")).toBeNull();
  });
});

describe("pickListening", () => {
  const items = ["N5-LIS-0001", "N5-LIS-0002", "N4-LIS-0001", "N3-LIS-0001"].map((id) => ({
    question: question({ id, questionType: "quick_response", choices: ["うん。", "行ったよ。", "あしただよ。"] }) as VideoQuestion,
    audioKey: `audio/${id}.mp3`,
    spokenPrompt: null,
  }));

  it("picks only from the items it is given", () => {
    const fitting = items.filter((item) => item.question.level !== "n3");
    for (const date of days("2026-12-01", 12)) expect(fitting).toContain(pickListening(fitting, date));
  });

  it("rotates levels day by day and is stable for a date", () => {
    const levels = days("2026-12-01", 3).map((date) => pickListening(items, date)?.question.level);
    expect(new Set(levels)).toEqual(new Set(["n5", "n4", "n3"]));
    expect(pickListening(items, "2026-12-07")).toBe(pickListening(items, "2026-12-07"));
  });
});

describe("firstSpokenLine", () => {
  it("skips stage notes and speaker-only lines", () => {
    expect(firstSpokenLine("（会社で）\n男：\n女：お先に失礼します。\n1. はい。")).toBe("女：お先に失礼します。");
    expect(firstSpokenLine("1. はい。\n2. いいえ。")).toBeNull();
  });
});

describe("dates", () => {
  it("accepts real calendar dates only", () => {
    expect(parseIsoDate("2026-12-07")).toBe("2026-12-07");
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("2026-1-7")).toBeNull();
  });

  it("uses the Tokyo calendar day", () => {
    expect(todayInTokyo(new Date("2026-12-07T14:59:00Z"))).toBe("2026-12-07");
    expect(todayInTokyo(new Date("2026-12-07T15:00:00Z"))).toBe("2026-12-08");
  });
});
