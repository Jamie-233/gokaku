"use client";

import { ChevronLeft, ChevronRight, Clock, Flag, LayoutGrid, Send, TimerOff, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FuriganaIcon } from "@/components/FuriganaIcon";
import { Markup } from "@/components/Markup";
import { AudioPlayer } from "@/components/practice/AudioPlayer";
import type { Level } from "@/domain/jlpt";
import type { MockScoreResult } from "@/domain/jlptScore";
import { Link, useRouter } from "@/i18n/navigation";
import { useFurigana } from "@/practice/useLearner";
import { startMockSession, submitMockExam } from "@/server/mockActions";
import type { MockPart, MockQuestionReview } from "@/server/mockContent";
import { MockResultView } from "./MockResultView";

type MockExamRunnerProps = {
  level: Level;
  mockId: string;
  totalMinutes: number;
  parts: MockPart[];
};

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function MockExamRunner({ level, mockId, totalMinutes, parts }: MockExamRunnerProps) {
  const t = useTranslations("mock");
  const levelT = useTranslations("level");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const router = useRouter();
  const [furiganaVisible, setFuriganaVisible] = useFurigana();

  const allQuestions = useMemo(() => parts.flatMap((part) => part.questions), [parts]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, true>>({});
  const [secondsLeft, setSecondsLeft] = useState(totalMinutes * 60);
  const [untimed, setUntimed] = useState(false);
  const [mapOpen, setMapOpen] = useState(allQuestions.length <= 20);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: MockScoreResult; review: MockQuestionReview[] } | null>(null);

  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    let active = true;
    void startMockSession(level, mockId).then((res) => {
      if (active && res.sessionId) setSessionId(res.sessionId);
    });
    return () => {
      active = false;
    };
  }, [level, mockId]);

  const handleSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirmOpen(false);
    setSubmitting(true);
    setFailed(false);
    const graded = await submitMockExam({
      level,
      mockId,
      answers: answersRef.current,
      locale,
      sessionId,
    });
    setSubmitting(false);
    if (!graded) {
      submittedRef.current = false;
      setFailed(true);
      return;
    }
    if (graded.sessionId) {
      router.replace(`/jlpt/${level}/mock/${mockId}/result/${graded.sessionId}`);
      return;
    }
    setResult({ score: graded.score, review: graded.review });
  }, [level, mockId, locale, router, sessionId]);

  useEffect(() => {
    if (result || untimed) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result, untimed, handleSubmit]);

  useEffect(() => {
    if (result) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((prev) => Math.max(0, prev - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((prev) => Math.min(allQuestions.length - 1, prev + 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, allQuestions.length]);

  const retake = () => {
    submittedRef.current = false;
    setAnswers({});
    setFlagged({});
    setIndex(0);
    setSecondsLeft(totalMinutes * 60);
    setResult(null);
    setFailed(false);
  };

  if (result) {
    return <MockResultView mockId={mockId} score={result.score} review={result.review} onRetake={retake} />;
  }

  const question = allQuestions[index];
  if (!question) return null;

  const answeredCount = Object.keys(answers).length;
  const unansweredCount = allQuestions.length - answeredCount;
  const isFlagged = Boolean(flagged[question.id]);
  const lowTime = secondsLeft <= 300;

  const currentPartKey = parts.find((part) => part.questions.some((q) => q.id === question.id))?.key ?? parts[0]?.key;

  const jumpToPart = (partKey: string) => {
    const firstQuestion = parts.find((part) => part.key === partKey)?.questions[0];
    if (!firstQuestion) return;
    const targetIndex = allQuestions.findIndex((q) => q.id === firstQuestion.id);
    if (targetIndex >= 0) setIndex(targetIndex);
  };

  const requestSubmit = () => {
    if (unansweredCount > 0) setConfirmOpen(true);
    else void handleSubmit();
  };

  return (
    <div className={`mx-auto flex w-full max-w-3xl flex-col gap-5 ${furiganaVisible ? "" : "furigana-hidden"}`}>
      <div className="card sticky top-18 z-30 flex flex-wrap items-center gap-3 p-3.5">
        <Link
          href={`/jlpt/${level}`}
          aria-label={practiceT("close")}
          className="pressable grid size-9 shrink-0 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <X className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold">
            {t("title", { level: level.toUpperCase(), id: mockId.toUpperCase() })}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {t("answered", { answered: answeredCount, total: allQuestions.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUntimed((prev) => !prev)}
          aria-pressed={untimed}
          aria-label={untimed ? t("modeStudy") : t("modeTimed")}
          title={untimed ? t("modeStudy") : t("modeTimed")}
          className={`pressable inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold tabular-nums sm:text-sm ${
            untimed
              ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
              : lowTime
                ? "border-brand-500 bg-brand-500/15 text-brand-500"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
          }`}
        >
          {untimed ? <TimerOff className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
          {untimed ? t("untimed") : formatCountdown(secondsLeft)}
        </button>
        <button
          type="button"
          onClick={() => setMapOpen((prev) => !prev)}
          aria-expanded={mapOpen}
          className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-bold text-[var(--text-primary)]"
        >
          <LayoutGrid className="size-3.5 text-brand-500" aria-hidden />
          {t("questionMap")}
        </button>
        <button
          type="button"
          onClick={() => setFuriganaVisible(!furiganaVisible)}
          aria-pressed={furiganaVisible}
          aria-label={furiganaVisible ? practiceT("furiganaHide") : practiceT("furiganaShow")}
          className="pressable grid size-9 shrink-0 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <FuriganaIcon visible={furiganaVisible} />
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={requestSubmit}
          className="pressable pop inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 text-sm font-bold text-white disabled:opacity-50"
        >
          <Send className="size-3.5" aria-hidden />
          {submitting ? t("submitting") : t("submit")}
        </button>
      </div>

      {parts.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {parts.map((part) => (
            <button
              key={part.key}
              type="button"
              onClick={() => jumpToPart(part.key)}
              className={`pressable shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                part.key === currentPartKey
                  ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
              }`}
            >
              {levelT(`examParts.${part.key}`)} · {levelT("minutes", { minutes: part.minutes })}
            </button>
          ))}
        </div>
      )}

      {mapOpen && (
        <div className="card max-h-48 overflow-y-auto p-3">
          <div className="flex flex-wrap gap-1.5">
            {allQuestions.map((item, i) => {
              const isCurrent = i === index;
              const isAnswered = answers[item.id] !== undefined;
              const isMarked = Boolean(flagged[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setIndex(i);
                    if (allQuestions.length > 20) setMapOpen(false);
                  }}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`pressable relative grid size-9 place-items-center rounded-xl border text-xs font-extrabold tabular-nums ${
                    isCurrent
                      ? "border-brand-500 bg-brand-500 text-white"
                      : isAnswered
                        ? "border-success-500/60 bg-success-500/15 text-success-600 dark:text-success-500"
                        : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                  }`}
                >
                  {i + 1}
                  {isMarked && <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-amber-400" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <article key={question.id} className="card flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text-secondary)]">
            Q{index + 1} / {allQuestions.length} · {question.section}
          </span>
          <button
            type="button"
            onClick={() =>
              setFlagged((prev) => {
                const copy = { ...prev };
                if (copy[question.id]) delete copy[question.id];
                else copy[question.id] = true;
                return copy;
              })
            }
            aria-pressed={isFlagged}
            className={`pressable inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
              isFlagged
                ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <Flag className="size-3.5" aria-hidden />
            {isFlagged ? t("flagged") : t("flag")}
          </button>
        </div>

        {question.passage && (
          <details open className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <summary className="cursor-pointer list-none text-xs font-bold text-[var(--text-secondary)]">
              {practiceT("passage")}
            </summary>
            <Markup text={question.passage} className="mt-3 block text-lg leading-loose" />
          </details>
        )}

        {question.audioId && <AudioPlayer audioId={question.audioId} audioScript={question.audioScript} variant="mock" />}
        {question.stem && <Markup text={question.stem} className="block text-xl leading-loose font-medium" />}

        <div className="flex flex-col gap-2.5">
          {question.choices.map((choice, choiceIndex) => {
            const number = choiceIndex + 1;
            const selected = answers[question.id] === number;
            return (
              <button
                key={number}
                type="button"
                aria-pressed={selected}
                onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: number }))}
                className={`pressable flex min-h-14 w-full items-center gap-4 rounded-2xl border-[length:var(--pop-border-width)] px-4 py-3 text-start font-medium transition-colors ${
                  selected
                    ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)] shadow-[var(--choice-shadow)]"
                    : "border-[var(--choice-border)] bg-[var(--choice-bg)] text-[var(--text-primary)] hover:bg-[var(--choice-hover)]"
                }`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-xl border text-sm font-extrabold ${
                    selected
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-[var(--border-strong)] bg-[var(--choice-badge-bg)] text-[var(--text-primary)]"
                  }`}
                >
                  {number}
                </span>
                <Markup text={choice} className="text-lg leading-relaxed" />
              </button>
            );
          })}
        </div>

        {failed && (
          <p role="alert" className="rounded-xl bg-danger-50 px-4 py-3 text-sm font-semibold text-danger-600">
            {t("error")}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
            className="pressable inline-flex h-12 items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 font-bold disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {t("prev")}
          </button>
          {index + 1 < allQuestions.length ? (
            <button
              type="button"
              onClick={() => setIndex((prev) => Math.min(allQuestions.length - 1, prev + 1))}
              className="pressable pop inline-flex h-12 items-center gap-1.5 rounded-2xl bg-brand-500 px-5 font-bold text-white"
            >
              {t("next")}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={requestSubmit}
              className="pressable pop inline-flex h-12 items-center gap-1.5 rounded-2xl bg-success-500 px-5 font-bold text-white disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden />
              {submitting ? t("submitting") : t("submit")}
            </button>
          )}
        </div>
      </article>

      {confirmOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="card flex w-full max-w-sm flex-col gap-4 p-6 text-center">
            <p className="text-base font-bold">{t("confirmUnanswered", { count: unansweredCount })}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="pressable h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold"
              >
                {t("confirmCancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                className="pressable pop h-11 rounded-xl bg-brand-500 font-bold text-white"
              >
                {t("confirmYes")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
