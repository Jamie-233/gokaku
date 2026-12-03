import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Level } from "@/domain/jlpt";
import { LEVEL_GRADIENTS, LEVEL_STAGE } from "@/domain/jlptStage";
import { Link } from "@/i18n/navigation";

export async function LevelCard({ level, index }: { level: Level; index: number }) {
  const t = await getTranslations("stages");
  return (
    <Link
      href={`/jlpt/${level}`}
      style={{ animationDelay: `${index * 60}ms` }}
      className={`pressable group relative flex aspect-[3/4] w-[38%] shrink-0 snap-start animate-rise flex-col justify-between overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br p-4 text-white shadow-lg shadow-ink-900/10 hover:shadow-xl sm:w-auto ${LEVEL_GRADIENTS[level]}`}
    >
      <span className="absolute -end-6 -top-6 size-24 rounded-full bg-white/15 transition-transform duration-500 group-hover:scale-125" aria-hidden />
      <ArrowUpRight className="relative size-5 self-end opacity-80 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
      <span className="relative">
        <span className="block text-4xl font-extrabold tracking-tight">{level.toUpperCase()}</span>
        <span className="text-sm font-medium text-white/85">{t(LEVEL_STAGE[level])}</span>
      </span>
    </Link>
  );
}
