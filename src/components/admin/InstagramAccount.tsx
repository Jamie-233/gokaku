"use client";

import { useTranslations } from "next-intl";
import { disconnectInstagram, publishInstagramNow } from "@/admin/instagramActions";
import type { SocialAccountState } from "@/server/socialAccounts";
import { INSTAGRAM_OAUTH_PATH, type InstagramOutcome } from "@/social/instagramOauth";
import { SocialAccount } from "./SocialAccount";

export function InstagramAccount({ state, outcome }: { state: SocialAccountState; outcome: InstagramOutcome | null }) {
  const t = useTranslations("admin.social.instagram");
  return (
    <SocialAccount
      platform="instagram"
      state={state}
      notice={outcome && t(`outcome.${outcome}`)}
      variables={["META_APP_ID", "META_APP_SECRET", "INSTAGRAM_LOGIN_CONFIG_ID"]}
      connectUrl={`${INSTAGRAM_OAUTH_PATH}/connect`}
      profileUrl={({ name }) => `https://www.instagram.com/${name}/`}
      postUrl={({ name }) => `https://www.instagram.com/${name}/reels/`}
      publish={publishInstagramNow}
      disconnect={disconnectInstagram}
    />
  );
}
