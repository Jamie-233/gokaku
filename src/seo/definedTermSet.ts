import type { Locale } from "next-intl";
import type { Level } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { absoluteUrl } from "@/seo/site";
import { pickLocalizedText, type GrammarEntry, type VocabEntry } from "@/study/model";

export const DEFINED_TERM_LIMIT = 20;

type DefinedTermItem = {
  "@type": "DefinedTerm";
  name: string;
  description: string;
};

export type DefinedTermSetData = {
  "@type": "DefinedTermSet";
  name: string;
  description: string;
  url: string;
  inLanguage: string;
  hasDefinedTerm: DefinedTermItem[];
};

export function vocabDefinedTermSet({
  locale,
  level,
  name,
  description,
  entries,
}: {
  locale: Locale;
  level: Level;
  name: string;
  description: string;
  entries: readonly VocabEntry[];
}): DefinedTermSetData {
  return {
    "@type": "DefinedTermSet",
    name,
    description,
    url: absoluteUrl(locale, `/jlpt/${level}/vocab`),
    inLanguage: LANGUAGES[locale].hreflang,
    hasDefinedTerm: entries.slice(0, DEFINED_TERM_LIMIT).map((entry) => {
      const meaning = pickLocalizedText(entry.meaning, locale);
      const displayName =
        entry.reading && entry.reading !== entry.word ? `${entry.word} (${entry.reading})` : entry.word;
      return {
        "@type": "DefinedTerm",
        name: displayName,
        description: meaning || entry.reading || entry.word,
      };
    }),
  };
}

export function grammarDefinedTermSet({
  locale,
  level,
  name,
  description,
  entries,
}: {
  locale: Locale;
  level: Level;
  name: string;
  description: string;
  entries: readonly GrammarEntry[];
}): DefinedTermSetData {
  return {
    "@type": "DefinedTermSet",
    name,
    description,
    url: absoluteUrl(locale, `/jlpt/${level}/grammar`),
    inLanguage: LANGUAGES[locale].hreflang,
    hasDefinedTerm: entries.slice(0, DEFINED_TERM_LIMIT).map((entry) => {
      const meaning = pickLocalizedText(entry.meaning, locale);
      const detail = entry.connection && meaning ? `${entry.connection} — ${meaning}` : meaning || entry.connection;
      return {
        "@type": "DefinedTerm",
        name: entry.pattern,
        description: detail || entry.pattern,
      };
    }),
  };
}
