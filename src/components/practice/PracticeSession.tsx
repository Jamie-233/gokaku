"use client";

import { ArrowRight, Flame, Sparkles, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { FuriganaIcon } from "@/components/FuriganaIcon";
import { Hanko } from "@/components/Hanko";
import { Markup } from "@/components/Markup";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { stampOmikuji } from "@/practice/play";
import { REVIVAL_XP, xpFor } from "@/practice/progress";
import { updateProgress, useFurigana, useProgress } from "@/practice/useLearner";
import { initialSession, sessionReducer, type AnswerResult } from "@/practice/session";
import { checkAnswer } from "@/server/practiceActions";
import { AudioPlayer } from "./AudioPlayer";
import { ChoiceButton, type ChoiceState } from "./ChoiceButton";
import { SessionResults } from "./SessionResults";
import type { SessionQuestion } from "./types";

type PracticeSessionProps = {
  questions: SessionQuestion[];
  exitHref: string;
  lockedCount: number;
  omikuji?: boolean;
};

function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length];
}

async function grade(question: SessionQuestion, choice: number, locale: string): Promise<AnswerResult | null> {
  if (question.known) {
    return { questionId: question.id, choice, correct: choice === question.known.answer, ...question.known };
  }
  return checkAnswer(question.id, choice, locale);
}

