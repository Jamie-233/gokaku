import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { FaqItem } from "@/components/Faq";
import type { OfficialSource } from "@/domain/examScoring";
import { LEVELS, type Level } from "@/domain/jlpt";
import { EXAM_STRUCTURE, EXAM_STRUCTURE_SOURCE, totalMinutes } from "@/domain/jlptExam";
import {
  JLPT_2026_SESSIONS,
  JLPT_OFFICIAL_SOURCES,
  formatJstDate,
  upcomingJlptSessions,
  type JlptSessionSchedule,
} from "@/domain/jlptSchedule";
import { SCORING_RULES } from "@/domain/jlptScore";
import { LANGUAGES } from "@/i18n/languages";

const JEES_TEST_PAPERS_SOURCE: OfficialSource = {
  title: "JEES: 日本語能力試験 試験問題FAQ",
  url: "https://info.jees-jlpt.jp/faq/test_papers.html",
};

const JEES_RESULTS_SOURCE: OfficialSource = {
  title: "JEES: 日本語能力試験 試験結果FAQ",
  url: "https://info.jees-jlpt.jp/faq/results.html",
};

const JEES_2026_GUIDE_SOURCE: OfficialSource = {
  title: "JEES: 2026年第2回 日本語能力試験 受験案内 (PDF)",
  url: "https://info.jees-jlpt.jp/wp-content/uploads/2026/08/b92865887d388bbca695d63db085a843.pdf",
};

function partMinutesText(level: Level): string {
  return EXAM_STRUCTURE[level].map((part) => part.minutes).join(" + ");
}

export async function jlptOverviewFaq(locale: Locale): Promise<FaqItem[]> {
  const t = await getTranslations({ locale, namespace: "faq" });
  return [
    {
      question: t("jlptLevelsQ"),
      answer: t("jlptLevelsA"),
      sources: [JEES_TEST_PAPERS_SOURCE],
    },
    {
      question: t("jlptDurationQ"),
      answer: t("jlptDurationA", {
        n1Total: totalMinutes("n1"),
        n1Parts: partMinutesText("n1"),
        n2Total: totalMinutes("n2"),
        n2Parts: partMinutesText("n2"),
        n3Total: totalMinutes("n3"),
        n3Parts: partMinutesText("n3"),
        n4Total: totalMinutes("n4"),
        n4Parts: partMinutesText("n4"),
        n5Total: totalMinutes("n5"),
        n5Parts: partMinutesText("n5"),
      }),
      sources: [EXAM_STRUCTURE_SOURCE],
    },
  ];
}

export async function scheduleFaq(locale: Locale): Promise<FaqItem[]> {
  const t = await getTranslations({ locale, namespace: "faq" });
  const list = listFormatter(locale);
  const dateLocale = LANGUAGES[locale].hreflang;
  const dates = list(JLPT_2026_SESSIONS.map((session) => formatJstDate(session.examDateIso, dateLocale)));
  return [
    {
      question: t("scheduleFrequencyQ"),
      answer: t("scheduleFrequencyA", { dates }),
      sources: [EXAM_STRUCTURE_SOURCE],
    },
    {
      question: t("scheduleMultiLevelQ"),
      answer: t("scheduleMultiLevelA"),
      sources: [JEES_2026_GUIDE_SOURCE],
    },
  ];
}

function listFormatter(locale: Locale) {
  const format = new Intl.ListFormat(LANGUAGES[locale].hreflang, { type: "conjunction" });
  return (items: string[]) => format.format(items);
}

