import { ArrowUpRight } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { getTranslations } from "next-intl/server";
import n1 from "@/assets/levels/n1.jpg";
import n2 from "@/assets/levels/n2.jpg";
import n3 from "@/assets/levels/n3.jpg";
import n4 from "@/assets/levels/n4.jpg";
import n5 from "@/assets/levels/n5.jpg";
import type { Level } from "@/domain/jlpt";
import { LEVEL_STAGE } from "@/domain/jlptStage";
import { Link } from "@/i18n/navigation";

const LEVEL_ART: Record<Level, StaticImageData> = {
  n1,
  n2,
  n3,
  n4,
  n5,
};

export async function LevelCard({ level, index }: { level: Level; index: number }) {
  const t = await getTranslations("stages");
  return (
    <Link
      href={`/jlpt/${level}`}
      style={{ animationDelay: `${index * 60}ms` }}
      className="pressable pop group relative flex aspect-[3/4] w-[38%] shrink-0 snap-start animate-rise flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-4 text-white sm:w-auto"
    >
      <Image
        src={LEVEL_ART[level]}
        alt=""
        fill
        sizes="(max-width: 640px) 40vw, 20vw"
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10"
      />
      <span
        aria-hidden
        className="relative grid size-8 place-items-center self-end rounded-full bg-black/30 text-white backdrop-blur-xs"
      >
        <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
      <span className="relative">
        <span className="block font-[family-name:var(--font-heading)] text-4xl font-extrabold tracking-tight">{level.toUpperCase()}</span>
        <span className="text-sm font-bold opacity-90">{t(LEVEL_STAGE[level])}</span>
      </span>
    </Link>
  );
}
