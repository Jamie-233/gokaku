export type Language = {
  nativeName: string;
  hreflang: string;
  openGraphLocale: string;
  explanationRequired: boolean;
  preferredWhenListed: boolean;
};

export const LANGUAGES = {
  en: { nativeName: "English", hreflang: "en", openGraphLocale: "en_US", explanationRequired: true, preferredWhenListed: false },
  ja: { nativeName: "日本語", hreflang: "ja", openGraphLocale: "ja_JP", explanationRequired: false, preferredWhenListed: false },
  zh: { nativeName: "中文", hreflang: "zh-Hans", openGraphLocale: "zh_CN", explanationRequired: true, preferredWhenListed: true },
  vi: { nativeName: "Tiếng Việt", hreflang: "vi", openGraphLocale: "vi_VN", explanationRequired: true, preferredWhenListed: true },
} as const satisfies Record<string, Language>;

export type LanguageCode = keyof typeof LANGUAGES;

export const LANGUAGE_CODES = Object.keys(LANGUAGES) as LanguageCode[];

export const DEFAULT_LANGUAGE: LanguageCode = "en";

export const EXPLANATION_FALLBACK: LanguageCode = "en";

export const REQUIRED_EXPLANATION_LANGUAGES = LANGUAGE_CODES.filter((code) => LANGUAGES[code].explanationRequired);

export function isLanguageCode(value: string): value is LanguageCode {
  return Object.hasOwn(LANGUAGES, value);
}

export type Explanations = Partial<Record<LanguageCode, string>>;

export function pickExplanation(explanations: Explanations, wanted: LanguageCode): { language: LanguageCode; text: string } | null {
  for (const language of [wanted, EXPLANATION_FALLBACK, ...LANGUAGE_CODES]) {
    const text = explanations[language];
    if (text) return { language, text };
  }
  return null;
}

export function languageOfPath(path: string): LanguageCode {
  const first = path.split(/[/?#]/)[1] ?? "";
  return isLanguageCode(first) ? first : DEFAULT_LANGUAGE;
}
