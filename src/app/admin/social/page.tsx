import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadSocialQuestions } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { MunchShare } from "@/components/admin/MunchShare";
import { SocialStudio } from "@/components/admin/SocialStudio";
import { YoutubeAccount } from "@/components/admin/YoutubeAccount";
import { loadMunchVideos } from "@/server/munchVideos";
import { loadYoutubeState } from "@/server/youtubeAccount";
import { parseYoutubeOutcome } from "@/social/youtubeOauth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" });
  return { title: t("title") };
}

export default async function AdminSocialPage({ searchParams }: { searchParams: Promise<{ youtube?: string | string[] }> }) {
  await requireAdmin();
  const [t, params, questions, videos, youtube] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" }),
    searchParams,
    loadSocialQuestions(),
    loadMunchVideos(),
    loadYoutubeState(),
  ]);
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <YoutubeAccount state={youtube} outcome={parseYoutubeOutcome(params.youtube)} />
      {videos ? <MunchShare videos={videos} /> : <Unavailable />}
      <SocialStudio questions={questions} />
    </AdminPage>
  );
}
