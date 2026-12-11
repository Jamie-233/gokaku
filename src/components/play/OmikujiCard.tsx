"use client";

import { ArrowRight, X } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EXAM_ICONS } from "@/components/exams/examIcons";
import { Burst } from "@/components/fx/Burst";
import { WasureFace, type WasureMood } from "@/components/wasure/WasureFace";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { OMIKUJI_SIZE, dailyFortune, type Fortune } from "@/practice/play";
import { jstDay } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";

const EXAM: ExamId = "jlpt";
const FOCUSABLE = "a[href], button:not([disabled])";

const FORTUNE_FACE: Record<Fortune, { kanji: string; mood: WasureMood }> = {
  daikichi: { kanji: "大吉", mood: "hungry" },
  chukichi: { kanji: "中吉", mood: "neutral" },
  shokichi: { kanji: "小吉", mood: "hungry" },
  kichi: { kanji: "吉", mood: "happy" },
};

const BITE_MS = 1000;
const CRACK_MS = 700;

type DrawPhase = "closed" | "biting" | "cracking" | "revealed";
type CookieState = "whole" | "cracking" | "open";

const INK = "#222222";
const LEFT_EDGE = "M110 26 C72 26 22 54 18 114 C46 100 82 98 110 120";
const RIGHT_EDGE = "M110 26 C148 26 198 54 202 114 C174 100 138 98 110 120";

function lobeStyle(side: "left" | "right", state: CookieState): CSSProperties {
  const base: CSSProperties = { transformBox: "fill-box", transformOrigin: side === "left" ? "100% 100%" : "0% 100%" };
  if (state === "cracking") return { ...base, animation: `cookie-${side} ${CRACK_MS}ms cubic-bezier(0.2, 1.2, 0.4, 1) both` };
  if (state === "open") return { ...base, transform: side === "left" ? "translate(-26px, 10px) rotate(-24deg)" : "translate(26px, 10px) rotate(24deg)" };
  return base;
}

function slipStyle(state: CookieState): CSSProperties {
  if (state === "cracking") return { animation: `cookie-slip ${CRACK_MS}ms ease-out both` };
  if (state === "open") return { transform: "translateY(-34px)" };
  return {};
}

