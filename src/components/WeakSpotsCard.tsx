"use client";

import { ArrowRight, Lock, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { mistakesHref, parseMistakeFilter, type MistakeFilter } from "@/practice/mistakeFilter";
import { useProgress } from "@/practice/useLearner";
import { localWeakSpot, practiceHref, typeKey, type QuestionType, type WeakSpotsView } from "@/practice/weakSpots";

function mistakeFilterOf(type: QuestionType): MistakeFilter | null {
  if (type.exam === "jlpt") return parseMistakeFilter("jlpt", { level: type.level, section: type.section });
  if (type.exam === "toeic" && type.part !== undefined) return { exam: "toeic", part: type.part };
  return null;
}

function WeakSpotRow({ type, detail, accuracy }: { type: QuestionType; detail: string | null; accuracy: number | null }) {
  const t = useTranslations("weakSpots");
  const sections = useTranslations("sections");
  const toeicT = useTranslations("toeic");
  const mistakeFilter = mistakeFilterOf(type);
  const label =
    type.exam === "toeic"
      ? type.part === undefined
        ? `TOEIC · ${toeicT(`sections.${type.section as "LIS" | "REA"}`)}`
        : `TOEIC · ${toeicT(`parts.${type.part}.name`)}`
      : `${type.level.toUpperCase()} · ${sections(`${type.section}.name` as Parameters<typeof sections>[0])}`;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-extrabold">{label}</p>
          {detail && <p className="text-[11px] tabular-nums text-[var(--text-muted)]">{detail}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {mistakeFilter && (
            <Link
              href={mistakesHref(type.exam, mistakeFilter)}
              className="pressable inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)]"
            >
              {t("mistakes")}
            </Link>
          )}
          <Link
            href={practiceHref(type)}
            className="pressable inline-flex items-center gap-1 rounded-full bg-brand-500 px-3.5 py-2 text-xs font-bold text-white"
          >
            {t("practice")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
      {accuracy !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${accuracy}%` }} />
        </div>
      )}
    </li>
  );
}

function CardShell({ hint, children }: { hint: string; children: React.ReactNode }) {
  const t = useTranslations("weakSpots");
  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
          <Target className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="text-base font-extrabold">{t("title")}</h2>
          <p className="text-xs text-[var(--text-muted)]">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function WeakSpotsCard({ cloud, exam }: { cloud: WeakSpotsView | null; exam?: ExamId }) {
  const t = useTranslations("weakSpots");
  const [progress] = useProgress();

  if (!cloud) {
    const spot = localWeakSpot(Object.values(progress.reviews), exam);
    if (!spot) return null;
    return (
      <CardShell hint={t("localHint")}>
        <ul className="flex flex-col gap-2">
          <WeakSpotRow type={spot} detail={t("misses", { count: spot.misses })} accuracy={null} />
        </ul>
      </CardShell>
    );
  }

  return (
    <CardShell hint={t("subtitle")}>
      {cloud.spots.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {cloud.spots.map((spot) => (
            <WeakSpotRow
              key={typeKey(spot)}
              type={spot}
              detail={spot.accuracy === null ? null : t("accuracy", { percent: spot.accuracy, count: spot.attempts })}
              accuracy={spot.accuracy}
            />
          ))}
        </ul>
      )}
      {cloud.locked && (
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-500 underline-offset-2 hover:underline"
        >
          <Lock className="size-3.5" aria-hidden />
          {t("unlock")}
        </Link>
      )}
    </CardShell>
  );
}