export function PracticeSession({ questions: initialQuestions, exitHref, lockedCount, omikuji = false }: PracticeSessionProps) {
  const t = useTranslations("practice");
  const sections = useTranslations("sections");
  const play = useTranslations("play");
  const cheers = useTranslations("cheers");
  const locale = useLocale();
  const [questions, setQuestions] = useState(initialQuestions);
  const [state, dispatch] = useReducer(sessionReducer, initialSession);
  const [failed, setFailed] = useState(false);
  const [furiganaVisible, setFuriganaVisible] = useFurigana();
  const [progress, recordProgress] = useProgress();
  const [gained, setGained] = useState(0);

  const question = state.status === "finished" ? null : questions[state.index];
  const answeredCount = state.results.length;

  const choose = useCallback(
    async (choice: number) => {
      if (!question || state.status !== "answering") return;
      setFailed(false);
      dispatch({ type: "choose", choice });
      const result = await grade(question, choice, locale);
      if (!result) {
        setFailed(true);
        dispatch({ type: "failed" });
        return;
      }
      dispatch({ type: "resolved", result });
      const answered = {
        questionId: question.id,
        level: question.level,
        section: question.section,
        correct: result.correct,
        snapshot: {
          stem: question.stem,
          choices: question.choices,
          answer: result.answer,
          explanation: result.explanation,
          explanationLanguage: result.explanationLanguage,
          passage: question.passage,
        },
      };
      setGained(xpFor(progress, answered));
      recordProgress(answered);
    },
    [question, state.status, locale, recordProgress, progress],
  );

  const finished = state.status === "finished";
  useEffect(() => {
    if (finished && omikuji) updateProgress(stampOmikuji);
  }, [finished, omikuji]);

  const next = useCallback(() => dispatch({ type: "next", total: questions.length }), [questions.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (state.status === "answering" && question && /^[1-4]$/.test(event.key)) {
        const choice = Number(event.key);
        if (choice <= question.choices.length) void choose(choice);
      } else if (state.status === "revealed" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.status, question, choose, next]);

  const restart = useCallback(
    (onlyWrong: boolean) => {
      if (onlyWrong) {
        const wrongIds = new Set(state.results.filter((result) => !result.correct).map((result) => result.questionId));
        setQuestions(questions.filter((candidate) => wrongIds.has(candidate.id)));
      } else {
        setQuestions(initialQuestions);
      }
      dispatch({ type: "restart" });
    },
    [state.results, questions, initialQuestions],
  );

  const cheer = useMemo(() => {
    if (state.status !== "revealed") return null;
    const seed = state.index + state.results.length;
    if (state.result.correct) {
      return state.streak >= 3 ? cheers("streak", { count: state.streak }) : pick(cheers.raw("correct") as string[], seed);
    }
    return pick(cheers.raw("wrong") as string[], seed);
  }, [state, cheers]);

  if (state.status === "finished") {
    return (
      <div className="flex flex-col gap-6">
        {omikuji && (
          <div className="card mx-auto flex w-full max-w-2xl animate-rise items-center gap-4 p-4">
            <span className="grid size-16 shrink-0 rotate-[-12deg] animate-slam place-items-center rounded-full border-4 border-stamp-600 font-serif text-3xl font-bold text-stamp-600">
              合
            </span>
            <span className="font-semibold">{play("omikuji.stamped")}</span>
          </div>
        )}
        <SessionResults
        results={state.results}
        bestStreak={state.bestStreak}
        lockedCount={lockedCount}
        exitHref={exitHref}
        onRestart={restart}
        />
      </div>
    );
  }
  if (!question) return null;

  const choiceState = (number: number): ChoiceState => {
    if (state.status === "checking") return state.choice === number ? "checking" : "idle";
    if (state.status !== "revealed") return "idle";
    if (number === state.result.answer) return state.result.choice === number ? "correct" : "missed";
    if (number === state.result.choice) return "wrong";
    return "dimmed";
  };

  return (
    <div className={`mx-auto flex w-full max-w-2xl flex-col gap-5 ${furiganaVisible ? "" : "furigana-hidden"}`}>
      <div className="flex items-center gap-3">
        <Link
          href={exitHref}
          aria-label={t("close")}
          title={t("close")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100 dark:hover:bg-white/5"
        >
          <X className="size-5" aria-hidden />
        </Link>
        <div
          role="progressbar"
          aria-label={t("progress", { current: answeredCount, total: questions.length })}
          aria-valuemin={0}
          aria-valuemax={questions.length}
          aria-valuenow={answeredCount}
          className="h-3.5 flex-1 overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)]"
        >
          <div
            className="h-full bg-brand-500 transition-[width] duration-500 ease-out"
            style={{ width: `${(answeredCount / questions.length) * 100}%` }}
          />
        </div>
        <span className="shrink-0 text-xs font-bold tabular-nums text-[var(--text-muted)]">
          {Math.min(state.index + 1, questions.length)}/{questions.length}
        </span>
        <span
          aria-label={t("streak", { count: state.streak })}
          title={t("streak", { count: state.streak })}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold tabular-nums transition-all ${
            state.streak >= 2 ? "scale-100 bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" : "scale-90 text-ink-300 dark:text-ink-600"
          }`}
        >
          <Flame className="size-4" aria-hidden />
          {state.streak}
        </span>
        <button
          type="button"
          onClick={() => setFuriganaVisible(!furiganaVisible)}
          aria-pressed={furiganaVisible}
          aria-label={furiganaVisible ? t("furiganaHide") : t("furiganaShow")}
          title={furiganaVisible ? t("furiganaHide") : t("furiganaShow")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100 dark:hover:bg-white/5"
        >
          <FuriganaIcon visible={furiganaVisible} />
        </button>
      </div>

      <div key={question.id} className="flex animate-rise flex-col gap-5">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-muted)]">
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 uppercase text-[var(--text-primary)]">
            {question.level}
          </span>
          <span>{sections(`${question.section}.name`)}</span>
        </div>
        {question.passage && (
          <details open className="card group p-4">
            <summary className="cursor-pointer list-none text-sm font-semibold text-ink-500 dark:text-ink-400">{t("passage")}</summary>
            <Markup text={question.passage} className="mt-3 block text-lg leading-loose" />
          </details>
        )}
        {question.readingAudioId && <AudioPlayer audioId={question.readingAudioId} variant="reading" />}
        {question.audioId && <AudioPlayer audioId={question.audioId} audioScript={question.audioScript} />}
        {question.stem && <Markup text={question.stem} className="block text-xl leading-loose font-medium sm:text-2xl" />}
        <div className="flex flex-col gap-3">
          {question.choices.map((choice, index) => {
            const number = index + 1;
            const choiceStateValue = choiceState(number);
            return (
              <ChoiceButton
                key={number}
                number={number}
                text={choice}
                state={choiceStateValue}
                label={t("choiceLabel", { number })}
                disabled={state.status !== "answering"}
                burstSeed={choiceStateValue === "correct" ? state.results.length : null}
                onChoose={() => void choose(number)}
              />
            );
          })}
        </div>
        {failed && (
          <p role="alert" className="rounded-xl bg-danger-50 px-4 py-3 text-sm text-danger-600 dark:bg-danger-500/15">
            {t("error")}
          </p>
        )}
      </div>

      {state.status === "revealed" && (
        <div className="fixed inset-x-0 bottom-0 z-50 animate-sheet md:static md:z-auto">
          <div
            className={`mx-auto max-w-2xl rounded-t-3xl border-[length:var(--card-border-width)] border-b-0 border-[var(--border-strong)] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:rounded-3xl md:border-b-[length:var(--card-border-width)] md:pb-5 md:shadow-[var(--card-shadow)] ${
              state.result.correct ? "bg-[var(--sheet-correct)]" : "bg-[var(--sheet-wrong)]"
            }`}
          >
            <div className="flex items-start gap-3">
              <Hanko
                mood={state.result.correct ? (state.streak >= 3 ? "cheer" : "happy") : "neutral"}
                className={`size-14 shrink-0 origin-bottom ${state.result.correct ? "animate-hop" : "animate-wobble"}`}
              />
              <div className="min-w-0 flex-1" role="status">
                <p lang="ja" className={`text-xl font-extrabold ${state.result.correct ? "text-success-600" : "text-amber-700"}`}>
                  {state.result.correct ? cheer : play("revival.title")}
                </p>
                <p className="text-sm font-medium text-ink-600 dark:text-ink-300">
                  {state.result.correct ? t("correctTitle") : t("wrongTitle", { number: state.result.answer })}
                </p>
                {!state.result.correct && <p className="text-sm text-ink-600 dark:text-ink-300">{play("revival.body")}</p>}
              </div>
              {state.result.correct && gained > 0 && (
                <span className="inline-flex shrink-0 animate-pop items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-2.5 py-1 text-sm font-extrabold tabular-nums text-[var(--highlight-text)]">
                  <Sparkles className="size-4" aria-hidden />
                  {gained === REVIVAL_XP && <span>{play("revival.double")}</span>}
                  <span>+{play("goal.xp", { count: gained })}</span>
                </span>
              )}
            </div>
            <p className="mt-3 max-h-40 overflow-y-auto text-[15px] leading-relaxed text-ink-700 dark:text-ink-200">
              {state.result.explanationLanguage !== locale && (
                <span className="mb-1 block text-xs font-semibold text-ink-500 dark:text-ink-400">
                  {t("explanationIn", { language: LANGUAGES[state.result.explanationLanguage].nativeName })}
                </span>
              )}
              <Markup text={state.result.explanation} lang={state.result.explanationLanguage} />
            </p>
            <button
              type="button"
              onClick={next}
              autoFocus
              className={`pressable pop mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold text-white ${
                state.result.correct ? "bg-success-500" : "bg-brand-500"
              }`}
            >
              {state.index + 1 >= questions.length ? t("finish") : t("next")}
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
