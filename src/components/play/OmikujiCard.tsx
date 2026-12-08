"use client";

import { ArrowRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Burst } from "@/components/fx/Burst";
import { Link } from "@/i18n/navigation";
import { OMIKUJI_SIZE, dailyFortune } from "@/practice/play";
import { jstDay } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";

const FORTUNE_TEXT = { daikichi: "大吉", chukichi: "中吉", shokichi: "小吉", kichi: "吉" } as const;
const FOCUSABLE = "a[href], button:not([disabled])";
const STICK_NUMBERS = ["第一番", "第二番", "第三番", "第四番", "第五番", "第六番", "第七番", "第八番", "第九番", "第十番", "第十一番", "第十二番"] as const;

type DrawPhase = "closed" | "shaking" | "dropping" | "revealed";

function stickNumberForDay(day: string): string {
  let hash = 0;
  for (let i = 0; i < day.length; i += 1) {
    hash = (hash * 31 + day.charCodeAt(i)) >>> 0;
  }
  return STICK_NUMBERS[hash % STICK_NUMBERS.length];
}

function OmikujiBox({ className = "size-24" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <rect x={54} y={6} width={9} height={28} rx={2} fill="#e9b872" stroke="#1c2333" strokeWidth={2.5} />
      <path d="M32 30h56l6 80H26z" fill="#e1312f" stroke="#1c2333" strokeWidth={3} strokeLinejoin="round" />
      <rect x={47} y={44} width={26} height={52} rx={3} fill="#fff8ee" stroke="#1c2333" strokeWidth={2} />
      <g fontSize={12} fontWeight={700} fill="#1c2333" textAnchor="middle">
        <text x={60} y={60}>御</text>
        <text x={60} y={75}>神</text>
        <text x={60} y={90}>籤</text>
      </g>
    </svg>
  );
}

function ShrineCylinder({ phase }: { phase: "shaking" | "dropping" }) {
  return (
    <svg
      viewBox="0 0 180 230"
      className="h-56 w-44 overflow-visible drop-shadow-[0_24px_32px_rgba(0,0,0,0.45)] sm:h-64 sm:w-52"
      style={{
        animation:
          phase === "shaking"
            ? "omikuji-shake 1.05s cubic-bezier(0.36, 0.07, 0.19, 0.97) both"
            : "omikuji-tip 0.6s ease-out both",
      }}
      aria-hidden
    >
      <polygon points="48,34 132,34 144,204 36,204" fill="#d92b29" stroke="#1c2333" strokeWidth={4} strokeLinejoin="round" />
      <polygon points="48,34 72,34 64,204 36,204" fill="#b91c1c" opacity={0.45} />
      <polygon points="116,34 132,34 144,204 126,204" fill="#ff7066" opacity={0.28} />
      <rect x={44} y={24} width={92} height={16} rx={5} fill="#b57c3a" stroke="#1c2333" strokeWidth={3.5} />
      <ellipse cx={90} cy={28} rx={9} ry={4} fill="#1c2333" />
      <rect x={34} y={196} width={112} height={18} rx={6} fill="#b57c3a" stroke="#1c2333" strokeWidth={3.5} />
      <rect x={68} y={62} width={44} height={106} rx={5} fill="#fff9ef" stroke="#1c2333" strokeWidth={3} />
      <rect x={73} y={67} width={34} height={96} rx={2} fill="none" stroke="#e1312f" strokeWidth={1.5} />
      <g fontSize={22} fontWeight={800} fill="#1c2333" textAnchor="middle" fontFamily="serif">
        <text x={90} y={96}>御</text>
        <text x={90} y={126}>神</text>
        <text x={90} y={156}>籤</text>
      </g>
    </svg>
  );
}

function BambooStick({ numberLabel }: { numberLabel: string }) {
  return (
    <div
      className="pointer-events-none flex flex-col items-center drop-shadow-[0_14px_20px_rgba(0,0,0,0.45)]"
      style={{ animation: "omikuji-stick 0.6s cubic-bezier(0.2, 0.85, 0.3, 1) both" }}
      aria-hidden
    >
      <div className="flex flex-col items-center rounded-full border-2 border-[#1c2333] bg-[#f4d191] px-2.5 py-3">
        <span className="h-3 w-3 rounded-full bg-[#e1312f]" />
        <span lang="ja" className="mt-2 font-serif text-base font-black tracking-widest text-[#1c2333] [writing-mode:vertical-rl]">
          {numberLabel}
        </span>
      </div>
    </div>
  );
}

type OmikujiStageProps = {
  phase: Exclude<DrawPhase, "closed">;
  fortune: string;
  fortuneLabel: string;
  stickNumber: string;
  level: string;
  title: string;
  startLabel: string;
  closeLabel: string;
  levelLabel: string;
  onClose: () => void;
};

