import { BarChart3, ChevronRight, NotebookPen } from "lucide-react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { examMistakesHref, examStatsHref } from "@/practice/examContext";

export async function ExamWorkspaceBar({ exam, locale }: { exam: ExamId; locale: Locale }) {
  const nav = await getTranslations({ locale, namespace: "nav" });
  const items = [
    { href: examMistakesHref(exam), label: nav("mistakes"), Icon: NotebookPen },
    { href: examStatsHref(exam), label: nav("stats"), Icon: BarChart3 },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          className="card pressable group flex items-center gap-2 p-2.5 sm:gap-3 hover:bg-[var(--surface-subtle)] sm:p-4"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)] sm:size-10">
            <Icon className="size-4 sm:size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-sm font-bold text-[var(--text-primary)] sm:text-base">
            {label}
          </span>
          <ChevronRight
            className="hidden size-4 shrink-0 sm:block text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 sm:size-5"
            aria-hidden
          />
        </Link>
      ))}
    </div>
  );
}
