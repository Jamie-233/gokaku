import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { EXAMS, type ExamId } from "@/domain/exams";
import { examTargets, orderedExams } from "@/domain/examUi";
import { Link } from "@/i18n/navigation";
import { examHomeHref } from "@/practice/examContext";

const buttonClass =
  "pressable pop inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white";

export function ExamPracticeCard({ exam }: { exam: ExamId }) {
  const t = useTranslations("examScoring");
  const names = useTranslations("play.exams");
  const locale = useLocale();
  const { status, levels } = EXAMS[exam];
  const isOpen = status === "live";
  const practiceExams = isOpen ? [exam] : orderedExams(locale).live;

  return (
    <section aria-labelledby="practice-title" className="card flex flex-col gap-3 p-5">
      <h2 id="practice-title" className="text-lg font-bold tracking-tight">
        {t(isOpen ? "openTitle" : "soonTitle", { exam: names(exam) })}
      </h2>
      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {t(isOpen ? "openBody" : "soonBody", { exam: names(exam) })}
      </p>
      <div className="flex flex-wrap gap-2.5">
        {isOpen && levels.length > 1
          ? examTargets(exam).map(({ value, label, href }) => (
              <Link key={value} href={href} className={`${buttonClass} grow`}>
                {label}
              </Link>
            ))
          : practiceExams.map((id) => (
              <Link key={id} href={examHomeHref(id)} className={buttonClass}>
                {t("practiceLink", { exam: names(id) })}
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </Link>
            ))}
      </div>
    </section>
  );
}
