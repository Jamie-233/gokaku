"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useNow, useProgress } from "@/practice/useLearner";

export function HeroActions() {
  const t = useTranslations("home");
  const omikuji = useTranslations("play.omikuji");
  const [progress] = useProgress();
  const now = useNow();
  const goal = now !== null ? progress.goal : null;

  return (
    <div className="flex animate-rise flex-wrap gap-3 [animation-delay:180ms]">
      <Link
        href={goal ? `/jlpt/${goal}` : "/jlpt"}
        className="pressable pop inline-flex h-13 items-center gap-2 rounded-2xl bg-brand-500 px-6 text-base font-bold text-white sm:text-lg"
      >
        {goal ? t("continueLevel", { level: goal.toUpperCase() }) : t("cta")}
        <ArrowRight className="size-5" aria-hidden />
      </Link>
      <a
        href="#omikuji-title"
        className="pressable pop inline-flex h-13 items-center gap-2 rounded-2xl bg-[var(--surface-card)] px-5 text-base font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] sm:text-lg"
      >
        {omikuji("title")}
      </a>
    </div>
  );
}
