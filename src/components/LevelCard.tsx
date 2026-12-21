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
      className="pressable pop group relative flex h-20 min-[360px]:h-24 w-full sm:aspect-[3/4] sm:h-auto animate-rise flex-col justify-end sm:justify-between overflow-hidden rounded-[var(--radius-card)] p-2 text-white sm:p-4 max-sm:col-span-2 max-sm:[&:nth-last-child(-n+2)]:col-span-3"
    >
      <Image
        src={LEVEL_ART[level]}
        alt=""
        fill
        sizes="(max-width: 640px) 50vw, 20vw"
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10"
      />
      <span
        aria-hidden
        className="relative hidden size-8 sm:grid place-items-center self-end rounded-full bg-black/30 text-white backdrop-blur-xs"
      >
        <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
      <span className="relative">
        <span className="block font-[family-name:var(--font-heading)] text-3xl font-extrabold sm:text-4xl tracking-tight">{level.toUpperCase()}</span>
        <span className="text-xs font-bold sm:text-sm">{t(LEVEL_STAGE[level])}</span>
      </span>
    </Link>
  );
}
