import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadSocialQuestions } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { MunchShare } from "@/components/admin/MunchShare";
import { SocialStudio } from "@/components/admin/SocialStudio";
import { loadMunchVideos } from "@/server/munchVideos";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" });
  return { title: t("title") };
}

export default async function AdminSocialPage() {
  await requireAdmin();
  const [t, questions, videos] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" }),
    loadSocialQuestions(),
    loadMunchVideos(),
  ]);
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      {videos ? <MunchShare videos={videos} /> : <Unavailable />}
      <SocialStudio questions={questions} />
    </AdminPage>
  );
}
