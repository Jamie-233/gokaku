"use client";

import { ArrowRight, Pointer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/client";
import { Markup } from "@/components/Markup";
import { firstSetHref } from "@/domain/currentExam";
import { EXAMS, parseContentId } from "@/domain/exams";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { answeredQuestion } from "@/practice/answeredQuestion";
import { saveActiveExam } from "@/practice/examContext";
import { useLocalOwner } from "@/practice/localRecords";
import { useProgress } from "@/practice/useLearner";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import { BlankStem } from "./BlankStem";
import { useHomeExam } from "./HomeExam";
import type { HomeSample } from "./homeSamples";
import { PeekMonster } from "./monsters";

export type { HomeSample } from "./homeSamples";

const REVEAL_AFTER_MS = 1500;

type Outcome = "open" | "asking" | "bitten" | "waiting" | "right" | "other";

const ROW: Record<Outcome, string> = {
  open: "scene-option",
  asking: "scene-option scene-option-picked",
  bitten: "scene-bitten bg-[var(--scene-wrong)]",
  waiting: "bg-[var(--scene-quiet)] opacity-50",
  right: "bg-[var(--scene-right)]",
  other: "bg-[var(--scene-quiet)]",
};

const MARKER: Record<Outcome, string> = {
  open: "bg-[var(--scene-badge)]",
  asking: "bg-[var(--scene-accent)] text-[var(--scene-on-accent)]",
  bitten: "bg-[var(--scene-wrong-mark)] text-[var(--scene-card)]",
  waiting: "bg-[var(--scene-badge)]",
  right: "bg-[var(--scene-right-mark)] text-[var(--scene-card)]",
  other: "bg-[var(--scene-card)]",
};

function outcomeOf(number: number, asking: number | null, result: GradedAnswer | null, revealed: boolean): Outcome {
  if (!result) return asking === number ? "asking" : asking === null ? "open" : "waiting";
  if (number === result.choice && !result.correct) return "bitten";
  if (!revealed) return "waiting";
  return number === result.answer ? "right" : "other";
}

function Question({ sample, hidden, onBite }: { sample: HomeSample; hidden: boolean; onBite: () => void }) {
  const t = useTranslations("home");
  const practice = useTranslations("practice");
  const locale = useLocale();
  const owner = useLocalOwner();
  const [, record] = useProgress();
  const { current } = useHomeExam();
  const [asking, setAsking] = useState<number | null>(null);
  const [result, setResult] = useState<GradedAnswer | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const { exam, question } = sample;
  const { choiceMarkers: markers, questionLanguage } = EXAMS[exam];

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const answer = async (choice: number) => {
    if (asking !== null || result) return;
    setFailed(false);
    setAsking(choice);
    const graded = await checkAnswer(question.id, choice, locale, "trial", owner).catch(() => null);
    setAsking(null);
    if (!graded) return setFailed(true);
    setResult(graded);
    const section = parseContentId(question.id)?.section;
    if (section) record(answeredQuestion({ ...question, section, passage: question.passage?.body ?? null }, graded));
    saveActiveExam(exam);
    track("home_trial_answered", { exam, correct: graded.correct, locale });
    if (graded.correct || !graded.optionNotes?.[String(choice)]) return setRevealed(true);
    onBite();
    timer.current = window.setTimeout(() => setRevealed(true), REVEAL_AFTER_MS);
  };

  const status = !result
    ? null
    : !revealed
      ? { title: t("firstWrong"), note: t("firstWrongNote") }
      : result.correct
        ? { title: t("answeredRight"), note: t("answeredRightNote") }
        : { title: t("answeredWrong"), note: t("answeredWrongNote") };

  return (
    <div hidden={hidden}>
      <BlankStem
        stem={question.stem}
        lang={questionLanguage}
        answer={result && revealed ? question.choices[result.answer - 1] : null}
        className="text-[1.28rem] leading-[1.75] font-semibold lg:text-2xl lg:leading-[1.7]"
      />
      {!result && (
        <p className={`scene-heading mt-3 flex items-center gap-2 text-[0.97rem] ${failed ? "text-[var(--text-danger)]" : ""}`} role={failed ? "alert" : undefined}>
          {!failed && <Pointer className="scene-tap size-6 shrink-0" strokeWidth={2.2} aria-hidden />}
          {failed ? practice("error") : t("tapHint")}
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2.5">
        {question.choices.map((choice, index) => {
          const number = index + 1;
          const outcome = outcomeOf(number, asking, result, revealed);
          const explained = result && (revealed || outcome === "bitten");
          const note = explained ? (number === result.answer ? result.explanation : result.optionNotes?.[String(number)]) : null;
          const verdict = outcome === "bitten" ? practice("yourAnswer") : outcome === "right" ? practice("rightTag") : null;
          return (
            <button
              key={number}
              type="button"
              disabled={asking !== null || result !== null}
              onClick={() => void answer(number)}
              className={`relative flex w-full items-start gap-3 rounded-[20px] py-[11px] ps-[11px] pe-4 text-start disabled:cursor-default ${ROW[outcome]}`}
            >
              <span className={`scene-heading grid size-8 shrink-0 place-items-center rounded-full ${MARKER[outcome]}`}>{markers[index]}</span>
              <span className="min-w-0 flex-1">
                {verdict && <span className="sr-only">{verdict}</span>}
                {choice !== null && <Markup text={choice} lang={questionLanguage} className="block text-lg leading-[1.75] font-semibold" />}
                {note && result && (
                  <span lang={LANGUAGES[result.explanationLanguage].hreflang} className="mt-px block text-[0.91rem] leading-[1.6] text-[var(--scene-note)]">
                    <Markup text={note} lang={result.explanationLanguage} />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div role="status">
        {status && (
          <div className="mt-4 flex min-h-[50px] flex-wrap items-center justify-between gap-3">
            <p className="scene-heading min-w-0 flex-1 basis-40 text-[0.97rem] leading-[1.45]">
              {status.title}
              <span className="scene-body block text-[0.85rem] leading-normal font-medium text-[var(--scene-soft)]">{status.note}</span>
            </p>
            {revealed && (
              <Link href={firstSetHref(current)} className="scene-button min-h-[50px] px-5 text-[1.03rem]">
                {t("again")}
                <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function HomeQuestion({ samples: initialSamples = [] }: { samples?: HomeSample[] }) {
  const t = useTranslations("home");
  const { current, card, pick, samples: contextSamples, activeSample, loadingSample } = useHomeExam();
  const [bites, setBites] = useState(0);
  const samples = contextSamples.length > 0 ? contextSamples : initialSamples;
  const selected = activeSample ?? samples.find(({ exam }) => exam === current.exam) ?? null;
  const pendingLabel = !selected ? (EXAMS[current.exam].sample?.label ?? card.name) : null;

  return (
    <section aria-label={t("sampleLabel")} aria-busy={loadingSample || undefined} className="scene-card relative min-w-0 rounded-[32px] px-4 py-[18px] lg:p-7">
      <PeekMonster key={bites} chewing={bites > 0} className="absolute -top-[50px] -right-0.5 h-[117px] lg:-top-[72px] lg:right-3.5 lg:h-40" />
      <div className="mb-4 flex flex-wrap gap-2 pe-[92px] lg:pe-36">
        {samples.map(({ exam, label }) => (
          <button
            key={exam}
            type="button"
            aria-pressed={selected?.exam === exam}
            onClick={() => pick(exam, null, "home_trial")}
            className="scene-heading min-h-11 cursor-pointer rounded-full bg-[var(--scene-quiet)] px-3.5 text-[0.94rem] text-[var(--scene-soft)] aria-pressed:bg-[var(--scene-accent)] aria-pressed:text-[var(--scene-on-accent)]"
          >
            {label}
          </button>
        ))}
        {pendingLabel && (
          <button
            type="button"
            aria-pressed
            onClick={() => pick(current.exam, null, "home_trial")}
            className="scene-heading min-h-11 cursor-pointer rounded-full bg-[var(--scene-quiet)] px-3.5 text-[0.94rem] text-[var(--scene-soft)] aria-pressed:bg-[var(--scene-accent)] aria-pressed:text-[var(--scene-on-accent)]"
          >
            {pendingLabel}
          </button>
        )}
      </div>
      {samples.map((sample) => (
        <Question key={sample.exam} sample={sample} hidden={selected?.exam !== sample.exam} onBite={() => setBites((count) => count + 1)} />
      ))}
      {!selected && !loadingSample && (
        <Link href={firstSetHref(current)} className="scene-button min-h-[50px] px-5 text-[1.03rem]">
          {t("start")}
          <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
        </Link>
      )}
      {!selected && loadingSample && (
        <div className="space-y-3 py-4" aria-hidden>
          <div className="h-7 w-4/5 rounded-xl bg-[var(--scene-quiet)]" />
          <div className="h-14 rounded-[20px] bg-[var(--scene-quiet)]" />
          <div className="h-14 rounded-[20px] bg-[var(--scene-quiet)]" />
          <div className="h-14 rounded-[20px] bg-[var(--scene-quiet)]" />
        </div>
      )}
    </section>
  );
}
