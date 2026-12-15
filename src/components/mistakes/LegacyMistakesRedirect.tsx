"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { EXAM_ICONS } from "@/components/exams/examIcons";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { Link, useRouter } from "@/i18n/navigation";
import { readActiveExam, saveActiveExam } from "@/practice/examContext";
import { mistakesHref, reviewHref } from "@/practice/mistakeFilter";

export function LegacyMistakesRedirect({ mode }: { mode: "board" | "review" }) {
  const t = useTranslations("mistakes");
  const examsT = useTranslations("play.exams");
  const router = useRouter();
  const liveExams = EXAM_IDS.filter((exam) => EXAMS[exam].status === "live");

  useEffect(() => {
    const active = readActiveExam();
    if (active && EXAMS[active].status === "live") {
      router.replace(mode === "review" ? reviewHref(active, null) : mistakesHref(active, null));
    }
  }, [mode, router]);

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-5 py-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("chooseExam")}</p>
      </header>
      <ul className="grid gap-3">
        {liveExams.map((exam) => (
          <li key={exam}>
            <Link
              href={mode === "review" ? reviewHref(exam, null) : mistakesHref(exam, null)}
              onClick={() => saveActiveExam(exam)}
              className="card pressable group flex items-center gap-3 p-4 hover:bg-[var(--surface-subtle)]"
            >
              <Image src={EXAM_ICONS[exam]} alt="" aria-hidden unoptimized className="size-11 shrink-0 rounded-xl border-2 border-[var(--border-strong)]" />
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-[var(--text-primary)]">{examsT(exam)}</span>
                <span className="block text-xs text-[var(--text-secondary)]">{examsT(`${exam}Sub`)}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
