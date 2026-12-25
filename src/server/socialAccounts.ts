import type { MunchPlatform } from "@/social/munch/caption";
import { createServiceClient } from "./admin";
import type { AccountPorts, PostStatus, StoredAccount } from "./socialPublish";
import { openToken, sealToken } from "./tokenCipher";

const SHOWN_POSTS = 5;

const UNIQUE_VIOLATION = "23505";

export type SocialPlatform = Extract<MunchPlatform, "youtube" | "instagram">;

export type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type AccountProfile = { id: string; name: string };

export type SocialPost = { date: string; status: PostStatus; externalId: string | null; reason: string | null };

export type SocialAccountState =
  | { kind: "unavailable" }
  | { kind: "not_configured" }
  | { kind: "not_connected" }
  | { kind: "connected"; profile: AccountProfile; needsReconnect: boolean; posts: SocialPost[] };

export async function loadAccountState(platform: SocialPlatform): Promise<SocialAccountState> {
  const service = createServiceClient();
  if (!service) return { kind: "unavailable" };
  const [account, posts] = await Promise.all([
    service.from("social_accounts").select("account_id, account_name, needs_reconnect").eq("platform", platform).maybeSingle(),
    service
      .from("social_posts")
      .select("post_date, status, external_id, reason")
      .eq("platform", platform)
      .order("post_date", { ascending: false })
      .limit(SHOWN_POSTS),
  ]);
  if (account.error || posts.error) return { kind: "unavailable" };
  if (!account.data) return { kind: "not_connected" };
  return {
    kind: "connected",
    profile: { id: String(account.data.account_id), name: String(account.data.account_name) },
    needsReconnect: Boolean(account.data.needs_reconnect),
    posts: posts.data.map((row) => ({
      date: String(row.post_date),
      status: row.status as PostStatus,
      externalId: row.external_id === null ? null : String(row.external_id),
      reason: row.reason === null ? null : String(row.reason),
    })),
  };
}

export async function saveAccount(platform: SocialPlatform, profile: AccountProfile, token: string, secret: string): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { error } = await service.from("social_accounts").upsert(
    {
      platform,
      account_id: profile.id,
      account_name: profile.name,
      sealed_token: sealToken(token, secret),
      needs_reconnect: false,
      connected_at: new Date().toISOString(),
    },
    { onConflict: "platform" },
  );
  return !error;
}

export async function replaceToken(
  service: ServiceClient,
  platform: SocialPlatform,
  account: StoredAccount,
  token: string,
  secret: string,
): Promise<boolean> {
  const { error } = await service
    .from("social_accounts")
    .update({ sealed_token: sealToken(token, secret) })
    .eq("platform", platform)
    .eq("sealed_token", account.sealed);
  return !error;
}

export async function removeAccount(platform: SocialPlatform, secret: string | null): Promise<{ removed: boolean; token: string | null }> {
  const service = createServiceClient();
  if (!service) return { removed: false, token: null };
  const { data, error } = await service.from("social_accounts").delete().eq("platform", platform).select("sealed_token");
  if (error) return { removed: false, token: null };
  return { removed: true, token: secret && data[0] ? openToken(String(data[0].sealed_token), secret) : null };
}

export function accountPorts(service: ServiceClient, platform: SocialPlatform, edition: string, date: string, secret: string): AccountPorts {
  const posts = () => service.from("social_posts");
  return {
    async loadAccount() {
      const { data, error } = await service
        .from("social_accounts")
        .select("account_id, sealed_token, needs_reconnect")
        .eq("platform", platform)
        .maybeSingle();
      if (error) throw new Error("social account could not be read");
      if (!data) return { kind: "none" };
      const sealed = String(data.sealed_token);
      const token = data.needs_reconnect ? null : openToken(sealed, secret);
      return token ? { kind: "ready", account: { id: String(data.account_id), token, sealed } } : { kind: "reconnect" };
    },
    async markReconnect() {
      await service.from("social_accounts").update({ needs_reconnect: true }).eq("platform", platform);
    },
    async claim(questionId) {
      const { error } = await posts().insert({ platform, edition, post_date: date, question_id: questionId });
      if (!error) return "claimed";
      if (error.code !== UNIQUE_VIOLATION) throw new Error("social post could not be claimed");
      const retried = await posts()
        .update({ status: "posting", question_id: questionId, reason: null })
        .eq("platform", platform)
        .eq("edition", edition)
        .eq("post_date", date)
        .eq("status", "failed")
        .select("status");
      if (retried.error) throw new Error("social post could not be claimed");
      if (retried.data.length > 0) return "claimed";
      const current = await posts().select("status").eq("platform", platform).eq("edition", edition).eq("post_date", date).single();
      if (current.error) throw new Error("social post could not be read");
      return current.data.status as PostStatus;
    },
    async finish({ status, externalId, reason }) {
      const { error } = await posts()
        .update({ status, external_id: externalId ?? null, reason: reason ?? null })
        .eq("platform", platform)
        .eq("edition", edition)
        .eq("post_date", date);
      if (error) throw new Error("social post could not be recorded");
    },
  };
}
