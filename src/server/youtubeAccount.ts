import { parseMunchEdition } from "@/social/munch/editions";
import { createServiceClient } from "./admin";
import { loadMunchVideo, openMunchVideo, type MunchVideo } from "./munchVideos";
import { accountPorts, loadAccountState, removeAccount, saveAccount, type SocialAccountState } from "./socialAccounts";
import { publishDay, type DayPost, type DayResult } from "./socialPublish";
import {
  readYoutubeClient,
  refreshYoutubeAccess,
  revokeYoutubeToken,
  uploadYoutubeVideo,
  type YoutubeChannel,
  type YoutubeClient,
  type YoutubeVideo,
} from "./youtube";

const PLATFORM = "youtube";

export const YOUTUBE_EDITION = "en";

export async function loadYoutubeState(): Promise<SocialAccountState> {
  return readYoutubeClient() ? loadAccountState(PLATFORM) : { kind: "not_configured" };
}

export function saveYoutubeAccount(client: YoutubeClient, channel: YoutubeChannel, refreshToken: string): Promise<boolean> {
  return saveAccount(PLATFORM, channel, refreshToken, client.clientSecret);
}

export async function removeYoutubeAccount(): Promise<boolean> {
  const { removed, token } = await removeAccount(PLATFORM, readYoutubeClient()?.clientSecret ?? null);
  if (token) await revokeYoutubeToken(token).catch(() => undefined);
  return removed;
}

function dayPost(video: MunchVideo): DayPost | null {
  const post = video.posts.find((item) => item.platform === PLATFORM);
  const language = parseMunchEdition(video.edition)?.language;
  if (!post?.title || !language) return null;
  const details: YoutubeVideo = { title: post.title, description: post.text, tags: post.tags, language };
  return {
    questionId: video.questionId,
    prepare: async () => {
      const response = await openMunchVideo(video.date, video.edition);
      if (!response) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      return ({ accessToken }) => uploadYoutubeVideo(accessToken, bytes, details);
    },
  };
}

export async function publishYoutubeDay(date: string): Promise<DayResult> {
  const client = readYoutubeClient();
  if (!client) return { status: "not_configured" };
  const service = createServiceClient();
  if (!service) return { status: "unavailable" };
  return publishDay({
    ...accountPorts(service, PLATFORM, YOUTUBE_EDITION, date, client.clientSecret),
    authorize: ({ token }) => refreshYoutubeAccess(client, token),
    async loadDay() {
      const video = await loadMunchVideo(date, YOUTUBE_EDITION);
      return video ? dayPost(video) : null;
    },
  });
}
