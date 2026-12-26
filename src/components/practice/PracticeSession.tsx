"use client";

import {
  ALargeSmall,
  ArrowRight,
  Check,
  Quote,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Flag,
  Flame,
  LayoutGrid,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPracticeTracker } from "@/analytics/practice";
import { learnerDay } from "@/analytics/retention";
import { FuriganaIcon } from "@/components/FuriganaIcon";
import { WasureFace } from "@/components/wasure/WasureFace";
import { OriginChip } from "./OriginChip";
import { Markup } from "@/components/Markup";
import { QuestionStem } from "@/components/QuestionStem";
import type { AttemptSource } from "@/domain/attemptSource";
import { hidesTextBeforeAnswer, parseQuestionType, type QuestionType } from "@/content/questionTypes";
import { EXAMS, examOfQuestion, parseExamId } from "@/domain/exams";
import { toeicBlankMarker } from "@/domain/toeic";
import { Link, usePathname } from "@/i18n/navigation";
import { answeredQuestion } from "@/practice/answeredQuestion";
import { useLocalOwner, type LocalOwner } from "@/practice/localRecords";
import { stampOmikuji } from "@/practice/play";
import { REVIVAL_XP, xpFor } from "@/practice/progress";
import { clearPracticeResume, practiceFilterAction, restorePractice, savePracticeResume, type PracticeScope } from "@/practice/resume";
import { readProgress, updateProgress, useFurigana, useProgress } from "@/practice/useLearner";
import { initialSession, sessionReducer, type AnswerResult } from "@/practice/session";
import { highlightEvidence, parseMastered, readMastered, subscribeMastered, withoutMastered, writeMastered } from "@/practice/mastered";
import { checkAnswer, loadAnswerTerms } from "@/server/practiceActions";
import type { AnswerTerms } from "@/study/answerTerms";
import { AiFollowup } from "./AiFollowup";
import { AnswerNotes } from "./AnswerNotes";
import { AudioNotice } from "./AudioNotice";
import { AudioPlayer } from "./AudioPlayer";
import { GoalFollowup } from "./GoalFollowup";
import { ChoiceButton, type ChoiceState } from "./ChoiceButton";
import { SceneImage } from "./SceneImage";
import { SessionResults } from "./SessionResults";
import { activatesItself, isDialogOpen } from "./shortcuts";
import type { SessionQuestion } from "./types";

type PracticeSessionProps = {
  questions: SessionQuestion[];
  exitHref: string;
  lockedCount: number;
  omikuji?: boolean;
  source?: AttemptSource;
  resumeUserId?: string | null;
  query?: string;
  next?: { href: string; label: string };
  aiFollowup?: boolean;
};

function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length];
}

function shuffleItems<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function grade(
  question: SessionQuestion,
  choice: number,
  locale: string,
  source: AttemptSource,
  owner: LocalOwner,
): Promise<AnswerResult | null> {
  if (question.known) {
    return {
      questionId: question.id,
      choice,
      correct: choice === question.known.answer,
      answer: question.known.answer,
      explanation: question.known.explanation,
      explanationLanguage: question.known.explanationLanguage,
      transcript: question.known.transcript ?? null,
    };
  }
  return checkAnswer(question.id, choice, locale, source, owner);
}

const subscribe = () => () => {};

function usePracticeHref(query = "") {
  return `${usePathname().replace(/\/$/, "")}${query}`;
}

export function ClearEmptyPractice({ userId, query }: { userId: string | null; query?: string }) {
  const href = usePracticeHref(query);
  useEffect(() => {
    const exam = parseExamId(href.split("/")[1]);
    if (exam) clearPracticeResume({ href, exam, userId });
  }, [href, userId]);
  return null;
}

function AllMastered({ count, onShow }: { count: number; onShow: () => void }) {
  const t = useTranslations("practice");
  return (
    <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-8 text-center">
      <Check className="size-10 text-success-600" strokeWidth={3} aria-hidden />
      <h2 className="text-xl font-extrabold">{t("allMasteredTitle")}</h2>
      <p className="text-[var(--text-secondary)]">{t("allMasteredBody", { count })}</p>
      <button type="button" onClick={onShow} className="pressable pop mt-2 inline-flex min-h-12 items-center rounded-full bg-brand-600 px-6 font-bold text-white">
        {t("includeMastered")}
      </button>
    </div>
  );
}

