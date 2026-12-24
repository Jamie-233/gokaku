import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/LegalPage";
import { resolveLocale } from "@/i18n/locale";
import { pageMetadata } from "@/seo/metadata";

export async function generateMetadata({ params }: PageProps<"/[locale]/tokushoho">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.tokushoho" });
  return pageMetadata({ locale, path: "/tokushoho", title: t("title"), description: t("description") });
}

export default async function Page({ params }: PageProps<"/[locale]/tokushoho">) {
  const locale = await resolveLocale(params);
  return <LegalPage locale={locale} document="tokushoho" />;
}
