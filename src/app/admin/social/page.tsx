import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadSocialQuestions } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { InstagramAccount } from "@/components/admin/InstagramAccount";
import { MunchShare } from "@/components/admin/MunchShare";
import { SocialStudio } from "@/components/admin/SocialStudio";
import { YoutubeAccount } from "@/components/admin/YoutubeAccount";
import { loadInstagramState } from "@/server/instagramAccount";
import { loadMunchVideos } from "@/server/munchVideos";
import { loadYoutubeState } from "@/server/youtubeAccount";
import { parseInstagramOutcome } from "@/social/instagramOauth";
import { parseYoutubeOutcome } from "@/social/youtubeOauth";

export const maxDuration = 300;

type SocialSearchParams = { youtube?: string | string[]; instagram?: string | string[] };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" });
  return { title: t("title") };
}

export default async function AdminSocialPage({ searchParams }: { searchParams: Promise<SocialSearchParams> }) {
  await requireAdmin();
  const [t, params, questions, videos, youtube, instagram] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.social" }),
    searchParams,
    loadSocialQuestions(),
    loadMunchVideos(),
    loadYoutubeState(),
    loadInstagramState(),
  ]);
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <YoutubeAccount state={youtube} outcome={parseYoutubeOutcome(params.youtube)} />
      <InstagramAccount state={instagram} outcome={parseInstagramOutcome(params.instagram)} />
      {videos ? <MunchShare videos={videos} /> : <Unavailable />}
      <SocialStudio questions={questions} />
    </AdminPage>
  );
}
