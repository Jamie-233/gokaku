import { Headphones } from "lucide-react";
import { useTranslations } from "next-intl";
import { isAudioOnlyStem } from "@/content/audioOnlyStem";
import { parseQuestionType } from "@/content/questionTypes";
import { Markup } from "./Markup";

type QuestionStemProps = {
  stem: string;
  questionType?: string | null;
  lang: string;
  className?: string;
};

export function QuestionStem({ stem, questionType, lang, className }: QuestionStemProps) {
  const t = useTranslations("practice");
  if (!isAudioOnlyStem(stem)) return <Markup text={stem} lang={lang} className={className} />;
  const type = questionType ? parseQuestionType(questionType) : null;
  return (
    <span className="flex items-center gap-2 text-base leading-relaxed font-semibold text-[var(--text-secondary)]">
      <Headphones className="size-4 shrink-0 text-brand-500" aria-hidden />
      <span>{type ? t("audioOnlyTyped", { type: t(`types.${type}`) }) : t("audioOnly")}</span>
    </span>
  );
}
