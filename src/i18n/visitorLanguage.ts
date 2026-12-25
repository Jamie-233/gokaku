import { DEFAULT_LANGUAGE, LANGUAGE_CODES, LANGUAGES, isLanguageCode, type LanguageCode } from "./languages.ts";

export const LANGUAGE_CHOICE_COOKIE = "gk_lang";
export const LANGUAGE_CHOICE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

function primarySubtag(tag: string): string {
  return tag.split("-")[0].toLowerCase();
}

function languageOfTag(tag: string): LanguageCode | undefined {
  return (
    LANGUAGE_CODES.find((code) => code.toLowerCase() === tag.toLowerCase()) ??
    LANGUAGE_CODES.find((code) => primarySubtag(code) === primarySubtag(tag))
  );
}

export function acceptedLanguages(header: string | null): LanguageCode[] {
  const ranked = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.split(";").map((piece) => piece.trim());
      const quality = params.map((param) => /^q=([\d.]+)$/i.exec(param)?.[1]).find((value) => value !== undefined);
      return { code: languageOfTag(tag), quality: Number(quality ?? 1) };
    })
    .filter(({ quality }) => quality > 0)
    .sort((a, b) => b.quality - a.quality);
  return [...new Set(ranked.flatMap(({ code }) => code ?? []))];
}

export function visitorLanguage(chosen: string | undefined, acceptLanguage: string | null): LanguageCode {
  if (chosen && isLanguageCode(chosen)) return chosen;
  const accepted = acceptedLanguages(acceptLanguage);
  return accepted.find((code) => LANGUAGES[code].preferredWhenListed) ?? accepted[0] ?? DEFAULT_LANGUAGE;
}

export function languageChoiceCookie(language: LanguageCode): string {
  return `${LANGUAGE_CHOICE_COOKIE}=${language}; path=/; max-age=${LANGUAGE_CHOICE_MAX_AGE_SECONDS}; samesite=lax`;
}

export function languageOfSegment(segment: string): LanguageCode | undefined {
  return LANGUAGE_CODES.find((code) => code.toLowerCase() === segment.toLowerCase());
}
