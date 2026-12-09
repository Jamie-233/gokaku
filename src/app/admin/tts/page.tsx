import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage } from "@/components/admin/AdminParts";
import { TtsStudio } from "@/components/admin/TtsStudio";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.tts" });
  return { title: t("title") };
}

export default async function AdminTtsPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.tts" });
  const configured = Boolean(process.env.GOOGLE_TTS_API_KEY);
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <TtsStudio configured={configured} />
    </AdminPage>
  );
}
