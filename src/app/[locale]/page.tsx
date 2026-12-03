import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { DailyCard } from "@/components/DailyCard";
import { LevelCard } from "@/components/LevelCard";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { LEVELS, SECTIONS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "home" });
  const sections = await getTranslations({ locale, namespace: "sections" });

  return (
    <div className="flex flex-col gap-10">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-ink-900 px-6 py-12 text-white sm:px-10 sm:py-16 dark:bg-ink-900/60">
        <div className="absolute -end-20 -top-24 -z-10 size-72 rounded-full bg-brand-500/40 blur-3xl" aria-hidden />
        <div className="absolute -bottom-28 -start-16 -z-10 size-72 rounded-full bg-stamp-500/30 blur-3xl" aria-hidden />
        <span
          lang="ja"
          aria-hidden
          className="absolute end-6 bottom-6 grid size-16 rotate-12 text-xl sm:bottom-auto place-items-center rounded-2xl border-[3px] border-stamp-400/80 font-bold text-stamp-400/90 sm:end-10 sm:top-10 sm:size-24 sm:text-3xl"
        >
          {t("mark")}
        </span>
        <p className="animate-rise text-sm font-semibold tracking-wide text-brand-200">{t("eyebrow")}</p>
        <h1 className="mt-3 max-w-xl animate-rise text-3xl leading-tight font-extrabold tracking-tight [animation-delay:60ms] sm:text-5xl">
          {t("title")}
        </h1>
        <p className="mt-4 max-w-lg animate-rise text-base text-ink-300 [animation-delay:120ms] sm:text-lg">{t("description")}</p>
        <Link
          href="/jlpt"
          className="pressable mt-8 inline-flex h-12 animate-rise items-center gap-2 rounded-full bg-white px-6 font-semibold text-ink-900 [animation-delay:180ms] hover:bg-brand-50"
        >
          {t("cta")}
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      </section>

      <DailyCard />

      <section aria-labelledby="levels-title" className="flex flex-col gap-5">
        <h2 id="levels-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          {t("levelsTitle")}
        </h2>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {LEVELS.map((level, index) => (
            <LevelCard key={level} level={level} index={index} />
          ))}
        </div>
      </section>

      <section aria-labelledby="sections-title" className="flex flex-col gap-5">
        <h2 id="sections-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          {t("sectionsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section];
            return (
              <li key={section} className="card flex items-center gap-4 p-4">
                <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${SECTION_TINTS[section]}`}>
                  <Icon className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{sections(`${section}.name`)}</span>
                  <span className="text-sm text-ink-500 dark:text-ink-400">{sections(`${section}.description`)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
