import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LEVELS, parseLevel } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";

export function generateStaticParams() {
  return LEVELS.map((level) => ({ level }));
}

export default async function LevelPage({ params }: PageProps<"/[locale]/jlpt/[level]">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();
  const t = await getTranslations({ locale, namespace: "jlpt" });

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t("level", { level: level.toUpperCase() })}</h1>
      <Link href="/jlpt" className="inline-flex min-h-11 items-center underline">
        {t("backToLevels")}
      </Link>
    </section>
  );
}
