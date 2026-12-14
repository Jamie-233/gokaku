"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations, type Locale } from "next-intl";
import { useState } from "react";
import { track } from "@/analytics/client";
import { Markup } from "@/components/Markup";
import { ChoiceButton, type ChoiceState } from "@/components/practice/ChoiceButton";
import type { SessionQuestion } from "@/components/practice/types";
import { EXAMS, examOfQuestion } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { useProgress } from "@/practice/useLearner";
import { localizedPath } from "@/seo/site";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import { WasureFace } from "@/components/wasure/WasureFace";

export function TrialQuestion({ question, onAnswered }: { question: SessionQuestion; onAnswered?: () => void }) {
  const exam = EXAMS[examOfQuestion(question.id)];
  const t = useTranslations("play.trial");
  const practice = useTranslations("practice");
  const locale = useLocale();
  const [checking, setChecking] = useState<number | null>(null);
  const [result, setResult] = useState<GradedAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [, recordProgress] = useProgress();

  const choose = async (choice: number) => {
    if (checking !== null || result) return;
    setChecking(choice);
    setFailed(false);
    try {
      const graded = await checkAnswer(question.id, choice, locale, "trial");
      if (!graded) {
        setFailed(true);
        return;
      }
      onAnswered?.();
      setResult(graded);
      track("trial_answered", { exam: exam.id, level: question.level, section: question.section, correct: graded.correct });
      try {
        recordProgress({
          questionId: question.id,
          level: question.level,
          section: question.section,
          correct: graded.correct,
          snapshot: {
            stem: question.stem,
            choices: question.choices,
            answer: graded.answer,
            explanation: graded.explanation,
            explanationLanguage: graded.explanationLanguage,
            passage: null,
          },
        });
      } catch {
        return;
      }
    } catch {
      setFailed(true);
    } finally {
      setChecking(null);
    }
  };

  const stateOf = (number: number): ChoiceState => {
    if (checking !== null) return checking === number ? "checking" : "idle";
    if (!result) return "idle";
    if (number === result.answer) return result.choice === number ? "correct" : "missed";
    if (number === result.choice) return "wrong";
    return "dimmed";
  };

  return (
    <section aria-labelledby="trial-title" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="trial-title" className="text-lg font-extrabold">{t("title")}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{t("body")}</p>
        </div>
        <WasureFace
          key={result ? `${result.correct}` : "idle"}
          mood={result ? (result.correct ? "hungry" : "happy") : "neutral"}
          className={`size-14 shrink-0 origin-bottom ${result ? (result.correct ? "animate-wasure-starve" : "wasure-chomp animate-wasure-gulp") : "animate-wasure-idle"}`}
        />
      </div>
      <Markup text={question.stem} lang={exam.questionLanguage} className="block text-xl leading-loose font-medium" />
      <div className="flex flex-col gap-2.5">
        {question.choices.map((choice, index) => (
          <ChoiceButton
            key={index}
            marker={exam.choiceMarkers[index]}
            text={choice}
            lang={exam.questionLanguage}
            state={stateOf(index + 1)}
            label={practice("choiceLabel", { number: exam.choiceMarkers[index] })}
            disabled={checking !== null || result !== null}
            burstSeed={result?.correct && result.answer === index + 1 ? 1 : null}
            onChoose={() => void choose(index + 1)}
          />
        ))}
      </div>
      {failed && (
        <p role="alert" className="rounded-xl bg-danger-500/15 px-4 py-3 text-sm text-[var(--text-danger)]">
          {practice("error")}
        </p>
      )}
      {result && (
        <div className="flex animate-rise flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
          <p className={`font-bold ${result.correct ? "text-success-600 dark:text-success-500" : "text-amber-700 dark:text-amber-300"}`}>
            {result.correct ? t("correct") : (
              <>
                <span lang="ja" className="me-2">七転び八起き</span>
                {t("wrong", { number: result.answer })}
              </>
            )}
          </p>
          <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
            <Markup text={result.explanation} lang={result.explanationLanguage} />
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={`/login?next=${encodeURIComponent(localizedPath(locale as Locale, `/jlpt/${question.level}`))}`}
              className="pressable pop inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-500 font-bold text-white"
            >
              {t("cta")}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href={`/jlpt/${question.level}/practice/${question.section.toLowerCase()}`} className="pressable pop inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]">
              {t("moreLevel", { level: question.level.toUpperCase() })}
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