export function PracticeSession(props: PracticeSessionProps) {
  const { questions: offered, resumeUserId, source, omikuji } = props;
  const href = usePracticeHref(props.query);
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [includeMastered, setIncludeMastered] = useState(false);
  const skipsMastered = (source ?? "practice") === "practice" && !omikuji && offered.length > 0;
  const exam = offered.length > 0 ? examOfQuestion(offered[0].id) : null;
  const userId = resumeUserId ?? null;
  const masteredAtStart = useMemo(
    () => (hydrated && exam && skipsMastered ? parseMastered(readMastered(exam, userId)) : []),
    [hydrated, exam, userId, skipsMastered],
  );
  const questions = useMemo(
    () => (includeMastered ? offered : withoutMastered(offered, masteredAtStart)),
    [includeMastered, offered, masteredAtStart],
  );
  const scope = useMemo(() => {
    if (resumeUserId === undefined || source !== "practice" || omikuji || !questions.length) return;
    return { href, exam: examOfQuestion(questions[0].id), userId: resumeUserId };
  }, [href, resumeUserId, source, omikuji, questions]);
  const restored = useMemo(() => hydrated && scope ? restorePractice(scope, questions) : null, [hydrated, scope, questions]);
  if (questions.length === 0 && offered.length > 0) return <AllMastered count={offered.length} onShow={() => setIncludeMastered(true)} />;
  const skipped = offered.length - questions.length;
  const key = scope ? JSON.stringify([scope.userId, href, !!restored, includeMastered, skipped]) : `${includeMastered}:${skipped}`;
  return <PracticeRound key={key} {...props} questions={questions} scope={hydrated ? scope : undefined} restored={restored} />;
}

function subscribeSplit(notify: () => void) {
  window.addEventListener("gokaku:split-change", notify);
  return () => window.removeEventListener("gokaku:split-change", notify);
}

function readSplit(): number {
  try {
    const value = Number(window.localStorage.getItem("gokaku:split:v1"));
    return value >= 30 && value <= 70 ? value : 50;
  } catch {
    return 50;
  }
}

function saveSplit(value: number) {
  try {
    window.localStorage.setItem("gokaku:split:v1", String(Math.round(value)));
  } catch {
    return;
  }
  window.dispatchEvent(new Event("gokaku:split-change"));
}

function PaneDivider({ label, container }: { label: string; container: RefObject<HTMLDivElement | null> }) {
  const split = useSyncExternalStore(subscribeSplit, readSplit, () => 50);
  const move = (clientX: number) => {
    const rect = container.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    saveSplit(Math.min(70, Math.max(30, ((clientX - rect.left) / rect.width) * 100)));
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={30}
      aria-valuemax={70}
      aria-valuenow={Math.round(split)}
      onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event.clientX);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        saveSplit(Math.min(70, Math.max(30, split + (event.key === "ArrowLeft" ? -5 : 5))));
      }}
      className="group hidden cursor-col-resize touch-none place-items-center self-stretch rounded-full outline-none hover:bg-[var(--surface-subtle)] focus-visible:ring-2 focus-visible:ring-brand-400 lg:grid"
    >
      <span className="h-12 w-1.5 rounded-full bg-[var(--border-strong)] group-hover:bg-brand-500" aria-hidden />
    </div>
  );
}

function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-md border border-b-[3px] border-[var(--border-strong)] bg-[var(--surface-card)] px-1.5 font-sans text-[11px] font-extrabold text-[var(--text-primary)]">{children}</kbd>;
}