export async function levelFaq(locale: Locale, level: Level, now: Date = new Date()): Promise<FaqItem[]> {
  const t = await getTranslations({ locale, namespace: "faq" });
  const parts = await getTranslations({ locale, namespace: "level.examParts" });
  const categories = await getTranslations({ locale, namespace: "mock.result.categories" });
  const list = listFormatter(locale);
  const dateLocale = LANGUAGES[locale].hreflang;
  const name = level.toUpperCase();
  const rule = SCORING_RULES[level];
  const structure = EXAM_STRUCTURE[level];
  const upcoming = upcomingJlptSessions(now.getTime());
  const examDates = (sessions: readonly JlptSessionSchedule[]) =>
    list(sessions.map((session) => formatJstDate(session.examDateIso, dateLocale)));

  return [
    {
      question: t("levelDatesQ", { level: name }),
      answer:
        upcoming.length > 0
          ? t("levelDatesA", { dates: examDates(upcoming) })
          : t("levelDatesFinishedA", {
              dates: examDates(JLPT_2026_SESSIONS),
              site: new URL(JLPT_OFFICIAL_SOURCES.jees).host,
            }),
    },
    {
      question: t("levelTimeQ", { level: name }),
      answer: t("levelTimeA", {
        minutes: totalMinutes(level),
        count: structure.length,
        parts: list(structure.map((part) => t("partTime", { part: parts(part.key), minutes: part.minutes }))),
      }),
    },
    {
      question: t("levelPassQ", { level: name }),
      answer: t("levelPassA", {
        mark: rule.totalPassMark,
        max: rule.totalMax,
        sections: list(
          rule.categories.map((category) =>
            t("sectionMark", { name: categories(category.key), mark: category.passMark, max: category.maxScore }),
          ),
        ),
      }),
    },
    { question: t("levelFreeQ", { level: name }), answer: t("levelFreeA") },
  ];
}

export async function scoringFaq(locale: Locale): Promise<FaqItem[]> {
  const t = await getTranslations({ locale, namespace: "faq" });
  const list = listFormatter(locale);
  return [
    { question: t("scoringScaleQ"), answer: t("scoringScaleA") },
    { question: t("scoringSectionalQ"), answer: t("scoringSectionalA") },
    {
      question: t("scoringMarksQ"),
      answer: t("scoringMarksA", {
        marks: list(
          LEVELS.toReversed().map((level) =>
            t("levelMark", { level: level.toUpperCase(), mark: SCORING_RULES[level].totalPassMark }),
          ),
        ),
      }),
    },
    { question: t("scoringScaledQ"), answer: t("scoringScaledA") },
    { question: t("scoringExpiryQ"), answer: t("scoringExpiryA"), sources: [JEES_RESULTS_SOURCE] },
  ];
}

export async function vocabFaq(locale: Locale, level: Level): Promise<FaqItem[]> {
  const [t, categories] = await Promise.all([
    getTranslations({ locale, namespace: "faq" }),
    getTranslations({ locale, namespace: "mock.result.categories" }),
  ]);
  const name = level.toUpperCase();
  const rule = SCORING_RULES[level];
  const category = rule.categories[0];

  return [
    { question: t("vocabScopeQ", { level: name }), answer: t("vocabScopeA", { level: name }) },
    { question: t("vocabStudyQ", { level: name }), answer: t("vocabStudyA", { level: name }) },
    {
      question: t("vocabScoreQ", { level: name }),
      answer: t("vocabScoreA", {
        level: name,
        section: categories(category.key),
        sectionMark: category.passMark,
        sectionMax: category.maxScore,
        totalMark: rule.totalPassMark,
        totalMax: rule.totalMax,
      }),
    },
    { question: t("vocabFreeQ", { level: name }), answer: t("vocabFreeA", { level: name }) },
  ];
}

export async function grammarFaq(locale: Locale, level: Level): Promise<FaqItem[]> {
  const [t, categories] = await Promise.all([
    getTranslations({ locale, namespace: "faq" }),
    getTranslations({ locale, namespace: "mock.result.categories" }),
  ]);
  const name = level.toUpperCase();
  const rule = SCORING_RULES[level];
  const category = rule.categories[0];

  return [
    { question: t("grammarScopeQ", { level: name }), answer: t("grammarScopeA", { level: name }) },
    { question: t("grammarStudyQ", { level: name }), answer: t("grammarStudyA", { level: name }) },
    {
      question: t("grammarScoreQ", { level: name }),
      answer: t("grammarScoreA", {
        level: name,
        section: categories(category.key),
        sectionMark: category.passMark,
        sectionMax: category.maxScore,
        totalMark: rule.totalPassMark,
        totalMax: rule.totalMax,
      }),
    },
    { question: t("grammarFreeQ", { level: name }), answer: t("grammarFreeA", { level: name }) },
  ];
}
