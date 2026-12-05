import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage } from "@/components/admin/AdminParts";
import { ImportForm } from "@/components/admin/ImportForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.import" });
  return { title: t("title") };
}

export default async function AdminImportPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.import" });
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <div className="max-w-3xl">
        <ImportForm />
      </div>
    </AdminPage>
  );
}
