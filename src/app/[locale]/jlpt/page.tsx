import { getTranslations } from "next-intl/server";
import { LEVELS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";

export default async function JlptPage({ params }: PageProps<"/[locale]/jlpt">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "jlpt" });

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <ul className="flex flex-col gap-2">
        {LEVELS.map((level) => (
          <li key={level}>
            <Link
              href={`/jlpt/${level}`}
              className="flex min-h-12 items-center rounded-lg border border-zinc-300 px-4 font-bold dark:border-zinc-700"
            >
              {t("level", { level: level.toUpperCase() })}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
