import { ChevronLeft } from "lucide-react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PersonalStatsCard } from "@/components/PersonalStatsCard";
import { WeakSpotsCard } from "@/components/WeakSpotsCard";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { examHomeHref } from "@/practice/examContext";
import { loadExamPersonalStats } from "@/server/studyContent";
import { loadWeakSpots } from "@/server/weakSpots";

export async function ExamStatsPage({ exam, locale }: { exam: ExamId; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "stats" });
  const examsT = await getTranslations({ locale, namespace: "play.exams" });
  const [stats, weakSpots] = await Promise.all([loadExamPersonalStats(exam), loadWeakSpots(undefined, exam)]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="flex items-center gap-3">
        <Link
          href={examHomeHref(exam)}
          aria-label={examsT(exam)}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <p className="text-xs font-extrabold tracking-wide text-brand-500">{examsT(exam)}</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        </div>
      </header>
      <PersonalStatsCard exam={exam} cloudStats={stats} />
      <WeakSpotsCard cloud={weakSpots} exam={exam} />
    </div>
  );
}
