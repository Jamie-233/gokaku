import { describe, expect, it } from "vitest";
import { question } from "../../../tests/fixtures/social.ts";
import { LANGUAGE_CODES } from "../../i18n/languages.ts";
import { munchCaption, TITLE_LIMIT } from "./caption.ts";
import { MUNCH_COPY, MUNCH_TYPE_LABELS } from "./copy.ts";
import { MAX_REASON_WIDTH, MAX_STEM_CHARS, MUNCH_TYPES, type MunchQuestion } from "./pick.ts";
import { isSolved, munchFrame, munchPage, munchScene } from "./scene.ts";
import { SAMPLE_RATE, munchSound } from "./sound.ts";
import { MAX_MUNCH_SECONDS, longestMunchSeconds, munchTimeline } from "./timeline.ts";

const EXPLANATIONS = { en: "Means the moment after.", ja: "直後という意味です。", zh: "表示刚一做完。", vi: "Nghĩa là vừa mới." };

function munchQuestion(fields: Partial<MunchQuestion> = {}): MunchQuestion {
  return {
    ...question({
      id: "N2-GRA-0100",
      stem: "窓を開けた（　）、強い風が吹き込んできた。",
      choices: ["次第", "以上", "末", "とたん"],
      answer: 4,
      explanations: EXPLANATIONS,
    }),
    questionType: "grammar_form",
    ...fields,
  } as MunchQuestion;
}

describe("munchTimeline", () => {
  it("stays within the limit for the longest text that can be chosen", () => {
    const text = "長".repeat(MAX_REASON_WIDTH);
    const longest = munchQuestion({
      stem: "長".repeat(MAX_STEM_CHARS),
      explanations: { en: text, ja: text, zh: text, vi: text },
    });
    expect(longestMunchSeconds([longest])).toBeLessThanOrEqual(MAX_MUNCH_SECONDS);
  });

  it("runs through every step in order", () => {
    const { count, eat, refuse, stamp, end, total } = munchTimeline(munchQuestion(), "en");
    const steps = [0, count, eat, refuse, stamp, end, total];
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});

describe("munchPage", () => {
  it.each(LANGUAGE_CODES)("writes the frame around the question in %s", (language) => {
    const html = munchPage(munchQuestion(), language);
    const copy = MUNCH_COPY[language];
    expect(html).toContain(`<html lang="${language}">`);
    for (const text of [copy.hook, copy.question, copy.reveal, copy.refuse, ...copy.invite, copy.cta("N2"), copy.note]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(MUNCH_TYPE_LABELS[language].grammar_form);
    expect(html).toContain(EXPLANATIONS[language]);
    for (const choice of ["次第", "以上", "末", "とたん"]) expect(html).toContain(`<div>${choice}</div>`);
  });

  it("escapes text from the bank", () => {
    const html = munchPage(munchQuestion({ explanations: { ...EXPLANATIONS, en: "A < B & C" } }), "en");
    expect(html).toContain("A &lt; B &amp; C");
  });

  it("fills each blank with its own part of the answer", () => {
    const html = munchPage(munchQuestion({ stem: "好き（　）好き（　）たまらない。", choices: ["が/が", "に/に", "で/を", "は/は"], answer: 3 }), "en");
    expect([...html.matchAll(/<span class="answer">(.+?)<\/span>/g)].map((match) => match[1])).toEqual(["で", "を"]);
  });
});

describe("munchFrame", () => {
  it.each([1, 2, 3, 4])("eats the three wrong choices and leaves choice %i", (answer) => {
    const scene = munchScene(munchQuestion({ answer }), "en");
    const tiles = (time: number) =>
      munchFrame(scene, time)
        .filter((paint) => paint.id.startsWith("tile"))
        .map((paint) => paint.opacity);
    expect(tiles(0)).toEqual([1, 1, 1, 1]);
    expect(tiles(scene.timeline.stamp)).toEqual([1, 2, 3, 4].map((number) => (number === answer ? 1 : 0)));
  });

  it("does not show the answer before the stamp", () => {
    const scene = munchScene(munchQuestion(), "en");
    const shown = (time: number, id: string) => munchFrame(scene, time).find((paint) => paint.id === id)?.opacity;
    const before = scene.timeline.stamp - 0.01;
    expect(isSolved(scene, before)).toBe(false);
    expect(["stamp", "reason", "reveal"].map((id) => shown(before, id))).toEqual([0, 0, 0]);
    expect(["stamp", "reason", "reveal"].map((id) => shown(scene.timeline.stamp + 1, id))).toEqual([1, 1, 1]);
  });

  it("only paints elements that are on the page", () => {
    const scene = munchScene(munchQuestion(), "en");
    const html = munchPage(scene.question, "en");
    for (const { id } of munchFrame(scene, 6)) expect(html).toContain(`id="${id}"`);
  });

  it("never writes an invalid number into the page", () => {
    const scene = munchScene(munchQuestion(), "vi");
    for (let time = 0; time < scene.timeline.total; time += 0.1) {
      expect(JSON.stringify(munchFrame(scene, time))).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe("munchSound", () => {
  it("lasts exactly as long as the picture", () => {
    const timeline = munchTimeline(munchQuestion(), "en");
    const file = munchSound(timeline, 3);
    expect(file.toString("latin1", 0, 4)).toBe("RIFF");
    expect((file.length - 44) / 2 / SAMPLE_RATE).toBeCloseTo(timeline.total, 3);
  });
});

describe("munchCaption", () => {
  it.each(LANGUAGE_CODES)("fits the title limit for every question type in %s", (language) => {
    for (const questionType of MUNCH_TYPES) {
      expect([...munchCaption(munchQuestion({ questionType }), language, "youtube").title].length).toBeLessThanOrEqual(TITLE_LIMIT);
    }
  });

  it("links to the free check in the reader's language without giving the answer away", () => {
    const { description } = munchCaption(munchQuestion(), "zh", "youtube");
    expect(description).toContain("https://gokaku.me/zh/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100");
    expect(description).not.toContain("とたん");
  });

  it("links to the English page without a language prefix", () => {
    expect(munchCaption(munchQuestion(), "en", "youtube").description).toContain("https://gokaku.me/jlpt/n2/diagnostic?");
  });
});
