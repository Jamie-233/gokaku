"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { OMIKUJI_SIZE, dailyFortune } from "@/practice/play";
import { jstDay } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";

const FORTUNE_TEXT = { daikichi: "大吉", chukichi: "中吉", shokichi: "小吉", kichi: "吉" } as const;

function OmikujiBox({ shaking }: { shaking: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className={`size-24 origin-bottom ${shaking ? "animate-jiggle" : ""}`} aria-hidden>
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

export function OmikujiCard({ expanded = false }: { expanded?: boolean } = {}) {
  const t = useTranslations("play.omikuji");
  const [progress] = useProgress();
  const now = useNow();
  const [state, setState] = useState<"idle" | "shaking" | "drawn">("idle");
  if (now === null) return <div className={`card ${expanded ? "h-44" : "h-[248px]"}`} aria-hidden />;

  const day = jstDay(now);
  const level = progress.goal ?? "n5";
  const stamped = progress.stamps[day] === true;
  const fortune = FORTUNE_TEXT[dailyFortune(day)];

  const shake = () => {
    setState("shaking");
    window.setTimeout(() => setState("drawn"), 1000);
  };

  return (
    <section aria-labelledby="omikuji-title" className="card relative flex flex-col items-center gap-3 overflow-hidden p-5 text-center">
      <div className="flex w-full items-center justify-between">
        <h2 id="omikuji-title" className="scroll-mt-24 text-lg font-extrabold">{t("title")}</h2>
        <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
          {t("level", { level: level.toUpperCase() })}
        </span>
      </div>

      {stamped ? (
        <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:justify-center sm:gap-5 sm:text-start" : ""}`}>
          <span className="mt-2 grid size-24 shrink-0 rotate-[-12deg] animate-slam place-items-center rounded-full border-4 border-stamp-600 font-serif text-5xl font-bold text-stamp-600 sm:mt-0">
            合
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-semibold">{t("done")}</p>
            <p className="text-sm text-[var(--text-secondary)]">{t("doneBody")}</p>
          </div>
        </div>
      ) : state === "drawn" ? (
        <div className={`flex w-full flex-col items-center gap-3 ${expanded ? "sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-start" : ""}`}>
          <div className="mt-1 flex animate-pop flex-col items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-3 text-[var(--text-primary)] [writing-mode:vertical-rl]">
            <span lang="ja" className="font-serif text-4xl font-bold tracking-widest text-brand-500">{fortune}</span>
          </div>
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
            <button type="button" onClick={shake} disabled={state === "shaking"} aria-label={t("shake")} className="shrink-0 cursor-pointer">
              <OmikujiBox shaking={state === "shaking"} />
            </button>
            <p className="text-sm text-[var(--text-secondary)]">{t("body")}</p>
          </div>
          <button
            type="button"
            onClick={shake}
            disabled={state === "shaking"}
            className={`pressable pop h-12 w-full shrink-0 rounded-2xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-60 ${expanded ? "sm:w-auto sm:min-w-44 sm:px-6" : ""}`}
          >
            {t("shake")}
          </button>
        </div>
      )}
    </section>
  );
}
