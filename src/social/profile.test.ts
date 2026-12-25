import { describe, expect, it } from "vitest";
import { loadContent } from "../content/model.ts";
import { readWorkingSnapshot } from "../content/snapshotFs.ts";
import { EXAMS, EXAM_IDS, type ExamId } from "../domain/exams.ts";
import { LANGUAGE_CODES } from "../i18n/languages.ts";
import { cardCaptions, videoCaptions } from "./captions.ts";
import { MUNCH_EDITIONS } from "./munch/editions.ts";
import { munchPosts } from "./munch/caption.ts";
import { allMunchQuestions, munchSequence } from "./munch/pick.ts";
import { cardCandidates, listeningCandidates, pickDailyQuestion } from "./pick.ts";
import { SOCIAL_EXAMS, SOCIAL_PROFILES, cardCopy, parseSocialExam, socialProfile } from "./profile.ts";
import { EXAM_BY_WEEKDAY, examOfDay, examStep } from "./rotation.ts";
import { snackSvg } from "./snacks.ts";
import { X_LIMIT, xLength } from "./xLength.ts";

const { content } = loadContent(await readWorkingSnapshot(process.cwd()));

const WEEKS = 8;

const WHOLE_BANK_TIMEOUT_MS = 30_000;

const START = "2026-12-27";

const dates = Array.from({ length: WEEKS * 7 }, (_, index) => new Date(Date.parse(`${START}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10));

const UPCOMING_NAMES = /IT\s?Passport|IT\s?パスポート|ITパス|\bEIKEN\b|英検|英检|基本情報|\bIPA\b/i;

describe("exam of the day", () => {
  it("gives JLPT five days and TOEIC Tuesday and Friday in every week", () => {
    for (let week = 0; week < WEEKS; week += 1) {
      const exams = dates.slice(week * 7, week * 7 + 7).map(examOfDay);
      expect(exams).toEqual(["jlpt", "jlpt", "toeic", "jlpt", "jlpt", "toeic", "jlpt"]);
    }
  });

  it("stays on the same weekday before 1970 and across a year boundary", () => {
    expect(examOfDay("1969-12-30")).toBe("toeic");
    expect(examOfDay("2027-01-01")).toBe("toeic");
  });

  it("only plans exams that are open and covers each of them", () => {
    expect(new Set(EXAM_BY_WEEKDAY)).toEqual(new Set(SOCIAL_EXAMS));
  });

  it("counts TOEIC turns one by one", () => {
    const steps = dates.filter((date) => examOfDay(date) === "toeic").map((date) => examStep("toeic", date));
    expect(steps).toHaveLength(WEEKS * 2);
    steps.forEach((step, index) => expect(step).toBe(steps[0] + index));
  });

  it("does not repeat a TOEIC question while unused ones remain", () => {
    const pool = cardCandidates(content, "toeic", "all").length;
    const picked = dates.filter((date) => examOfDay(date) === "toeic").map((date) => pickDailyQuestion(content, "toeic", date)?.id);
    expect(new Set(picked).size).toBe(Math.min(pool, picked.length));
  });
});

describe("exams that are not open", () => {
  const unopened = EXAM_IDS.filter((exam) => EXAMS[exam].status !== "live");

  it("cannot be chosen or promoted", () => {
    expect(unopened.length).toBeGreaterThan(0);
    for (const exam of unopened) {
      expect(SOCIAL_EXAMS).not.toContain(exam);
      expect(parseSocialExam(exam)).toBeNull();
      expect(() => socialProfile(exam)).toThrow("must not be promoted");
      expect(() => cardCandidates(content, exam, EXAMS[exam].levels[0])).toThrow("must not be promoted");
    }
  });

  it("have a profile as soon as they open", () => {
    for (const exam of EXAM_IDS) if (EXAMS[exam].status === "live") expect(SOCIAL_PROFILES[exam]).not.toBeNull();
  });

  it("are never mentioned in a caption", () => {
    const cards = SOCIAL_EXAMS.flatMap((exam) => EXAMS[exam].levels.flatMap((level) => cardCandidates(content, exam, level)));
    const texts = [
      ...cards.flatMap((question) => cardCaptions(question).map((caption) => caption.text)),
      ...SOCIAL_EXAMS.flatMap((exam) => listeningCandidates(content, exam)).flatMap(({ question }) => videoCaptions(question).map((caption) => caption.text)),
      ...[...allMunchQuestions(content).values()].flatMap((question) =>
        MUNCH_EDITIONS.flatMap((edition) => munchPosts(question, edition).map((post) => `${post.title ?? ""}\n${post.text}`)),
      ),
    ];
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter((text) => UPCOMING_NAMES.test(text))).toEqual([]);
  }, WHOLE_BANK_TIMEOUT_MS);
});

describe("TOEIC questions from the bank", () => {
  const cards = cardCandidates(content, "toeic", "all");

  it("are Part 5 sentences with four options and an explanation in every caption language", () => {
    expect(cards.length).toBeGreaterThan(0);
    for (const question of cards) {
      expect(question.questionType).toBe("toeic_incomplete_sentences");
      expect(question.choices).toHaveLength(4);
      expect(question.stem).toMatch(/_{3,}/);
      for (const language of LANGUAGE_CODES) expect(question.explanations[language], `${question.id} ${language}`).toBeTruthy();
    }
  });

  it("have enough short ones for two videos a week over three months", () => {
    expect(munchSequence(content, "toeic").length).toBeGreaterThanOrEqual(26);
  });

  it("give captions that name the exam, fit X and keep the answer out of the post", () => {
    for (const question of cards) {
      for (const caption of cardCaptions(question)) {
        expect(caption.text).not.toContain("JLPT");
        if (caption.platform === "x") expect(xLength(caption.text), `${question.id} ${caption.label}`).toBeLessThanOrEqual(X_LIMIT);
        if (caption.phase === "post") expect(caption.text).not.toMatch(/Answer:|正解：|https?:/);
        if (caption.label === "标题") expect([...caption.text].length).toBeLessThanOrEqual(20);
      }
      const tip = cardCopy(question).tip(question);
      expect(tip.en && tip.zh && tip.ja).toBeTruthy();
    }
  });

  it("have no listening video", () => {
    expect(listeningCandidates(content, "toeic")).toEqual([]);
  });
});

describe("snack", () => {
  const cases: [ExamId, string, string][] = [
    ["jlpt", "n2", "N2"],
    ["toeic", "all", "Part"],
  ];

  it.each(cases)("of %s carries the level or part and has no red dot", (exam, level, text) => {
    const profile = socialProfile(exam);
    const svg = snackSvg(profile.snack, profile.badge({ level } as Parameters<typeof profile.badge>[0]));
    expect(svg).toContain(text);
    expect(svg).not.toMatch(/#e1312f|#d7263d|fill="red"/i);
  });
});
