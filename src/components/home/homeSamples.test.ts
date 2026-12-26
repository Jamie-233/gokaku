import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExamCard } from "@/domain/examUi";
import { EXAMS, type ExamId } from "@/domain/exams";
import { loadHomeSample, type PracticeQuestion } from "@/server/practiceContent";
import { HomeExamProvider } from "./HomeExam";
import { HomeQuestion } from "./HomeQuestion";
import {
  SAMPLE_EXAMS,
  activeHomeSample,
  leadingSampleExams,
  needsHomeSample,
  visibleHomeSamples,
  type HomeSample,
} from "./homeSamples";
import { RetestTrack } from "./RetestTrack";

const messages = JSON.parse(readFileSync(join(process.cwd(), "messages", "en.json"), "utf8"));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

vi.mock("@/practice/localRecords", () => ({
  useLocalOwner: () => null,
}));

vi.mock("@/practice/useActiveExam", () => ({
  useActiveExam: () => "eiken" as ExamId,
}));

vi.mock("@/practice/useStudyGoal", () => ({
  useStudyGoal: () => null,
}));

vi.mock("@/practice/useLearner", () => ({
  useProgress: () => [{ solved: {}, solvedAt: {}, reviews: {}, days: {} }, () => {}],
}));

function makeCard(id: ExamId, name: string): ExamCard {
  return { id, category: "language", live: true, name, fullName: name, scale: "", rule: "", facts: null, targets: [], terms: [] };
}

function makeSample(exam: ExamId, id: string, label: string, stem: string): HomeSample {
  const question: PracticeQuestion = {
    id,
    level: "all",
    questionType: "grammar_form",
    stem,
    choices: ["A", "B", "C", "D"],
    passage: null,
    audioId: null,
    imageId: null,
  };
  return { exam, label, question };
}

const FOUR_LIVE_CARDS: ExamCard[] = [
  makeCard("jlpt", "JLPT"),
  makeCard("toeic", "TOEIC"),
  makeCard("itpassport", "IT Passport"),
  makeCard("eiken", "Eiken"),
];

const THREE_LEADING_SAMPLES: HomeSample[] = [
  makeSample("jlpt", "N2-GRA-0001", "JLPT N2", "JLPT-UNIQUE-STEM"),
  makeSample("toeic", "TOEIC-REA-0002", "TOEIC Part 5", "TOEIC-UNIQUE-STEM"),
  makeSample("itpassport", "ITPASS-STR-0001", "IT Passport", "ITPASS-UNIQUE-STEM"),
];

const FOURTH_SAMPLE = makeSample("eiken", "EIKEN-PRE2-REA-0001", "Eiken Pre-2", "EIKEN-UNIQUE-STEM");

function renderHome(samples: HomeSample[], child: ReturnType<typeof createElement>) {
  const provider: ComponentProps<typeof HomeExamProvider> = {
    cards: FOUR_LIVE_CARDS,
    samples,
    children: child,
  };
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "en",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(HomeExamProvider, provider),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("home samples beyond the first three live exams", () => {
  it("caps the static server payload to SAMPLE_EXAMS and loads the fourth live exam on demand without exposing answers", async () => {
    const liveOrder: ExamId[] = ["toeic", "itpassport", "eiken", "jlpt"];
    expect(leadingSampleExams(liveOrder)).toEqual(["toeic", "itpassport", "eiken"]);
    expect(leadingSampleExams(liveOrder)).toHaveLength(SAMPLE_EXAMS);

    expect(needsHomeSample(THREE_LEADING_SAMPLES, {}, "eiken", true)).toBe(true);
    expect(needsHomeSample(THREE_LEADING_SAMPLES, { eiken: FOURTH_SAMPLE }, "eiken", true)).toBe(false);
    expect(activeHomeSample(THREE_LEADING_SAMPLES, { eiken: FOURTH_SAMPLE }, "eiken")).toEqual(FOURTH_SAMPLE);
    expect(visibleHomeSamples(THREE_LEADING_SAMPLES, { eiken: FOURTH_SAMPLE }, "eiken").map(({ exam }) => exam)).toEqual([
      "jlpt",
      "toeic",
      "itpassport",
      "eiken",
    ]);

    const tempRegistry = {
      ...EXAMS,
      eiken: { status: "live" as const, sample: { questionId: "EIKEN-PRE2-REA-0001", label: "Eiken Pre-2" } },
      itpassport: { status: "coming_soon" as const, sample: { questionId: "ITPASS-STR-0001", label: "IT Passport" } },
    };
    const loaded = await loadHomeSample("eiken", tempRegistry, async () => FOURTH_SAMPLE.question);
    expect(loaded).toEqual(FOURTH_SAMPLE);
    expect(loaded && "answer" in loaded.question).toBe(false);
    expect(loaded && "explanation" in loaded.question).toBe(false);
    expect(await loadHomeSample("itpassport", tempRegistry, async () => THREE_LEADING_SAMPLES[2].question)).toBeNull();
  });

  it("does not silently display the first exam sample in HomeQuestion when the fourth live exam is selected", () => {
    const html = renderHome(THREE_LEADING_SAMPLES, createElement(HomeQuestion));
    expect(html).not.toMatch(/aria-pressed="true"[^>]*>JLPT N2<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Eiken<\/button>/);
    expect(html).toMatch(/<div hidden=""><span[^>]*><span>JLPT-UNIQUE-STEM/);
  });

  it("offers the first set instead of an endless placeholder when no sample can be shown", () => {
    const html = renderHome(THREE_LEADING_SAMPLES, createElement(HomeQuestion));
    expect(html).toMatch(new RegExp(`<a [^>]*>${messages.home.start}`));
    expect(html).not.toContain("aria-busy");
    expect(html).not.toContain("space-y-3 py-4");
  });

  it("does not silently display the first exam sample in RetestTrack when the fourth live exam is selected", () => {
    const html = renderHome(THREE_LEADING_SAMPLES, createElement(RetestTrack));
    expect(html).not.toContain("JLPT-UNIQUE-STEM");
    expect(html).not.toContain("JLPT N2");
  });

  it("shows the fourth live exam sample in both HomeQuestion and RetestTrack once loaded", () => {
    const withFourth = [...THREE_LEADING_SAMPLES, FOURTH_SAMPLE];
    const questionHtml = renderHome(withFourth, createElement(HomeQuestion));
    expect(questionHtml).toMatch(/aria-pressed="true"[^>]*>Eiken Pre-2<\/button>/);
    expect(questionHtml).toContain("EIKEN-UNIQUE-STEM");
    const trackHtml = renderHome(withFourth, createElement(RetestTrack));
    expect(trackHtml).toContain("Eiken Pre-2");
    expect(trackHtml).toContain("EIKEN-UNIQUE-STEM");
    expect(trackHtml).not.toContain("JLPT-UNIQUE-STEM");
  });
});
