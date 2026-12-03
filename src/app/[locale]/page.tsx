import { getTranslations } from "next-intl/server";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "home" });

  return (
    <section className="flex flex-col gap-4">
      <p lang="ja" className="text-5xl font-bold">
        {t("mark")}
      </p>
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p>{t("description")}</p>
      <Link
        href="/jlpt"
        className="inline-flex min-h-12 items-center justify-center rounded-lg bg-zinc-900 px-6 font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        {t("cta")}
      </Link>
    </section>
  );
}