function PracticeRound({
  questions: initialQuestions,
  exitHref,
  lockedCount,
  omikuji = false,
  source = "practice",
  next: nextPractice,
  aiFollowup = false,
  scope,
  restored,
}: PracticeSessionProps & { scope?: PracticeScope; restored: ReturnType<typeof restorePractice<SessionQuestion>> }) {
  const t = useTranslations("practice");
  const resume = useTranslations("practiceResume");
  const play = useTranslations("play");
  const cheers = useTranslations("cheers");
  const locale = useLocale();
  const [questions, setQuestions] = useState(restored?.questions ?? initialQuestions);
  const [state, dispatch] = useReducer(sessionReducer, restored, (saved) =>
    saved
      ? sessionReducer(initialSession, { type: "navigate", targetIndex: saved.index, questionIds: saved.questions.map((item) => item.id) })
      : initialSession,
  );
  const [failed, setFailed] = useState(false);
  const [furiganaVisible, setFuriganaVisible] = useFurigana();
  const owner = useLocalOwner();
  const [progress, recordProgress] = useProgress();
  const [gained, setGained] = useState(0);
  const [gridOpen, setGridOpen] = useState(false);
  const [flagged, setFlagged] = useState<Record<string, true>>(restored?.flagged ?? {});
  const [activeType, setActiveType] = useState(restored?.activeType ?? "all");
  const [shuffled, setShuffled] = useState(restored?.shuffled ?? false);
  const [retryingWrong, setRetryingWrong] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [closedNotes, setClosedNotes] = useState<string | null>(null);
  const [lateTerms, setLateTerms] = useState<Record<string, AnswerTerms | null>>({});
  const [sessionGeneration, setSessionGeneration] = useState(0);
  const [observePractice] = useState(() => createPracticeTracker());
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const roundExam = examOfQuestion(initialQuestions[0].id);
  const masteredUser = scope?.userId ?? null;
  const masteredRaw = useSyncExternalStore(subscribeMastered, () => readMastered(roundExam, masteredUser), () => "[]");
  const mastered = useMemo(() => new Set(parseMastered(masteredRaw)), [masteredRaw]);
  const canMaster = (source ?? "practice") === "practice" && !omikuji;
  const masteredInRound = useMemo(() => questions.filter((item) => mastered.has(item.id)).length, [questions, mastered]);
  const paneGrid = useRef<HTMLDivElement>(null);
  const split = useSyncExternalStore(subscribeSplit, readSplit, () => 50);
  const toggleMastered = useCallback(
    (id: string) => {
      const ids = parseMastered(readMastered(roundExam, masteredUser));
      writeMastered(roundExam, masteredUser, ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
    },
    [roundExam, masteredUser],
  );
  const focusQuietly = useCallback((element: HTMLButtonElement | null) => element?.focus({ preventScroll: true }), []);
  const toggleFlag = useCallback((id: string) => {
    setFlagged((prev) => {
      const copy = { ...prev };
      if (copy[id]) delete copy[id];
      else copy[id] = true;
      return copy;
    });
  }, []);

  useEffect(() => {
    observePractice({ state, locale, source, generation: sessionGeneration, available: initialQuestions.length, locked: lockedCount, learnerDay: learnerDay(readProgress().days, Date.now()) ?? 0 });
  }, [observePractice, state, locale, source, sessionGeneration, initialQuestions.length, lockedCount]);

  const availableTypes = useMemo(() => {
    const unique = new Set<QuestionType>();
    for (const item of initialQuestions) {
      const type = item.questionType === undefined ? null : parseQuestionType(item.questionType);
      if (type !== null) unique.add(type);
    }
    return [...unique];
  }, [initialQuestions]);

  const resultsById = useMemo(() => {
    const map = new Map<string, AnswerResult>();
    for (const item of state.results) {
      map.set(item.questionId, item);
    }
    return map;
  }, [state.results]);

  const hasProgress = state.results.length > 0 || (state.status !== "finished" && state.index > 0) || Object.keys(flagged).length > 0;

  const applyFilter = useCallback(
    (nextType: string, nextShuffled: boolean) => {
      if (scope) {
        const action = practiceFilterAction({ activeType, shuffled, checking: state.status === "checking", hasProgress }, nextType, nextShuffled);
        if (action === "keep" || (action === "confirm" && !window.confirm(resume("change")))) return;
        setRetryingWrong(false);
      }
      const filtered =
        nextType === "all"
          ? initialQuestions
          : initialQuestions.filter((item) => item.questionType === nextType);
      const nextList = nextShuffled ? shuffleItems(filtered) : filtered;
      setActiveType(nextType);
      setShuffled(nextShuffled);
      setQuestions(nextList);
      setGridOpen(false);
      setFailed(false);
      setSessionGeneration((generation) => generation + 1);
      dispatch({ type: "restart" });
    },
    [initialQuestions, scope, activeType, shuffled, state.status, hasProgress, resume],
  );

  const question = state.status === "finished" ? null : questions[state.index];
  const answeredCount = state.results.length;

  const choose = useCallback(
    async (choice: number) => {
      if (!question || state.status !== "answering") return;
      setFailed(false);
      setClosedNotes(null);
      dispatch({ type: "choose", choice });
      const result = await grade(question, choice, locale, source, owner);
      if (!result) {
        setFailed(true);
        dispatch({ type: "failed" });
        return;
      }
      dispatch({ type: "resolved", result });
      if (question.known) {
        void loadAnswerTerms(question.id, choice, locale).then((terms) => setLateTerms((previous) => ({ ...previous, [question.id]: terms })), () => undefined);
      }
      const answered = answeredQuestion(question, result);
      setGained(xpFor(progress, answered));
      recordProgress(answered);
    },
    [question, state.status, locale, source, owner, recordProgress, progress],
  );

  const finished = state.status === "finished";
  useEffect(() => {
    if (finished && omikuji) updateProgress(stampOmikuji);
  }, [finished, omikuji]);

  const questionIds = useMemo(() => questions.map((item) => item.id), [questions]);
  const resumedRound = !!restored && sessionGeneration === 0;
  useEffect(() => {
    if (!scope || retryingWrong || state.status === "checking") return;
    if (state.status === "finished" || (!resumedRound && !hasProgress && activeType === "all" && !shuffled)) {
      clearPracticeResume(scope);
      return;
    }
    savePracticeResume(scope, { ids: questionIds, index: state.index, activeType, shuffled, flags: Object.keys(flagged) });
  }, [scope, retryingWrong, state, resumedRound, hasProgress, questionIds, activeType, shuffled, flagged]);

  const next = useCallback(() => {
    if (scope && state.status === "revealed" && state.index === questions.length - 1 && answeredCount < questions.length) {
      if (!window.confirm(resume("incomplete", { count: questions.length - answeredCount }))) {
        const targetIndex = questionIds.findIndex((id) => !resultsById.has(id));
        dispatch({ type: "navigate", targetIndex, questionIds });
        return;
      }
    }
    dispatch({ type: "next", total: questions.length, questionIds });
  }, [scope, state, questions.length, answeredCount, resume, questionIds, resultsById]);
  const jumpTo = useCallback(
    (targetIndex: number) => {
      if (state.status === "checking" || state.status === "finished") return;
      setFailed(false);
      dispatch({ type: "navigate", targetIndex, questionIds });
      setGridOpen(false);
    },
    [state.status, questionIds],
  );
  const skip = useCallback(() => {
    setFailed(false);
    dispatch({ type: "skip", questionIds });
  }, [questionIds]);
  const goPrev = useCallback(() => {
    if (state.status === "checking" || state.status === "finished" || state.index <= 0) return;
    setFailed(false);
    dispatch({ type: "navigate", targetIndex: state.index - 1, questionIds });
  }, [state, questionIds]);
  const goNext = useCallback(() => {
    if (state.status === "checking" || state.status === "finished") return;
    setFailed(false);
    if (state.index + 1 >= questions.length) {
      if (state.status === "revealed") next();
      return;
    }
    dispatch({ type: "navigate", targetIndex: state.index + 1, questionIds });
  }, [state, questions.length, questionIds, next]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isDialogOpen()) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      const markerIndex = question
        ? EXAMS[examOfQuestion(question.id)].choiceMarkers.findIndex((marker) => marker.toLowerCase() === event.key.toLowerCase())
        : -1;
      const choice = /^[1-4]$/.test(event.key) ? Number(event.key) : markerIndex + 1;
      if (question && (event.key === "f" || event.key === "F") && markerIndex === -1) {
        event.preventDefault();
        toggleFlag(question.id);
      } else if (question && canMaster && state.status === "revealed" && (event.key === "m" || event.key === "M")) {
        event.preventDefault();
        toggleMastered(question.id);
      } else if (question && state.status === "revealed" && event.key === "Escape") {
        setClosedNotes(question.id);
      } else if (state.status === "answering" && question && choice >= 1) {
        if (choice <= question.choices.length) void choose(choice);
      } else if (state.status === "revealed" && (event.key === "Enter" || event.key === " ")) {
        if (activatesItself(target)) return;
        event.preventDefault();
        next();
      } else if (target?.getAttribute("role") === "separator") {
        return;
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.status, question, choose, next, goPrev, goNext, toggleFlag, toggleMastered, canMaster]);

  const restart = useCallback(
    (onlyWrong: boolean) => {
      if (scope) {
        setRetryingWrong(onlyWrong);
        if (!onlyWrong) setFlagged({});
      }
      if (onlyWrong) {
        const wrongIds = new Set(state.results.filter((result) => !result.correct).map((result) => result.questionId));
        setQuestions(questions.filter((candidate) => wrongIds.has(candidate.id)));
      } else {
        setActiveType("all");
        setShuffled(false);
        setQuestions(initialQuestions);
      }
      setGridOpen(false);
      setStartedAt(Date.now());
      setSessionGeneration((generation) => generation + 1);
      dispatch({ type: "restart" });
    },
    [state.results, questions, initialQuestions, scope],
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
          startedAt={startedAt}
          masteredCount={canMaster ? masteredInRound : null}
          followup={source === "practice" && !omikuji && <GoalFollowup exam={examOfQuestion(initialQuestions[0].id)} level={exitHref.split("/")[2] ?? "all"} userId={scope?.userId ?? null} />}
          nextSectionHref={nextPractice?.href}
          nextSectionLabel={nextPractice?.label}
        />
      </div>
    );
  }
  if (!question) return null;

  const isFlagged = Boolean(flagged[question.id]);
  const exam = EXAMS[examOfQuestion(question.id)];
  const questionLanguage = exam.questionLanguage;
  const hidden = state.status !== "revealed" && hidesTextBeforeAnswer(question);
  const blankMarker = toeicBlankMarker(question);
  const revealed = state.status === "revealed" ? state.result : null;
  const shownChoices = revealed?.choices ?? question.choices;
  const questionTypeLabel = question.questionType === undefined ? null : parseQuestionType(question.questionType);
  const wide = Boolean(question.passage && !question.imageId);
  const evidence = revealed?.evidence ?? [];
  const notesClosed = revealed !== null && closedNotes === question.id;
  const showEvidence = () => {
    setClosedNotes(question.id);
    window.requestAnimationFrame(() => {
      const visible = [...document.querySelectorAll("[data-evidence]")].find((mark) => mark.getClientRects().length > 0);
      visible?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };
  const passageText = (text: string) =>
    highlightEvidence(text, evidence).map((part, index) =>
      part.evidence ? (
        <mark key={index} data-evidence className="rounded-sm bg-[var(--evidence)] text-inherit">
          <Markup text={part.text} lang={questionLanguage} />
        </mark>
      ) : (
        <Markup key={index} text={part.text} lang={questionLanguage} />
      ),
    );

  const nothingLeft = state.results.length === 0 && state.index + 1 >= questions.length;
  const skipOption = state.status !== "answering" ? null : nothingLeft ? { href: exitHref } : { onSkip: skip };

  const choiceState = (number: number): ChoiceState => {
    if (state.status === "checking") return state.choice === number ? "checking" : "idle";
    if (state.status !== "revealed") return "idle";
    if (number === state.result.answer) return state.result.choice === number ? "correct" : "missed";
    if (number === state.result.choice) return "wrong";
    return "dimmed";
  };

  return (
    <div className={`mx-auto flex w-full flex-col gap-5 ${wide ? "max-w-2xl lg:max-w-6xl" : "max-w-2xl"} ${furiganaVisible ? "" : "furigana-hidden"} ${revealed ? "pb-24 md:pb-0" : ""}`}>
      <div className="flex items-center gap-2 sm:gap-3">
        <Link
          href={exitHref}
          aria-label={t("close")}
          title={t("close")}
          className="pressable grid size-11 shrink-0 place-items-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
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
        <button
          type="button"
          onClick={() => setGridOpen((open) => !open)}
          aria-expanded={gridOpen}
          aria-label={t("questionGrid")}
          title={t("questionGrid")}
          className="pressable inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-bold tabular-nums text-[var(--text-primary)]"
        >
          <LayoutGrid className="size-3.5 text-brand-500" aria-hidden />
          {Math.min(state.index + 1, questions.length)}/{questions.length}
        </button>
        <span
          aria-label={t("streak", { count: state.streak })}
          title={t("streak", { count: state.streak })}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold tabular-nums transition-all ${
            state.streak >= 2 ? "scale-100 bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" : "scale-90 text-[var(--text-muted)]"
          }`}
        >
          <Flame className="size-4" aria-hidden />
          {state.streak}
        </span>
        <button
          type="button"
          onClick={() => setLargeText((prev) => !prev)}
          aria-pressed={largeText}
          aria-label={t("fontSize")}
          title={t("fontSize")}
          className={`pressable grid size-11 shrink-0 place-items-center rounded-full ${
            largeText
              ? "bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
          }`}
        >
          <ALargeSmall className="size-5" aria-hidden />
        </button>
        {questionLanguage === "ja" && (
          <button
            type="button"
            onClick={() => setFuriganaVisible(!furiganaVisible)}
            aria-pressed={furiganaVisible}
            aria-label={furiganaVisible ? t("furiganaHide") : t("furiganaShow")}
            title={furiganaVisible ? t("furiganaHide") : t("furiganaShow")}
            className="pressable grid size-11 shrink-0 place-items-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <FuriganaIcon visible={furiganaVisible} />
          </button>
        )}
      </div>

      {resumedRound && answeredCount === 0 && (
        <p className="text-sm text-[var(--text-secondary)]">{resume("restored")}</p>
      )}

      {!omikuji && (availableTypes.length >= 2 || initialQuestions.length >= 6) && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {availableTypes.length >= 2 && (
            <>
              <button
                type="button"
                onClick={() => applyFilter("all", shuffled)}
                aria-pressed={activeType === "all"}
                disabled={!!scope && state.status === "checking"}
                className={`pressable min-h-11 shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                  activeType === "all"
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                }`}
              >
                {t("allTypes")}
              </button>
              {availableTypes.map((typeKey) => (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => applyFilter(typeKey, shuffled)}
                  aria-pressed={activeType === typeKey}
                  disabled={!!scope && state.status === "checking"}
                  className={`pressable min-h-11 shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                    activeType === typeKey
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                  }`}
                >
                  {t(`types.${typeKey}`)}
                </button>
              ))}
            </>
          )}
          {initialQuestions.length >= 6 && (
            <button
              type="button"
              onClick={() => applyFilter(activeType, !shuffled)}
              disabled={!!scope && state.status === "checking"}
              aria-pressed={shuffled}
              className={`pressable ms-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${
                shuffled
                  ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
              }`}
            >
              <Shuffle className="size-3.5" aria-hidden />
              {shuffled ? t("shuffled") : t("shuffle")}
            </button>
          )}
        </div>
      )}

      {gridOpen && (
        <div className="card max-h-56 overflow-y-auto p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {questions.map((item, idx) => {
              const isCurrent = idx === state.index;
              const saved = resultsById.get(item.id);
              const isMarked = Boolean(flagged[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpTo(idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`pressable relative grid size-9 place-items-center rounded-xl border text-xs font-extrabold tabular-nums ${
                    isCurrent
                      ? "border-brand-500 bg-brand-500 text-white"
                      : saved?.correct
                        ? "border-success-500/60 bg-success-500/15 text-success-600 dark:text-success-500"
                        : saved
                          ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {idx + 1}
                  {isMarked && <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-amber-400" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        key={`${sessionGeneration}:${question.id}`}
        ref={paneGrid}
        className={`flex flex-col gap-5 ${wide ? "lg:grid lg:items-start lg:gap-3" : ""}`}
        style={wide ? ({ gridTemplateColumns: `minmax(0, ${split}fr) 14px minmax(0, ${100 - split}fr)` } as CSSProperties) : undefined}
      >
        {wide && question.passage && (
          <section aria-label={t("passage")} className="card hidden animate-rise p-6 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
            <p className="mb-3 text-sm font-semibold text-[var(--text-muted)]">{t("passage")}</p>
            <span lang={questionLanguage} className={`block leading-loose whitespace-pre-line ${largeText ? "text-xl" : "text-lg"}`}>
              {(blankMarker ? question.passage.split(blankMarker) : [question.passage]).map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && <mark className="rounded-md bg-brand-500 px-1.5 font-bold text-white">{blankMarker}</mark>}
                  {passageText(part)}
                </Fragment>
              ))}
            </span>
          </section>
        )}
        {wide && <PaneDivider label={t("resizePanes")} container={paneGrid} />}
        <div className={`flex min-w-0 flex-col gap-5 ${wide ? "lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:px-1 lg:pb-2" : ""}`}>
        <div className="flex animate-rise flex-col gap-5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <OriginChip questionId={question.id} />
            {questionTypeLabel !== null && (
              <span className="rounded-lg bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold">
                {t(`types.${questionTypeLabel}`)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => toggleFlag(question.id)}
            aria-pressed={isFlagged}
            className={`pressable inline-flex min-h-11 items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold ${
              isFlagged
                ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <Flag className="size-3.5" aria-hidden />
            {isFlagged ? t("flagged") : t("flag")}
          </button>
        </div>
        {question.imageId && (
          <SceneImage
            key={`${sessionGeneration}:${question.id}`}
            imageId={question.imageId}
            questionId={question.id}
            scene={question.passage ?? revealed?.scene ?? null}
            lang={questionLanguage}
          />
        )}
        {question.passage && !question.imageId && (
          <details open className={`card group p-4 ${wide ? "lg:hidden" : ""}`}>
            <summary className="cursor-pointer list-none text-sm font-semibold text-[var(--text-muted)]">{t("passage")}</summary>
            <span lang={questionLanguage} className={`mt-3 block leading-loose ${largeText ? "text-xl" : "text-lg"}`}>
              {(blankMarker ? question.passage.split(blankMarker) : [question.passage]).map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && (
                    <mark className="rounded-md bg-brand-500 px-1.5 font-bold text-white">{blankMarker}</mark>
                  )}
                  {passageText(part)}
                </Fragment>
              ))}
            </span>
          </details>
        )}
        {question.readingAudioId && <AudioPlayer audioId={question.readingAudioId} variant="reading" />}
        {question.audioId && (
          <AudioPlayer audioId={question.audioId} fallback={question.known && <AudioNotice reason="failed" skip={skipOption} />} />
        )}
        {question.known && question.section === "LIS" && !question.audioId && <AudioNotice reason="notSaved" skip={skipOption} />}
        {hidden && (
          <p className="text-sm font-semibold text-[var(--text-secondary)]">{t("blindHint")}</p>
        )}
        {question.stem && !hidden && (
          <QuestionStem
            stem={question.stem}
            questionType={question.questionType}
            lang={questionLanguage}
            className={`block leading-loose font-medium ${largeText ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"}`}
          />
        )}
        <div className="flex flex-col gap-3">
          {shownChoices.map((choice, index) => {
            const number = index + 1;
            const choiceStateValue = choiceState(number);
            return (
              <ChoiceButton
                key={number}
                marker={exam.choiceMarkers[index]}
                text={hidden ? null : choice}
                lang={questionLanguage}
                state={choiceStateValue}
                tag={choiceStateValue === "wrong" ? t("yourAnswer") : choiceStateValue === "correct" || choiceStateValue === "missed" ? t("rightTag") : undefined}
                label={t("choiceLabel", { number: exam.choiceMarkers[index] })}
                disabled={state.status !== "answering"}
                burstSeed={choiceStateValue === "correct" ? state.results.length : null}
                onChoose={() => void choose(number)}
              />
            );
          })}
        </div>
        {failed && (
          <p role="alert" className="rounded-xl bg-danger-500/15 px-4 py-3 text-sm text-[var(--text-danger)]">
            {t("error")}
          </p>
        )}
        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={goPrev}
            disabled={state.status === "checking" || state.index <= 0}
            className="pressable inline-flex h-12 min-w-28 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {t("prev")}
          </button>
          <span className="hidden flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-muted)] sm:flex">
            <span className="inline-flex items-center gap-1"><Keycap>{exam.choiceMarkers[0]}</Keycap>–<Keycap>{exam.choiceMarkers[shownChoices.length - 1]}</Keycap>{t("keyAnswer")}</span>
            <span className="inline-flex items-center gap-1"><Keycap>Enter</Keycap>{t("keyNext")}</span>
            <span className="inline-flex items-center gap-1"><Keycap>←</Keycap><Keycap>→</Keycap>{t("keyMove")}</span>
            <span className="inline-flex items-center gap-1"><Keycap>F</Keycap>{t("keyFlag")}</span>
            {canMaster && <span className="inline-flex items-center gap-1"><Keycap>M</Keycap>{t("keyMastered")}</span>}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={state.status === "checking" || (state.index + 1 >= questions.length && state.status !== "revealed")}
            className="pressable inline-flex h-12 min-w-28 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-40"
          >
            {state.index + 1 >= questions.length && state.status === "revealed" ? t("finish") : t("nextQuestion")}
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        </div>
      {state.status === "revealed" && (
        <div className={`fixed inset-x-0 bottom-0 z-50 animate-sheet md:static md:z-auto ${notesClosed ? "hidden md:block" : ""}`}>
          <div className="mx-auto flex max-h-[78dvh] max-w-2xl flex-col rounded-t-3xl border-[length:var(--card-border-width)] border-b-0 border-[var(--border-strong)] bg-[var(--surface-card)] md:max-h-none md:rounded-3xl md:border-b-[length:var(--card-border-width)] md:shadow-[var(--card-shadow)]">
            <div className="flex items-start gap-3 px-5 pt-5 pb-3">
              <WasureFace
                mood={state.result.correct ? "hungry" : "happy"}
                className={`size-12 shrink-0 origin-bottom ${state.result.correct ? "animate-wasure-starve" : "wasure-chomp animate-wasure-gulp"}`}
              />
              <div className="min-w-0 flex-1" role="status">
                <p className={`text-xl font-extrabold ${state.result.correct ? "text-success-600 dark:text-success-500" : "text-[var(--text-danger)]"}`}>
                  {state.result.correct ? t("correctTitle") : t("wrongTitle", { number: exam.choiceMarkers[state.result.answer - 1] })}
                </p>
                <p lang="ja" className="text-sm font-medium text-[var(--text-secondary)]">
                  {state.result.correct ? cheer : play("revival.body")}
                </p>
              </div>
              {state.result.correct && gained > 0 && (
                <span className="inline-flex shrink-0 animate-pop items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-2.5 py-1 text-sm font-extrabold tabular-nums text-[var(--highlight-text)]">
                  <Sparkles className="size-4" aria-hidden />
                  {gained === REVIVAL_XP && <span>{play("revival.double")}</span>}
                  <span>+{play("goal.xp", { count: gained })}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setClosedNotes(question.id)}
                aria-label={t("hideNotes")}
                title={t("hideNotes")}
                className="pressable -me-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] md:hidden"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 md:overflow-visible">
              <AnswerNotes
                key={state.result.questionId}
                result={state.result}
                terms={state.result.terms ?? lateTerms[question.id] ?? null}
                markers={exam.choiceMarkers}
                questionLanguage={questionLanguage}
              >
                {evidence.length > 0 && question.passage && (
                  <button
                    type="button"
                    onClick={showEvidence}
                    className="mt-2 flex min-h-11 items-center gap-1.5 text-sm font-bold text-[var(--text-primary)] underline decoration-[var(--evidence)] decoration-4 underline-offset-4"
                  >
                    <Quote className="size-4" aria-hidden />
                    {t("evidence")}
                  </button>
                )}
              </AnswerNotes>
              {state.result.transcript && (
                <details
                  key={state.result.questionId}
                  className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
                    <FileText className="size-3.5 text-brand-500" aria-hidden />
                    {t("transcript")}
                  </summary>
                  <Markup
                    text={state.result.transcript}
                    lang={questionLanguage}
                    className="mt-2 block max-h-44 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]"
                  />
                </details>
              )}
              {aiFollowup && <AiFollowup key={state.result.questionId} questionId={state.result.questionId} />}
              {canMaster && <p className="mt-3 text-xs text-[var(--text-secondary)]">{t(mastered.has(question.id) ? "masteredOn" : "masteredHint")}</p>}
            </div>
            <div className="flex items-stretch gap-2 border-t border-[var(--border-subtle)] px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:border-t-0 md:pt-0 md:pb-5">
              <button
                type="button"
                onClick={next}
                ref={focusQuietly}
                className={`pressable pop flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl text-lg font-bold text-white ${
                  state.result.correct ? "bg-success-500" : "bg-brand-500"
                }`}
              >
                {state.index + 1 >= questions.length ? t("finish") : t("next")}
                <ArrowRight className="size-5" aria-hidden />
              </button>
              {canMaster && (
                <button
                  type="button"
                  onClick={() => toggleMastered(question.id)}
                  aria-pressed={mastered.has(question.id)}
                  className={`pressable inline-flex h-14 max-w-1/2 items-center justify-center gap-2 rounded-2xl border-2 px-3 text-sm leading-tight font-bold sm:px-4 sm:text-base ${
                    mastered.has(question.id)
                      ? "border-success-600 bg-[var(--sheet-correct)] text-success-600"
                      : "border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  }`}
                >
                  <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden />
                  {mastered.has(question.id) ? t("unmaster") : t("master")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {notesClosed && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex animate-sheet gap-2 border-t-[length:var(--card-border-width)] border-[var(--border-strong)] bg-[var(--surface-card)] px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
          <button
            type="button"
            onClick={() => setClosedNotes(null)}
            className="pressable inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--border-strong)] bg-[var(--surface-card)] px-3 font-bold text-[var(--text-primary)]"
          >
            <ChevronUp className="size-5" aria-hidden />
            {t("showNotes")}
          </button>
          <button
            type="button"
            onClick={next}
            ref={focusQuietly}
            className="pressable pop inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-3 text-lg font-bold text-white"
          >
            {state.status === "revealed" && state.index + 1 >= questions.length ? t("finish") : t("next")}
            <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
        </div>
      </div>

    </div>
  );
}
