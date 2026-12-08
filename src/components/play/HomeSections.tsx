"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { SECTIONS } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { useNow, useProgress } from "@/practice/useLearner";

export function HomeSections() {
  const t = useTranslations("home");
  const sections = useTranslations("sections");
  const [progress] = useProgress();
  const now = useNow();
  const goal = now !== null ? (progress.goal ?? "n5") : "n5";

  return (
    <section aria-labelledby="sections-title" className="flex flex-col gap-4">
      <h2 id="sections-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">
        {t("sectionsTitle")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map((section) => {
          const Icon = SECTION_ICONS[section];
          return (
            <li key={section}>
              <Link
                href={`/jlpt/${goal}/practice/${section.toLowerCase()}`}
                className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
              >
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl border border-[var(--border-subtle)] ${SECTION_TINTS[section]}`}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-[var(--text-primary)]">{sections(`${section}.name`)}</span>
                  <span className="text-sm text-[var(--text-secondary)]">{sections(`${section}.description`)}</span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
