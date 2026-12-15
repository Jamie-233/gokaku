"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { track } from "@/analytics/client";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { rememberExam } from "@/practice/examMemory";
import { EXAM_ICONS } from "./examIcons";

export type HomeExamTile = { exam: ExamId; href: string; questionCount: number | null };

export function HomeExamTiles({ tiles }: { tiles: HomeExamTile[] }) {
  const t = useTranslations("home");
  const examsT = useTranslations("play.exams");
  const pickerT = useTranslations("examPicker");
  return (
    <ul aria-label={t("examsLabel")} className="grid gap-3 sm:grid-cols-2">
      {tiles.map((tile) => (
        <li key={tile.exam}>
          <Link
            href={tile.href}
            onClick={() => {
              rememberExam(tile.exam);
              track("exam_selected", { exam: tile.exam, kind: "live", source: "home_hero" });
            }}
            className="card pressable group flex h-full items-center gap-4 p-4 hover:bg-[var(--surface-subtle)] sm:p-5"
          >
            <Image
              src={EXAM_ICONS[tile.exam]}
              alt=""
              aria-hidden
              unoptimized
              className="size-14 shrink-0 rounded-2xl border-2 border-[var(--border-strong)] sm:size-16"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-[family-name:var(--font-heading)] text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
                {examsT(tile.exam)}
              </span>
              <span className="text-sm text-[var(--text-secondary)]">{examsT(`${tile.exam}Sub`)}</span>
              {tile.questionCount !== null && (
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  {pickerT("questionCount", { count: tile.questionCount })}
                </span>
              )}
            </span>
            <ArrowRight
              className="size-6 shrink-0 text-brand-500 transition-transform group-hover:translate-x-1"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
