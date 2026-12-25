import { LANGUAGE_CODES, type LanguageCode } from "../../i18n/languages.ts";

export type MunchEdition = { id: string; language: LanguageCode; showsDomain: boolean };

export const MUNCH_EDITIONS: readonly MunchEdition[] = [
  ...LANGUAGE_CODES.map((language) => ({ id: language, language, showsDomain: true })),
  { id: "zh-plain", language: "zh", showsDomain: false },
];

export function parseMunchEdition(id: string | null | undefined): MunchEdition | null {
  return MUNCH_EDITIONS.find((edition) => edition.id === id) ?? null;
}
