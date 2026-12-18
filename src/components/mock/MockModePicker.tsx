"use client";

import { BookOpen, Compass, Headphones, Hourglass, Lock, LogIn, Timer, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ExamModeAccess } from "@/domain/mockAccess";
import { mockPath, type MockTarget } from "@/domain/mockExam";
import { MOCK_MODES, type MockMode } from "@/domain/mockMode";
import { Link } from "@/i18n/navigation";
import type { MockPart } from "@/server/mockContent";

type MockModePickerProps = {
  target: MockTarget;
  title: string;
  parts: MockPart[];
  examAccess: ExamModeAccess;
  busy: MockMode | null;
  error: "denied" | "failed" | "paperChanged" | "voided" | null;
  onChoose: (mode: MockMode) => void;
};

const MODE_ICON: Record<MockMode, LucideIcon> = { study: BookOpen, exam: Timer };
const POINT_ICONS: { key: "pointTime" | "pointNav" | "pointAudio"; icon: LucideIcon }[] = [
  { key: "pointTime", icon: Hourglass },
  { key: "pointNav", icon: Compass },
  { key: "pointAudio", icon: Headphones },
];

export function MockModePicker({ target, title, parts, examAccess, busy, error, onChoose }: MockModePickerProps) {
  const t = useTranslations("mock");
  const levelT = useTranslations("level");
  const locale = useLocale();
  const totalMinutes = parts.reduce((sum, part) => sum + part.minutes, 0);
  const toeic = target.exam === "toeic";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1.5 text-center">
        <p className="text-sm font-bold text-[var(--text-secondary)]">{title}</p>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{t("chooseTitle")}</h1>
        <p className="text-sm text-[var(--text-muted)]">{toeic ? t("toeic.chooseBody") : t("chooseBody")}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {MOCK_MODES.map((mode) => {
          const Icon = MODE_ICON[mode];
          const examBlocked = mode === "exam" && examAccess.kind !== "unlimited" && examAccess.kind !== "free";
          return (
            <section key={mode} className="card flex flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
                  <Icon className="size-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold">{t(`modes.${mode}.name`)}</h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {toeic && mode === "exam" ? t("toeic.examSummary") : t(`modes.${mode}.summary`)}
                  </p>
                </div>
              </div>
              <ul className="flex flex-col gap-2.5 text-sm">
                {POINT_ICONS.map(({ key, icon: PointIcon }) => (
                  <li key={key} className="flex items-start gap-2.5">
                    <PointIcon className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
                    <span>{t(`modes.${mode}.${key}`)}</span>
                  </li>
                ))}
              </ul>
              {mode === "exam" && (
                <ol className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs">
                  {parts.map((part) => (
                    <li key={part.key} className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[var(--text-secondary)]">{levelT(`examParts.${part.key}`)}</span>
                      <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">{levelT("minutes", { minutes: part.minutes })}</span>
                    </li>
                  ))}
                  <li className="mt-1 border-t border-[var(--border-subtle)] pt-1.5 text-end font-bold tabular-nums">
                    {t("totalTime", { minutes: totalMinutes })}
                  </li>
                </ol>
              )}
              {mode === "exam" && examAccess.kind === "free" && (
                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                  {t(toeic ? "toeic.freeLeft" : "examAccess.freeLeft", { remaining: examAccess.remaining, total: examAccess.total })}
                </p>
              )}
              {mode === "exam" && examAccess.kind === "signIn" && (
                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                  {examAccess.total === null
                    ? t("examAccess.signInUnlimited")
                    : t(toeic ? "toeic.signInNote" : "examAccess.signInNote", { total: examAccess.total })}
                </p>
              )}
              {mode === "exam" && examAccess.kind === "usedUp" && (
                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                  {t(toeic ? "toeic.usedUpNote" : "examAccess.usedUpNote", { total: examAccess.total })}
                </p>
              )}
              {examBlocked ? (
                examAccess.kind === "signIn" ? (
                  <Link
                    href={`/login?next=/${locale}${mockPath(target)}`}
                    className="pressable pop mt-auto inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white"
                  >
                    <LogIn className="size-4" aria-hidden />
                    {t("examAccess.signInCta")}
                  </Link>
                ) : (
                  <Link
                    href="/pricing"
                    className="pressable pop mt-auto inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white"
                  >
                    <Lock className="size-4" aria-hidden />
                    {t("examAccess.unlockCta")}
                  </Link>
                )
              ) : (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => onChoose(mode)}
                  className={`pressable pop mt-auto inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 font-bold disabled:opacity-60 ${
                    mode === "exam"
                      ? "bg-brand-500 text-white"
                      : "border border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="size-4" aria-hidden />
                  {t(`modes.${mode}.start`)}
                </button>
              )}
            </section>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-danger-500/15 px-4 py-3 text-center text-sm font-semibold text-[var(--text-danger)]">
          {error === "denied" ? t("startDenied") : error === "failed" ? t("startError") : t(error)}
        </p>
      )}
    </div>
  );
}
