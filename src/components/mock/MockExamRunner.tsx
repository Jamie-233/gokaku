"use client";

import { Check, ChevronLeft, ChevronRight, Clock, Flag, Hourglass, LayoutGrid, Lock, Send, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FuriganaIcon } from "@/components/FuriganaIcon";
import { Markup } from "@/components/Markup";
import { AudioPlayer } from "@/components/practice/AudioPlayer";
import type { Level } from "@/domain/jlpt";
import type { ExamPartKey } from "@/domain/jlptExam";
import type { MockScoreResult } from "@/domain/jlptScore";
import { canStartMode, type MockAccess } from "@/domain/mockAccess";
import {
  examDeadline,
  examPartEndsAt,
  finishExamPart,
  settleExamClock,
  type ExamProgress,
  type MockMode,
} from "@/domain/mockMode";
import type { BreakdownView } from "@/domain/questionTypeBreakdown";
import { Link, useRouter } from "@/i18n/navigation";
import { mockDraftKey, parseMockDraft, type MockDraft, type OnceAudioProgress } from "@/practice/mockDraft";
import { useFurigana } from "@/practice/useLearner";
import { resumeMockSession, saveExamCheckpoint, startMockSession, submitMockExam } from "@/server/mockActions";
import type { MockPart, MockQuestionReview } from "@/server/mockContent";
import { ExamAudioPlayer } from "./ExamAudioPlayer";
import { MockModePicker } from "./MockModePicker";
import { MockResultView } from "./MockResultView";

type MockExamRunnerProps = {
  level: Level;
  mockId: string;
  access: MockAccess;
  parts: MockPart[];
};

type Phase = "loading" | "choosing" | "running" | "result";

type GradedResult = { score: MockScoreResult; review: MockQuestionReview[]; mode: MockMode; breakdown: BreakdownView };

type PartNotice = { part: ExamPartKey; next: ExamPartKey };