function FortuneCookie({ state, className, style }: { state: CookieState; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 220 150" className={`overflow-visible ${className ?? ""}`} style={style} aria-hidden>
      <g style={slipStyle(state)}>
        <rect x={92} y={104} width={40} height={30} rx={2} fill="#FFF9EF" stroke={INK} strokeWidth={2.5} transform="rotate(-6 112 119)" />
        <path d="M100 124 H124" stroke="#D55C13" strokeWidth={2.5} strokeLinecap="round" transform="rotate(-6 112 119)" />
      </g>
      {(["left", "right"] as const).map((side) => (
        <g key={side} style={lobeStyle(side, state)}>
          <path d={`${side === "left" ? LEFT_EDGE : RIGHT_EDGE} Z`} fill="#F4B860" />
          <path
            d={side === "left" ? "M38 80 C48 58 66 44 86 38" : "M182 80 C172 58 154 44 134 38"}
            fill="none"
            stroke="#FFE2A8"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <path
            d={side === "left" ? "M50 104 C60 70 84 52 110 52" : "M170 104 C160 70 136 52 110 52"}
            fill="none"
            stroke="#C98A3A"
            strokeWidth={5}
            strokeLinecap="round"
          />
          <path d={side === "left" ? LEFT_EDGE : RIGHT_EDGE} fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

type FortuneSlipProps = {
  fortune: Fortune;
  fortuneLabel: string;
  line: string;
  examLabel: string;
};

function FortuneSlip({ fortune, fortuneLabel, line, examLabel }: FortuneSlipProps) {
  const face = FORTUNE_FACE[fortune];
  return (
    <div
      className="relative w-[min(21rem,86vw)] border-[3px] border-[#1c2333] bg-[#fff9ef] px-6 pt-5 pb-6 text-[#1c2333] shadow-[0_28px_60px_rgba(0,0,0,0.5)]"
      style={{ animation: "cookie-unroll 0.55s cubic-bezier(0.2, 1.15, 0.35, 1) both" }}
    >
      <div className="pointer-events-none absolute inset-2 border border-dashed border-[#D55C13]/60" aria-hidden />
      <WasureFace
        mood={face.mood}
        className="absolute -end-7 -top-12 size-24 rotate-12 animate-wasure-idle"
      />
      <div className="relative flex items-center gap-2 text-xs font-bold text-[#6b4a2b]">
        <Image src={EXAM_ICONS[EXAM]} alt="" aria-hidden unoptimized className="size-6 rounded-md border-2 border-[#1c2333]" />
        <span>{examLabel}</span>
      </div>
      <p lang="ja" aria-hidden className="relative mt-3 text-center font-serif text-6xl font-black tracking-[0.18em] text-brand-600">
        {face.kanji}
      </p>
      <p className={fortuneLabel === face.kanji ? "sr-only" : "relative mt-1 text-center text-sm font-bold text-[#6b4a2b]"}>{fortuneLabel}</p>
      <p className="relative mt-3 text-center text-sm leading-relaxed font-semibold">{line}</p>
    </div>
  );
}

type OmikujiStageProps = {
  phase: Exclude<DrawPhase, "closed">;
  fortune: Fortune;
  fortuneLabel: string;
  line: string;
  level: string;
  title: string;
  startLabel: string;
  closeLabel: string;
  examLabel: string;
  onClose: () => void;
};

function OmikujiStage({ phase, fortune, fortuneLabel, line, level, title, startLabel, closeLabel, examLabel, onClose }: OmikujiStageProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase === "revealed") closeRef.current?.focus();
    else dialogRef.current?.focus();
  }, [phase]);

  const keepFocusInside = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={keepFocusInside}
      onClick={phase === "revealed" ? onClose : undefined}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/55 p-6 outline-none backdrop-blur-[4px]"
      style={{ animation: "omikuji-backdrop 0.22s ease-out both" }}
    >
      {phase === "revealed" && (
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="pressable fixed end-5 top-5 grid size-11 place-items-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-md hover:bg-black/65"
        >
          <X className="size-5" aria-hidden />
        </button>
      )}

      {phase !== "revealed" ? (
        <div className="relative flex flex-col items-center justify-center">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-16 rounded-full [background:radial-gradient(circle,rgba(255,180,90,0.36)_0%,transparent_68%)]"
            style={{ animation: "omikuji-glow 1.1s ease-out both" }}
          />
          <div
            className={`relative z-10 ${phase === "biting" ? "wasure-chomp" : ""}`}
            style={phase === "biting" ? { animation: `cookie-lunge ${BITE_MS}ms ease-in-out both` } : undefined}
          >
            <WasureFace mood="hungry" className="size-36 sm:size-44" />
          </div>
          <FortuneCookie
            state={phase === "biting" ? "whole" : "cracking"}
            className="-mt-6 w-56 drop-shadow-[0_20px_28px_rgba(0,0,0,0.45)] sm:w-64"
            style={phase === "biting" ? { animation: `cookie-wobble ${BITE_MS}ms ease-in-out both` } : undefined}
          />
          {phase === "cracking" && <Burst seed={7} count={18} />}
        </div>
      ) : (
        <div onClick={(event) => event.stopPropagation()} className="relative flex flex-col items-center gap-7">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-24 -z-10 [background:repeating-conic-gradient(from_0deg_at_50%_45%,rgba(255,180,90,0.24)_0deg_7deg,transparent_7deg_20deg)] [mask-image:radial-gradient(circle,black_25%,transparent_72%)]"
            style={{ animation: "omikuji-glow 0.8s ease-out both" }}
          />
          <Burst seed={11} count={36} />
          <FortuneSlip fortune={fortune} fortuneLabel={fortuneLabel} line={line} examLabel={examLabel} />
          <Link
            href={`/${EXAM}/${level}/omikuji`}
            onClick={onClose}
            className="pressable pop inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-7 text-base font-bold text-white shadow-[0_14px_30px_rgba(0,0,0,0.4)]"
          >
            {startLabel}
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      )}
    </div>,
    document.body,
  );
}

export function OmikujiCard({ expanded = false }: { expanded?: boolean } = {}) {
  const t = useTranslations("play.omikuji");
  const examsT = useTranslations("play.exams");
  const wasureT = useTranslations("wasure");
  const [progress] = useProgress();
  const now = useNow();
  const [drawn, setDrawn] = useState(false);
  const [phase, setPhase] = useState<DrawPhase>("closed");
  const timersRef = useRef<number[]>([]);
  const triggerRef = useRef<HTMLElement | null>(null);
  const redrawRef = useRef<HTMLButtonElement>(null);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const closeStage = useCallback(() => {
    clearTimers();
    setPhase("closed");
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (phase !== "closed") return;
    const trigger = triggerRef.current;
    triggerRef.current = null;
    if (!trigger) return;
    (trigger.isConnected ? trigger : redrawRef.current)?.focus();
  }, [phase]);

  useEffect(() => {
    if (phase === "closed") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && phase === "revealed") closeStage();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, closeStage]);

  if (now === null) return <div className={`card ${expanded ? "h-44" : "h-[248px]"}`} aria-hidden />;

  const day = jstDay(now);
  const level = progress.goal ?? "n5";
  const stamped = progress.stamps[day] === true;
  const fortune = dailyFortune(day);
  const fortuneLabel = t(`fortunes.${fortune}`);
  const line = t(`lines.${fortune}`, { name: wasureT("name"), count: OMIKUJI_SIZE });
  const examLabel = t("level", { exam: examsT(EXAM), level: level.toUpperCase() });

  const startDraw = () => {
    clearTimers();
    if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setDrawn(true);
      setPhase("revealed");
      return;
    }
    setPhase("biting");
    const t1 = window.setTimeout(() => setPhase("cracking"), BITE_MS);
    const t2 = window.setTimeout(() => {
      setDrawn(true);
      setPhase("revealed");
    }, BITE_MS + CRACK_MS);
    timersRef.current = [t1, t2];
  };

  return (
    <>
      <section aria-labelledby="omikuji-title" className="card relative flex flex-col items-center gap-3 overflow-hidden p-5 text-center">
        <div className="flex w-full items-center justify-between">
          <h2 id="omikuji-title" className="scroll-mt-24 text-lg font-extrabold">{t("title")}</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] py-0.5 ps-1 pe-2.5 text-xs font-bold text-[var(--text-secondary)]">
            <Image src={EXAM_ICONS[EXAM]} alt="" aria-hidden unoptimized className="size-5 rounded-full" />
            {examLabel}
          </span>
        </div>

        {stamped ? (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:justify-center sm:gap-5 sm:text-start" : ""}`}>
            <span aria-hidden className="mt-2 grid size-24 shrink-0 rotate-[-12deg] animate-slam place-items-center rounded-full border-4 border-stamp-600 font-serif text-5xl font-bold text-stamp-600 sm:mt-0">
              合
            </span>
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{t("done")}</p>
              <p className="text-sm text-[var(--text-secondary)]">{t("doneBody")}</p>
            </div>
          </div>
        ) : drawn ? (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-start" : ""}`}>
            <button
              ref={redrawRef}
              type="button"
              onClick={startDraw}
              aria-label={t("shake")}
              className="mt-1 flex animate-pop cursor-pointer items-center gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <span lang="ja" aria-hidden className="shrink-0 font-serif text-4xl font-black text-brand-500">{FORTUNE_FACE[fortune].kanji}</span>
              <span className="sr-only">{fortuneLabel}</span>
              <span className="text-sm text-[var(--text-secondary)]">{line}</span>
            </button>
            <Link
              href={`/${EXAM}/${level}/omikuji`}
              className={`pressable pop mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 font-bold text-white ${expanded ? "sm:mt-0 sm:w-auto sm:min-w-48 sm:shrink-0 sm:px-6" : ""}`}
            >
              {t("start", { count: OMIKUJI_SIZE })}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        ) : (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-start" : ""}`}>
            <div className={`flex flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:gap-5" : ""}`}>
              <button type="button" onClick={startDraw} aria-label={t("shake")} className="group pressable relative shrink-0 cursor-pointer pt-3">
                <FortuneCookie state="whole" className="w-28 transition-transform duration-300 group-hover:-rotate-6" />
                <WasureFace mood="hungry" className="absolute -end-5 -top-1 size-12 rotate-12" />
              </button>
              <p className="text-sm text-[var(--text-secondary)]">{t("body", { name: wasureT("name"), count: OMIKUJI_SIZE })}</p>
            </div>
            <button
              type="button"
              onClick={startDraw}
              className={`pressable pop h-12 w-full shrink-0 rounded-2xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] ${expanded ? "sm:w-auto sm:min-w-44 sm:px-6" : ""}`}
            >
              {t("shake")}
            </button>
          </div>
        )}
      </section>

      {phase !== "closed" && typeof document !== "undefined" && (
        <OmikujiStage
          phase={phase}
          fortune={fortune}
          fortuneLabel={fortuneLabel}
          line={line}
          level={level}
          title={t("title")}
          startLabel={t("start", { count: OMIKUJI_SIZE })}
          closeLabel={t("close")}
          examLabel={examLabel}
          onClose={closeStage}
        />
      )}
    </>
  );
}
