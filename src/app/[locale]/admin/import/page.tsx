import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ImportForm } from "@/components/admin/ImportForm";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { isAdmin } from "@/server/admin";

export const metadata = PRIVATE_PAGE;

export default async function AdminImportPage({
  params,
}: PageProps<"/[locale]/admin/import">) {
  const locale = await resolveLocale(params);
  if (!(await isAdmin())) notFound();
  const t = await getTranslations({ locale, namespace: "admin" });
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{t("intro")}</p>
      </header>
      <ImportForm />
    </div>
  );
}
