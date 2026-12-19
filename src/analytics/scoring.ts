import type { Level, Section } from "@/domain/jlpt";
import { DEFAULT_LANGUAGE, isLanguageCode, type LanguageCode } from "@/i18n/languages";
import { track } from "./client";

const SCORING_PATH = "/jlpt/scoring";
const CAMPAIGN_CONTENTS = ["question", "comparison"] as const;
const UNTAGGED = "untagged";

type ScoringEntry = {
  entry_page: "jlpt_scoring";
  entry_source: "x" | typeof UNTAGGED;
  entry_medium: "organic_social" | typeof UNTAGGED;
  entry_campaign: "jlpt_scoring_01" | typeof UNTAGGED;
  entry_content: (typeof CAMPAIGN_CONTENTS)[number] | typeof UNTAGGED;
};

export type ScoringPracticeTarget = { locale: LanguageCode; level: Level; section: Section };
export type ScoringPracticeContext = ScoringEntry & Pick<ScoringPracticeTarget, "level" | "section">;

export function parseScoringEntry(search: string): ScoringEntry {
  const params = new URLSearchParams(search);
  const matches = (name: string, expected: string) => {
    const values = params.getAll(name);
    return values.length === 1 && values[0] === expected;
  };
  const content = CAMPAIGN_CONTENTS.find((candidate) => matches("utm_content", candidate));
  if (
    content &&
    matches("utm_source", "x") &&
    matches("utm_medium", "organic_social") &&
    matches("utm_campaign", "jlpt_scoring_01")
  ) {
    return {
      entry_page: "jlpt_scoring",
      entry_source: "x",
      entry_medium: "organic_social",
      entry_campaign: "jlpt_scoring_01",
      entry_content: content,
    };
  }
  return {
    entry_page: "jlpt_scoring",
    entry_source: UNTAGGED,
    entry_medium: UNTAGGED,
    entry_campaign: UNTAGGED,
    entry_content: UNTAGGED,
  };
}

function splitLocale(pathname: string): { locale: LanguageCode; path: string } {
  const [first = "", ...rest] = pathname.split("/").filter(Boolean);
  return isLanguageCode(first)
    ? { locale: first, path: `/${rest.join("/")}` }
    : { locale: DEFAULT_LANGUAGE, path: `/${[first, ...rest].join("/")}` };
}

export function createScoringFunnel(emit = track) {
  let currentRoute: string | null = null;
  let scoringPage: { locale: LanguageCode; entry: ScoringEntry } | null = null;
  let clicked: { route: string; context: ScoringPracticeContext } | null = null;
  let arrived: ScoringPracticeContext | null = null;

  return {
    observeLocation(pathname: string, search: string): void {
      const { locale, path } = splitLocale(pathname);
      const route = `/${locale}${path}`;
      if (route === currentRoute) return;
      currentRoute = route;
      arrived = clicked?.route === route ? clicked.context : null;
      clicked = null;
      scoringPage = path === SCORING_PATH ? { locale, entry: parseScoringEntry(search) } : null;
      if (scoringPage) emit("scoring_page_viewed", { exam: "jlpt", locale, ...scoringPage.entry });
    },
    recordPracticeClick({ locale, level, section }: ScoringPracticeTarget): void {
      if (scoringPage?.locale !== locale) return;
      const route = `/${locale}/jlpt/${level}/practice/${section.toLowerCase()}`;
      if (clicked?.route === route) return;
      clicked = { route, context: { level, section, ...scoringPage.entry } };
      emit("scoring_practice_clicked", { exam: "jlpt", locale, ...clicked.context });
    },
    takePracticeContext(): ScoringPracticeContext | null {
      const context = arrived;
      arrived = null;
      return context;
    },
  };
}

const scoringFunnel = createScoringFunnel();

export const observeScoringLocation = scoringFunnel.observeLocation;
export const recordScoringPracticeClick = scoringFunnel.recordPracticeClick;
export const takeScoringPracticeContext = scoringFunnel.takePracticeContext;
