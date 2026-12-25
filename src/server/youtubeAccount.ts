import { parseMunchEdition } from "@/social/munch/editions";
import { loadMunchVideo, openMunchVideo, type MunchVideo } from "./munchVideos";
import { createServiceClient } from "./admin";
import { openToken, sealToken } from "./tokenCipher";
import {
  readYoutubeClient,
  refreshYoutubeAccess,
  revokeYoutubeToken,
  uploadYoutubeVideo,
  type YoutubeChannel,
  type YoutubeClient,
} from "./youtube";
import { publishYoutube, type DayVideo, type PostStatus, type YoutubePublishPorts, type YoutubePublishResult } from "./youtubePublish";

const PLATFORM = "youtube";

export const YOUTUBE_EDITION = "en";

const SHOWN_POSTS = 5;

const UNIQUE_VIOLATION = "23505";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type YoutubePost = { date: string; status: PostStatus; videoId: string | null; reason: string | null };

export type YoutubeState =
  | { kind: "unavailable" }
  | { kind: "not_configured" }
  | { kind: "not_connected" }
  | { kind: "connected"; channel: YoutubeChannel; needsReconnect: boolean; posts: YoutubePost[] };

export async function loadYoutubeState(): Promise<YoutubeState> {
  if (!readYoutubeClient()) return { kind: "not_configured" };
  const service = createServiceClient();
  if (!service) return { kind: "unavailable" };
  const [account, posts] = await Promise.all([
    service.from("social_accounts").select("account_id, account_name, needs_reconnect").eq("platform", PLATFORM).maybeSingle(),
    service
      .from("social_posts")
      .select("post_date, status, external_id, reason")
      .eq("platform", PLATFORM)
      .order("post_date", { ascending: false })
      .limit(SHOWN_POSTS),
  ]);
  if (account.error || posts.error) return { kind: "unavailable" };
  if (!account.data) return { kind: "not_connected" };
  return {
    kind: "connected",
    channel: { id: String(account.data.account_id), name: String(account.data.account_name) },
    needsReconnect: Boolean(account.data.needs_reconnect),
    posts: posts.data.map((row) => ({
      date: String(row.post_date),
      status: row.status as PostStatus,
      videoId: row.external_id === null ? null : String(row.external_id),
      reason: row.reason === null ? null : String(row.reason),
    })),
  };
}

export async function saveYoutubeAccount(client: YoutubeClient, channel: YoutubeChannel, refreshToken: string): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { error } = await service.from("social_accounts").upsert(
    {
      platform: PLATFORM,
      account_id: channel.id,
      account_name: channel.name,
      sealed_token: sealToken(refreshToken, client.clientSecret),
      needs_reconnect: false,
      connected_at: new Date().toISOString(),
    },
    { onConflict: "platform" },
  );
  return !error;
}

export async function removeYoutubeAccount(): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { data, error } = await service.from("social_accounts").delete().eq("platform", PLATFORM).select("sealed_token");
  if (error) return false;
  const client = readYoutubeClient();
  const token = client && data[0] ? openToken(String(data[0].sealed_token), client.clientSecret) : null;
  if (token) await revokeYoutubeToken(token).catch(() => undefined);
  return true;
}

function dayVideo(video: MunchVideo): DayVideo | null {
  const post = video.posts.find((item) => item.platform === PLATFORM);
  const language = parseMunchEdition(video.edition)?.language;
  if (!post?.title || !language) return null;
  return {
    questionId: video.questionId,
    video: { title: post.title, description: post.text, tags: post.tags, language },
    read: async () => {
      const response = await openMunchVideo(video.date, video.edition);
      return response ? new Uint8Array(await response.arrayBuffer()) : null;
    },
  };
}

function publishPorts(service: ServiceClient, client: YoutubeClient, date: string): YoutubePublishPorts {
  const place = { platform: PLATFORM, edition: YOUTUBE_EDITION, post_date: date };
  const posts = () => service.from("social_posts");
  return {
    async loadToken() {
      const { data, error } = await service.from("social_accounts").select("sealed_token, needs_reconnect").eq("platform", PLATFORM).maybeSingle();
      if (error) throw new Error("social account could not be read");
      if (!data) return { kind: "none" };
      const refreshToken = data.needs_reconnect ? null : openToken(String(data.sealed_token), client.clientSecret);
      return refreshToken ? { kind: "token", refreshToken } : { kind: "reconnect" };
    },
    async markReconnect() {
      await service.from("social_accounts").update({ needs_reconnect: true }).eq("platform", PLATFORM);
    },
    async loadVideo() {
      const video = await loadMunchVideo(date, YOUTUBE_EDITION);
      return video ? dayVideo(video) : null;
    },
    refreshAccess: (refreshToken) => refreshYoutubeAccess(client, refreshToken),
    async claim(questionId) {
      const { error } = await posts().insert({ ...place, question_id: questionId });
      if (!error) return "claimed";
      if (error.code !== UNIQUE_VIOLATION) throw new Error("social post could not be claimed");
      const retried = await posts()
        .update({ status: "posting", question_id: questionId, reason: null })
        .eq("platform", PLATFORM)
        .eq("edition", YOUTUBE_EDITION)
        .eq("post_date", date)
        .eq("status", "failed")
        .select("status");
      if (retried.error) throw new Error("social post could not be claimed");
      if (retried.data.length > 0) return "claimed";
      const current = await posts().select("status").eq("platform", PLATFORM).eq("edition", YOUTUBE_EDITION).eq("post_date", date).single();
      if (current.error) throw new Error("social post could not be read");
      return current.data.status as PostStatus;
    },
    async finish({ status, externalId, reason }) {
      const { error } = await posts()
        .update({ status, external_id: externalId ?? null, reason: reason ?? null })
        .eq("platform", PLATFORM)
        .eq("edition", YOUTUBE_EDITION)
        .eq("post_date", date);
      if (error) throw new Error("social post could not be recorded");
    },
    upload: (accessToken, bytes, video) => uploadYoutubeVideo(accessToken, bytes, video),
  };
}

export async function publishYoutubeDay(date: string): Promise<YoutubePublishResult | { status: "not_configured" } | { status: "unavailable" }> {
  const client = readYoutubeClient();
  if (!client) return { status: "not_configured" };
  const service = createServiceClient();
  if (!service) return { status: "unavailable" };
  return publishYoutube(publishPorts(service, client, date));
}
