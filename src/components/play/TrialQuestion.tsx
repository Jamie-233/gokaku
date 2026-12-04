"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Markup } from "@/components/Markup";
import { ChoiceButton, type ChoiceState } from "@/components/practice/ChoiceButton";
import type { SessionQuestion } from "@/components/practice/types";
import { Link } from "@/i18n/navigation";
import { useProgress } from "@/practice/useLearner";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import { Daruma } from "./Daruma";

export function TrialQuestion({ question }: { question: SessionQuestion }) {
  const t = useTranslations("play.trial");
  const practice = useTranslations("practice");
  const locale = useLocale();
  const [checking, setChecking] = useState<number | null>(null);
  const [result, setResult] = useState<GradedAnswer | null>(null);
  const [progress] = useProgress();

  const choose = async (choice: number) => {
    if (checking !== null || result) return;
    setChecking(choice);
    const graded = await checkAnswer(question.id, choice, locale);
    setChecking(null);
    setResult(graded);
  };

  const stateOf = (number: number): ChoiceState => {
    if (checking !== null) return checking === number ? "checking" : "idle";
    if (!result) return "idle";
    if (number === result.answer) return result.choice === number ? "correct" : "missed";
    if (number === result.choice) return "wrong";
    return "dimmed";
  };

  if (!result && Object.keys(progress.days).length > 0) return null;

  return (
    <section aria-labelledby="trial-title" className="card flex flex-col gap-4 p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="trial-title" className="text-xl font-extrabold">{t("title")}</h2>
          <p className="text-sm text-ink-500 dark:text-ink-400">{t("body")}</p>
        </div>
        <Daruma
          key={result ? `${result.correct}` : "idle"}
          leftEye
          rightEye={result?.correct === true}
          glow={0}
          happy={result?.correct === true}
          className={`size-16 shrink-0 origin-bottom ${result ? (result.correct ? "animate-hop" : "animate-wobble") : ""}`}
        />
      </div>
      <Markup text={question.stem} className="block text-xl leading-loose font-medium" />
      <div className="flex flex-col gap-3">
        {question.choices.map((choice, index) => (
          <ChoiceButton
            key={index}
            number={index + 1}
            text={choice}
            state={stateOf(index + 1)}
            label={practice("choiceLabel", { number: index + 1 })}
            disabled={checking !== null || result !== null}
            burstSeed={result?.correct && result.answer === index + 1 ? 1 : null}
            onChoose={() => void choose(index + 1)}
          />
        ))}
      </div>
      {result && (
        <div className="flex animate-rise flex-col gap-3">
          <p className={`font-semibold ${result.correct ? "text-success-600" : "text-amber-700"}`}>
            {result.correct ? t("correct") : (
              <>
                <span lang="ja" className="me-2">七転び八起き</span>
                {t("wrong", { number: result.answer })}
              </>
            )}
          </p>
          <p className="text-[15px] leading-relaxed text-ink-700 dark:text-ink-200">
            <Markup text={result.explanation} lang={result.explanationLanguage} />
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/account" className="pressable pop inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-stamp-600 font-semibold text-white hover:bg-stamp-500">
              {t("cta")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link href={`/jlpt/${question.level}/practice/${question.section.toLowerCase()}`} className="pressable pop inline-flex h-12 flex-1 items-center justify-center rounded-2xl bg-white font-bold hover:bg-pop-yellow">
              {t("more")}
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
