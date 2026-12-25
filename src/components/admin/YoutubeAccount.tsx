"use client";

import { useTranslations } from "next-intl";
import { disconnectYoutube, publishYoutubeNow } from "@/admin/youtubeActions";
import type { SocialAccountState } from "@/server/socialAccounts";
import { YOUTUBE_OAUTH_PATH, type YoutubeOutcome } from "@/social/youtubeOauth";
import { SocialAccount } from "./SocialAccount";

export function YoutubeAccount({ state, outcome }: { state: SocialAccountState; outcome: YoutubeOutcome | null }) {
  const t = useTranslations("admin.social.youtube");
  return (
    <SocialAccount
      platform="youtube"
      state={state}
      notice={outcome && t(`outcome.${outcome}`)}
      variables={["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"]}
      connectUrl={`${YOUTUBE_OAUTH_PATH}/connect`}
      termsUrl="https://www.youtube.com/t/terms"
      profileUrl={({ id }) => `https://www.youtube.com/channel/${id}`}
      postUrl={(_, videoId) => `https://www.youtube.com/shorts/${videoId}`}
      publish={publishYoutubeNow}
      disconnect={disconnectYoutube}
    />
  );
}
