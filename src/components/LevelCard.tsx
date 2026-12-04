import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Level } from "@/domain/jlpt";
import { LEVEL_COLORS, LEVEL_STAGE } from "@/domain/jlptStage";
import { Link } from "@/i18n/navigation";
import { Daruma } from "./play/Daruma";

export async function LevelCard({ level, index }: { level: Level; index: number }) {
  const t = await getTranslations("stages");
  return (
    <Link
      href={`/jlpt/${level}`}
      style={{ animationDelay: `${index * 60}ms` }}
      className={`pressable pop group relative flex aspect-[3/4] w-[38%] shrink-0 snap-start animate-rise flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-4 sm:w-auto ${LEVEL_COLORS[level].tile}`}
    >
      <ArrowUpRight className="relative size-5 self-end transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
      <Daruma
        leftEye
        rightEye={false}
        glow={0}
        color="#ffffff"
        className="absolute end-3 top-10 size-16 rotate-12 transition-transform duration-300 group-hover:-rotate-6 sm:size-20"
      />
      <span className="relative">
        <span className="block font-[family-name:var(--font-heading)] text-4xl font-extrabold tracking-tight">{level.toUpperCase()}</span>
        <span className="text-sm font-bold opacity-90">{t(LEVEL_STAGE[level])}</span>
      </span>
    </Link>
  );
}
