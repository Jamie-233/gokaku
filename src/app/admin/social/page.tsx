import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadSocialQuestions } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage } from "@/components/admin/AdminParts";
import { SocialStudio } from "@/components/admin/SocialStudio";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" });
  return { title: t("title") };
}

export default async function AdminSocialPage() {
  await requireAdmin();
  const [t, questions] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" }),
    loadSocialQuestions(),
  ]);
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <SocialStudio questions={questions} />
    </AdminPage>
  );
}
