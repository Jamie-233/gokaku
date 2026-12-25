export const YOUTUBE_OAUTH_PATH = "/api/admin/social/youtube";

export const YOUTUBE_CALLBACK_PATH = `${YOUTUBE_OAUTH_PATH}/callback`;

export const YOUTUBE_STATE = { name: "gk_youtube_state", path: YOUTUBE_OAUTH_PATH };

export const YOUTUBE_OUTCOMES = ["connected", "denied", "expired", "missing_scope", "no_channel", "failed"] as const;

export type YoutubeOutcome = (typeof YOUTUBE_OUTCOMES)[number];

export function parseYoutubeOutcome(value: string | string[] | undefined): YoutubeOutcome | null {
  return YOUTUBE_OUTCOMES.find((outcome) => outcome === value) ?? null;
}
