export const INSTAGRAM_OAUTH_PATH = "/api/admin/social/instagram";

export const INSTAGRAM_CALLBACK_PATH = `${INSTAGRAM_OAUTH_PATH}/callback`;

export const INSTAGRAM_STATE = { name: "gk_instagram_state", path: INSTAGRAM_OAUTH_PATH };

export const INSTAGRAM_OUTCOMES = ["connected", "denied", "expired", "missing_scope", "no_account", "many_accounts", "failed"] as const;

export type InstagramOutcome = (typeof INSTAGRAM_OUTCOMES)[number];

export function parseInstagramOutcome(value: string | string[] | undefined): InstagramOutcome | null {
  return INSTAGRAM_OUTCOMES.find((outcome) => outcome === value) ?? null;
}
