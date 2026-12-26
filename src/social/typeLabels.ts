import type { QuestionType } from "../content/questionTypes.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import en from "../../messages/en.json" with { type: "json" };
import ja from "../../messages/ja.json" with { type: "json" };
import vi from "../../messages/vi.json" with { type: "json" };
import zh from "../../messages/zh.json" with { type: "json" };

export const TYPE_LABELS: Readonly<Record<LanguageCode, Record<QuestionType, string>>> = {
  en: en.practice.types,
  ja: ja.practice.types,
  zh: zh.practice.types,
  vi: vi.practice.types,
};