function OmikujiStage({
  phase,
  fortune,
  fortuneLabel,
  stickNumber,
  level,
  title,
  startLabel,
  closeLabel,
  levelLabel,
  onClose,
}: OmikujiStageProps) {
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
            className="pointer-events-none absolute -inset-16 rounded-full [background:radial-gradient(circle,rgba(255,215,106,0.34)_0%,transparent_68%)]"
            style={{ animation: "omikuji-glow 1.1s ease-out both" }}
          />
          <ShrineCylinder phase={phase} />
          {phase === "dropping" && (
            <div className="absolute top-[52%]">
              <BambooStick numberLabel={stickNumber} />
            </div>
          )}
        </div>
      ) : (
        <div
          onClick={(event) => event.stopPropagation()}
          className="relative flex flex-col items-center gap-6"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-24 -z-10 [background:repeating-conic-gradient(from_0deg_at_50%_45%,rgba(255,215,106,0.26)_0deg_7deg,transparent_7deg_20deg)] [mask-image:radial-gradient(circle,black_25%,transparent_72%)]"
            style={{ animation: "omikuji-glow 0.8s ease-out both" }}
          />
          <Burst seed={11} count={36} />
          <div
            className="relative flex min-h-80 w-44 flex-col items-center justify-between border-[3px] border-[#1c2333] bg-[#fff9ef] px-5 py-6 text-[#1c2333] shadow-[0_28px_60px_rgba(0,0,0,0.5)] sm:min-h-96 sm:w-52"
            style={{ animation: "omikuji-unfurl 0.55s cubic-bezier(0.2, 1.15, 0.35, 1) both" }}
          >
            <div className="pointer-events-none absolute inset-2.5 border border-[#e1312f]/70" aria-hidden />
            <div className="relative flex w-full items-center justify-between text-[11px] font-bold text-[#8c3b38]">
              <span lang="ja" aria-hidden>{stickNumber}</span>
              <span>{levelLabel}</span>
            </div>
            <div className="relative flex flex-col items-center py-4">
              <span lang="ja" aria-hidden className="mb-3 text-xs font-bold tracking-[0.35em] text-[#b91c1c]">
                御神籤
              </span>
              <span
                lang="ja"
                aria-hidden
                className="font-serif text-6xl font-black tracking-[0.22em] text-[#d62422] [writing-mode:vertical-rl] sm:text-7xl"
              >
                {fortune}
              </span>
              <span className="sr-only">{fortuneLabel}</span>
            </div>
          </div>
          <Link
            href={`/jlpt/${level}/omikuji`}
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
  const fortuneKey = dailyFortune(day);
  const fortune = FORTUNE_TEXT[fortuneKey];
  const stickNumber = stickNumberForDay(day);

  const startDraw = () => {
    clearTimers();
    if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setDrawn(true);
      setPhase("revealed");
      return;
    }
    setPhase("shaking");
    const t1 = window.setTimeout(() => setPhase("dropping"), 1050);
    const t2 = window.setTimeout(() => {
      setDrawn(true);
      setPhase("revealed");
    }, 1680);
    timersRef.current = [t1, t2];
  };

  return (
    <>
      <section aria-labelledby="omikuji-title" className="card relative flex flex-col items-center gap-3 overflow-hidden p-5 text-center">
        <div className="flex w-full items-center justify-between">
          <h2 id="omikuji-title" className="scroll-mt-24 text-lg font-extrabold">{t("title")}</h2>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
            {t("level", { level: level.toUpperCase() })}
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
              className="mt-1 flex animate-pop cursor-pointer flex-col items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-3 text-[var(--text-primary)] [writing-mode:vertical-rl] hover:bg-[var(--surface-hover)]"
            >
              <span lang="ja" className="font-serif text-4xl font-bold tracking-widest text-brand-500">{fortune}</span>
            </button>
            <Link
              href={`/jlpt/${level}/omikuji`}
              className={`pressable pop mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 font-bold text-white ${expanded ? "sm:mt-0 sm:w-auto sm:min-w-48 sm:px-6" : ""}`}
            >
              {t("start", { count: OMIKUJI_SIZE })}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        ) : (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-start" : ""}`}>
            <div className={`flex flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:gap-5" : ""}`}>
              <button type="button" onClick={startDraw} aria-label={t("shake")} className="pressable shrink-0 cursor-pointer">
                <OmikujiBox />
              </button>
              <p className="text-sm text-[var(--text-secondary)]">{t("body")}</p>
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
          fortuneLabel={t(`fortunes.${fortuneKey}`)}
          stickNumber={stickNumber}
          level={level}
          title={t("title")}
          startLabel={t("start", { count: OMIKUJI_SIZE })}
          closeLabel={t("close")}
          levelLabel={t("level", { level: level.toUpperCase() })}
          onClose={closeStage}
        />
      )}
    </>
  );
}
