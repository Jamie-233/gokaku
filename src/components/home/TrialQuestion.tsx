"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { track } from "@/analytics/client";
import { Markup } from "@/components/Markup";
import { ChoiceButton, type ChoiceState } from "@/components/practice/ChoiceButton";
import { EXAMS, examOfQuestion } from "@/domain/exams";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { useLocalOwner } from "@/practice/localRecords";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer, PracticeQuestion } from "@/server/practiceContent";

export function TrialQuestion({ question, tag, practiceHref }: { question: PracticeQuestion; tag: string; practiceHref: string }) {
  const t = useTranslations("home");
  const practice = useTranslations("practice");
  const locale = useLocale();
  const owner = useLocalOwner();
  const exam = examOfQuestion(question.id);
  const { choiceMarkers: markers, questionLanguage } = EXAMS[exam];
  const [checking, setChecking] = useState<number | null>(null);
  const [result, setResult] = useState<GradedAnswer | null>(null);
  const [failed, setFailed] = useState(false);

  const answer = async (choice: number) => {
    if (checking !== null || result) return;
    setFailed(false);
    setChecking(choice);
    const graded = await checkAnswer(question.id, choice, locale, "trial", owner).catch(() => null);
    setChecking(null);
    if (!graded) return setFailed(true);
    setResult(graded);
    track("home_trial_answered", { exam, correct: graded.correct, locale });
  };

  const stateOf = (number: number): ChoiceState => {
    if (checking !== null) return checking === number ? "checking" : "idle";
    if (!result) return "idle";
    if (number === result.answer) return result.choice === number ? "correct" : "missed";
    return number === result.choice ? "wrong" : "dimmed";
  };

  return (
    <div className="guide-panel flex w-full min-w-0 flex-col gap-4 rounded-3xl p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3 text-sm font-bold text-[var(--text-secondary)]">
        <span>{tag}</span>
        <span className="rounded-full bg-[var(--field)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--field-text)]">{t("trialTag")}</span>
      </div>
      <Markup text={question.stem} lang={questionLanguage} className="block text-xl leading-relaxed font-medium" />
      <div className="flex flex-col gap-2.5">
        {question.choices.map((choice, index) => {
          const number = index + 1;
          const state = stateOf(number);
          return (
            <ChoiceButton
              key={number}
              marker={markers[index]}
              text={choice}
              lang={questionLanguage}
              state={state}
              label={practice("choiceLabel", { number: markers[index] })}
              tag={state === "wrong" ? practice("yourAnswer") : state === "correct" || state === "missed" ? practice("rightTag") : undefined}
              disabled={checking !== null || result !== null}
              burstSeed={null}
              onChoose={() => void answer(number)}
            />
          );
        })}
      </div>
      <div role="status" className="flex flex-col gap-3">
        {failed && <p className="text-sm font-bold text-[var(--text-danger)]">{practice("error")}</p>}
        {result && (
          <>
            <p className={`text-lg font-extrabold ${result.correct ? "text-success-600 dark:text-success-500" : "text-[var(--text-danger)]"}`}>
              {result.correct ? practice("correctTitle") : practice("wrongTitle", { number: markers[result.answer - 1] })}
            </p>
            <div lang={LANGUAGES[result.explanationLanguage].hreflang} className="rounded-2xl bg-[var(--sheet-correct)] px-4 py-3 leading-relaxed">
              <Markup text={result.explanation} lang={result.explanationLanguage} />
            </div>
            {result.optionNotes && (
              <div className="rounded-2xl border border-[var(--border-subtle)] px-4 py-3">
                <p className="text-sm font-extrabold">{practice("otherOptions")}</p>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm leading-relaxed">
                  {Object.entries(result.optionNotes)
                    .sort(([a], [b]) => Number(a) - Number(b))
                    .map(([number, note]) => (
                      <Fragment key={number}>
                        <dt className="font-extrabold text-[var(--text-secondary)]">{markers[Number(number) - 1]}</dt>
                        <dd className="m-0"><Markup text={note} lang={result.explanationLanguage} /></dd>
                      </Fragment>
                    ))}
                </dl>
              </div>
            )}
            <Link href={practiceHref} className="pressable pop inline-flex min-h-13 items-center justify-center gap-2 self-start rounded-full bg-brand-600 px-6 font-bold text-white">
              {t("trialMore")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </>
        )}
        {!result && !failed && <p className="text-sm text-[var(--text-secondary)]">{t("trialHint")}</p>}
      </div>
    </div>
  );
}