const LOW_TIME_SECONDS = 300;
const MAP_AUTO_OPEN_LIMIT = 20;

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function MockExamRunner({ level, mockId, access, parts }: MockExamRunnerProps) {
  const t = useTranslations("mock");
  const levelT = useTranslations("level");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const router = useRouter();
  const [furiganaVisible, setFuriganaVisible] = useFurigana();

  const storageKey = mockDraftKey(mockId);
  const allQuestions = useMemo(() => parts.flatMap((part) => part.questions), [parts]);
  const partMinutes = useMemo(() => parts.map((part) => part.minutes), [parts]);
  const partStarts = useMemo(
    () => parts.map((_, partIndex) => parts.slice(0, partIndex).reduce((sum, part) => sum + part.questions.length, 0)),
    [parts],
  );
  const examMinutes = partMinutes.reduce((sum, minutes) => sum + minutes, 0);

  const [phase, setPhase] = useState<Phase>("loading");
  const [draft, setDraft] = useState<MockDraft | null>(null);
  const [now, setNow] = useState(0);
  const [mapOpen, setMapOpen] = useState(allQuestions.length <= MAP_AUTO_OPEN_LIMIT);
  const [startingMode, setStartingMode] = useState<MockMode | null>(null);
  const [startError, setStartError] = useState<"denied" | "failed" | null>(null);
  const [notice, setNotice] = useState<PartNotice | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<GradedResult | null>(null);

  const offsetRef = useRef(0);
  const draftRef = useRef<MockDraft | null>(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    draftRef.current = draft;
    if (draft) window.localStorage.setItem(storageKey, JSON.stringify(draft));
  }, [draft, storageKey]);

  const commitDraft = useCallback((next: MockDraft) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const enterPart = useCallback(
    (current: MockDraft, progress: ExamProgress): MockDraft => ({ ...current, exam: progress, index: partStarts[progress.partIndex] ?? 0 }),
    [partStarts],
  );

  const checkpoint = useCallback(
    (current: MockDraft) => {
      if (current.mode !== "exam" || !current.sessionId) return;
      void saveExamCheckpoint({ level, mockId, sessionId: current.sessionId, answers: current.answers });
    },
    [level, mockId],
  );

  const submit = useCallback(async () => {
    const current = draftRef.current;
    if (!current || submittedRef.current) return;
    submittedRef.current = true;
    setConfirmOpen(false);
    setSubmitting(true);
    setFailed(false);
    const graded = await submitMockExam({
      level,
      mockId,
      answers: current.answers,
      mode: current.mode,
      locale,
      sessionId: current.sessionId,
    });
    setSubmitting(false);
    if (!graded) {
      submittedRef.current = false;
      setFailed(true);
      return;
    }
    window.localStorage.removeItem(storageKey);
    if (graded.sessionId) {
      router.replace(`/jlpt/${level}/mock/${mockId}/result/${graded.sessionId}`);
      return;
    }
    draftRef.current = null;
    setDraft(null);
    setResult({ score: graded.score, review: graded.review, mode: graded.mode, breakdown: graded.breakdown });
    setPhase("result");
  }, [level, mockId, locale, router, storageKey]);

  const settleAt = useCallback(
    (at: number) => {
      const current = draftRef.current;
      if (!current?.exam || submittedRef.current) return;
      const clock = settleExamClock(partMinutes, current.exam, examDeadline(current.startedAt, examMinutes), at);
      if (clock.progress.partIndex !== current.exam.partIndex) {
        const next = enterPart(current, clock.progress);
        commitDraft(next);
        setConfirmOpen(false);
        setNotice({ part: parts[current.exam.partIndex].key, next: parts[clock.progress.partIndex].key });
        checkpoint(next);
      }
      if (clock.finished) void submit();
    },
    [partMinutes, examMinutes, enterPart, commitDraft, parts, checkpoint, submit],
  );

  const begin = useCallback(
    (initial: MockDraft, serverNow: number) => {
      offsetRef.current = serverNow - Date.now();
      submittedRef.current = false;
      commitDraft(initial);
      setNow(serverNow);
      setPhase("running");
      settleAt(serverNow);
    },
    [commitDraft, settleAt],
  );

  useEffect(() => {
    let active = true;
    const restore = async () => {
      let saved: MockDraft | null = null;
      try {
        const raw = window.localStorage.getItem(storageKey);
        saved = raw === null ? null : parseMockDraft(JSON.parse(raw), allQuestions.map((q) => q.id), parts.length);
      } catch {
        saved = null;
      }
      if (saved?.sessionId) {
        const resumed = await resumeMockSession(level, mockId, saved.sessionId);
        if (!active) return;
        if (resumed.kind === "open") {
          const { clock } = resumed;
          begin(
            {
              ...saved,
              mode: clock.mode,
              startedAt: clock.startedAt,
              exam: clock.mode === "exam" ? (saved.exam ?? { partIndex: 0, partStartedAt: clock.startedAt }) : null,
            },
            clock.serverNow,
          );
          return;
        }
        window.localStorage.removeItem(storageKey);
        setPhase("choosing");
        return;
      }
      await Promise.resolve();
      if (!active) return;
      if (saved && canStartMode(access, saved.mode)) begin(saved, Date.now());
      else {
        if (saved) window.localStorage.removeItem(storageKey);
        setPhase("choosing");
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, [access, allQuestions, begin, level, mockId, parts.length, storageKey]);

  useEffect(() => {
    if (phase !== "running") return;
    const timer = window.setInterval(() => {
      const at = Date.now() + offsetRef.current;
      setNow(at);
      settleAt(at);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, settleAt]);

  const start = async (mode: MockMode) => {
    setStartingMode(mode);
    setStartError(null);
    const started = await startMockSession(level, mockId, mode);
    setStartingMode(null);
    if (started.kind !== "started") {
      setStartError(started.kind === "denied" ? "denied" : "failed");
      if (started.kind === "denied") router.refresh();
      return;
    }
    const { clock } = started;
    setNotice(null);
    begin(
      {
        sessionId: clock.sessionId,
        mode,
        startedAt: clock.startedAt,
        answers: {},
        flagged: {},
        index: 0,
        exam: mode === "exam" ? { partIndex: 0, partStartedAt: clock.startedAt } : null,
        audio: {},
      },
      clock.serverNow,
    );
  };

  const finishPart = () => {
    const current = draftRef.current;
    if (!current?.exam) return;
    setConfirmOpen(false);
    const clock = finishExamPart(partMinutes, current.exam, Date.now() + offsetRef.current);
    if (clock.finished) {
      void submit();
      return;
    }
    const next = enterPart(current, clock.progress);
    commitDraft(next);
    setNotice(null);
    checkpoint(next);
  };

  const updateDraft = (change: (current: MockDraft) => MockDraft) => {
    setDraft((prev) => (prev ? change(prev) : prev));
  };

  const rangeOf = useCallback(
    (current: MockDraft) => {
      if (!current.exam) return { start: 0, end: allQuestions.length };
      const start = partStarts[current.exam.partIndex] ?? 0;
      return { start, end: start + (parts[current.exam.partIndex]?.questions.length ?? 0) };
    },
    [allQuestions.length, partStarts, parts],
  );

  useEffect(() => {
    if (phase !== "running") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (step === 0) return;
      event.preventDefault();
      setDraft((prev) => {
        if (!prev) return prev;
        const { start, end } = rangeOf(prev);
        const nextIndex = Math.min(Math.max(prev.index + step, start), end - 1);
        return nextIndex === prev.index ? prev : { ...prev, index: nextIndex };
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, rangeOf]);

  const recordAudio = useCallback((audioId: string, progress: OnceAudioProgress) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const known = prev.audio[audioId];
      if (known === "done" || known === progress) return prev;
      return { ...prev, audio: { ...prev.audio, [audioId]: progress } };
    });
  }, []);

  const title = t("title", { level: level.toUpperCase(), id: mockId.toUpperCase() });

  if (phase === "loading") {
    return <div className="card mx-auto h-64 w-full max-w-3xl animate-pulse" aria-busy="true" />;
  }

  if (phase === "choosing") {
    return (
      <MockModePicker
        level={level}
        mockId={mockId}
        title={title}
        parts={parts}
        examAccess={access.exam}
        busy={startingMode}
        error={startError}
        onChoose={(mode) => void start(mode)}
      />
    );
  }

  if (phase === "result" && result) {
    return (
      <MockResultView
        mockId={mockId}
        mode={result.mode}
        score={result.score}
        review={result.review}
        breakdown={result.breakdown}
        onRetake={() => {
          setResult(null);
          setPhase("choosing");
        }}
      />
    );
  }

  if (!draft) return null;

  const exam = draft.exam;
  const partIndexOf = (questionIndex: number) =>
    partStarts.reduce((found, startIndex, partIndex) => (questionIndex >= startIndex ? partIndex : found), 0);
  const currentPartIndex = exam ? exam.partIndex : partIndexOf(draft.index);
  const { start: rangeStart, end: rangeEnd } = rangeOf(draft);
  const index = Math.min(Math.max(draft.index, rangeStart), rangeEnd - 1);
  const question = allQuestions[index];
  if (!question) return null;

  const isLastPart = currentPartIndex === parts.length - 1;
  const rangeQuestions = allQuestions.slice(rangeStart, rangeEnd);
  const unansweredCount = rangeQuestions.filter((item) => draft.answers[item.id] === undefined).length;
  const answeredCount = allQuestions.filter((item) => draft.answers[item.id] !== undefined).length;
  const isFlagged = Boolean(draft.flagged[question.id]);
  const secondsLeft = exam ? (examPartEndsAt(partMinutes, exam, examDeadline(draft.startedAt, examMinutes)) - now) / 1000 : 0;
  const lowTime = exam !== null && secondsLeft <= LOW_TIME_SECONDS;
  const finishLabel = exam && !isLastPart ? t("finishPart") : t("submit");

  const goTo = (target: number) => updateDraft((current) => ({ ...current, index: target }));

  const requestFinish = () => {
    if (exam || unansweredCount > 0) setConfirmOpen(true);
    else void submit();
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
          <p className="truncate text-sm font-extrabold">{title}</p>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {t(`modes.${draft.mode}.name`)} · {t("answered", { answered: answeredCount, total: allQuestions.length })}
          </p>
        </div>
        <span
          role="timer"
          aria-label={exam ? t("partTimeLeft") : t("elapsed")}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-extrabold tabular-nums ${
            lowTime
              ? "border-brand-500 bg-brand-500/15 text-brand-500"
              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
          }`}
        >
          {exam ? <Hourglass className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
          {formatClock(exam ? secondsLeft : (now - draft.startedAt) / 1000)}
        </span>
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
          onClick={() => setMapOpen((prev) => !prev)}
          aria-expanded={mapOpen}
          className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-bold text-[var(--text-primary)]"
        >
          <LayoutGrid className="size-3.5 text-brand-500" aria-hidden />
          {t("questionMap")}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={requestFinish}
          className="pressable pop inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 text-sm font-bold text-white disabled:opacity-50"
        >
          <Send className="size-3.5" aria-hidden />
          {submitting ? t("submitting") : finishLabel}
        </button>
      </div>

      {notice && (
        <div role="status" className="card flex items-center gap-3 border-brand-500 p-3.5 text-sm font-semibold">
          <Hourglass className="size-5 shrink-0 text-brand-500" aria-hidden />
          <span className="flex-1">
            {t("partTimeUp", { part: levelT(`examParts.${notice.part}`), next: levelT(`examParts.${notice.next}`) })}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={practiceT("close")}
            className="pressable grid size-9 shrink-0 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {parts.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {parts.map((part, partIndex) => {
            const isCurrent = partIndex === currentPartIndex;
            const label = `${levelT(`examParts.${part.key}`)} · ${levelT("minutes", { minutes: part.minutes })}`;
            const tone = isCurrent
              ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]";
            if (!exam) {
              return (
                <button
                  key={part.key}
                  type="button"
                  onClick={() => goTo(partStarts[partIndex])}
                  className={`pressable shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold ${tone}`}
                >
                  {label}
                </button>
              );
            }
            const done = partIndex < exam.partIndex;
            return (
              <span
                key={part.key}
                aria-current={isCurrent ? "step" : undefined}
                title={done ? t("partDone") : isCurrent ? undefined : t("partLocked")}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${tone} ${
                  isCurrent ? "" : "opacity-70"
                }`}
              >
                {done ? (
                  <Check className="size-3.5" aria-label={t("partDone")} />
                ) : isCurrent ? (
                  <Hourglass className="size-3.5" aria-hidden />
                ) : (
                  <Lock className="size-3.5" aria-label={t("partLocked")} />
                )}
                {label}
              </span>
            );
          })}
        </div>
      )}

      {mapOpen && (
        <div className="card max-h-48 overflow-y-auto p-3">
          <div className="flex flex-wrap gap-1.5">
            {rangeQuestions.map((item, offset) => {
              const itemIndex = rangeStart + offset;
              const isCurrent = itemIndex === index;
              const isAnswered = draft.answers[item.id] !== undefined;
              const isMarked = Boolean(draft.flagged[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    goTo(itemIndex);
                    if (rangeQuestions.length > MAP_AUTO_OPEN_LIMIT) setMapOpen(false);
                  }}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`pressable relative grid size-10 place-items-center rounded-xl border text-xs font-extrabold tabular-nums ${
                    isCurrent
                      ? "border-brand-500 bg-brand-500 text-white"
                      : isAnswered
                        ? "border-success-500/60 bg-success-500/15 text-success-600 dark:text-success-500"
                        : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                  }`}
                >
                  {itemIndex + 1}
                  {isMarked && <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-amber-400" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {question.audioId &&
        (draft.mode === "exam" ? (
          <ExamAudioPlayer
            key={question.audioId}
            audioId={question.audioId}
            audioScript={question.audioScript}
            progress={draft.audio[question.audioId]}
            onProgress={(progress) => recordAudio(question.audioId as string, progress)}
          />
        ) : (
          <AudioPlayer key={question.audioId} audioId={question.audioId} audioScript={question.audioScript} />
        ))}

      <article key={question.id} className="card flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text-secondary)]">
            Q{index + 1} / {allQuestions.length} · {question.section}
          </span>
          <button
            type="button"
            onClick={() =>
              updateDraft((current) => {
                const flagged = { ...current.flagged };
                if (flagged[question.id]) delete flagged[question.id];
                else flagged[question.id] = true;
                return { ...current, flagged };
              })
            }
            aria-pressed={isFlagged}
            className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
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

        {question.stem && <Markup text={question.stem} className="block text-xl leading-loose font-medium" />}

        <div className="flex flex-col gap-2.5">
          {question.choices.map((choice, choiceIndex) => {
            const number = choiceIndex + 1;
            const selected = draft.answers[question.id] === number;
            return (
              <button
                key={number}
                type="button"
                aria-pressed={selected}
                onClick={() => updateDraft((current) => ({ ...current, answers: { ...current.answers, [question.id]: number } }))}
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
            disabled={index === rangeStart}
            onClick={() => goTo(index - 1)}
            className="pressable inline-flex h-12 items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 font-bold disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {t("prev")}
          </button>
          {index + 1 < rangeEnd ? (
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              className="pressable pop inline-flex h-12 items-center gap-1.5 rounded-2xl bg-brand-500 px-5 font-bold text-white"
            >
              {t("next")}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={requestFinish}
              className="pressable pop inline-flex h-12 items-center gap-1.5 rounded-2xl bg-success-500 px-5 font-bold text-white disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden />
              {submitting ? t("submitting") : finishLabel}
            </button>
          )}
        </div>
      </article>

      {confirmOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="card flex w-full max-w-sm flex-col gap-4 p-6 text-center">
            {exam ? (
              <div className="flex flex-col gap-2">
                <p className="text-base font-bold">
                  {isLastPart
                    ? t("confirmFinishExam")
                    : t("confirmFinishPart", { part: levelT(`examParts.${parts[currentPartIndex].key}`) })}
                </p>
                <p className="text-sm text-[var(--text-secondary)]">{t("confirmUnansweredCount", { count: unansweredCount })}</p>
              </div>
            ) : (
              <p className="text-base font-bold">{t("confirmUnanswered", { count: unansweredCount })}</p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="pressable h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold"
              >
                {t("confirmCancel")}
              </button>
              <button
                type="button"
                onClick={() => (exam ? finishPart() : void submit())}
                className="pressable pop h-12 rounded-xl bg-brand-500 font-bold text-white"
              >
                {exam && !isLastPart ? t("finishPart") : t("confirmYes")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
