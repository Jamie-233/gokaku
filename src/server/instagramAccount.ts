import { createServiceClient } from "./admin";
import {
  checkInstagramToken,
  publishInstagramReel,
  readInstagramClient,
  renewInstagramToken,
  revokeInstagramToken,
  type InstagramClient,
  type InstagramProfile,
} from "./instagram";
import { loadMunchVideo, signMunchVideo, type MunchVideo } from "./munchVideos";
import {
  accountPorts,
  loadAccountState,
  removeAccount,
  replaceToken,
  saveAccount,
  type ServiceClient,
  type SocialAccountState,
} from "./socialAccounts";
import { publishDay, type AccessResult, type DayPost, type DayResult, type StoredAccount } from "./socialPublish";

const PLATFORM = "instagram";

export const INSTAGRAM_EDITION = "en";

const VIDEO_URL_SECONDS = 900;

const RENEW_WITHIN_MS = 30 * 24 * 3600 * 1000;

export async function loadInstagramState(): Promise<SocialAccountState> {
  return readInstagramClient() ? loadAccountState(PLATFORM) : { kind: "not_configured" };
}

export function saveInstagramAccount(client: InstagramClient, profile: InstagramProfile, token: string): Promise<boolean> {
  return saveAccount(PLATFORM, profile, token, client.appSecret);
}

export async function removeInstagramAccount(): Promise<boolean> {
  const client = readInstagramClient();
  const { removed, token } = await removeAccount(PLATFORM, client?.appSecret ?? null);
  if (client && token) await revokeInstagramToken(client, token);
  return removed;
}

async function authorize(service: ServiceClient, client: InstagramClient, account: StoredAccount): Promise<AccessResult> {
  const check = await checkInstagramToken(client, account.token);
  if (check.kind !== "usable") return { ok: false, revoked: check.kind !== "unknown" };
  const current = { ok: true, accessToken: account.token } as const;
  if (!check.expiresAt || check.expiresAt.getTime() - Date.now() > RENEW_WITHIN_MS) return current;
  const renewed = await renewInstagramToken(client, account.token);
  if (!renewed) {
    console.error("instagram authorization could not be renewed");
    return current;
  }
  if (!(await replaceToken(service, PLATFORM, account, renewed, client.appSecret))) {
    console.error("renewed instagram authorization could not be stored");
  }
  return { ok: true, accessToken: renewed };
}

function dayPost(video: MunchVideo): DayPost | null {
  const post = video.posts.find((item) => item.platform === PLATFORM);
  if (!post) return null;
  return {
    questionId: video.questionId,
    prepare: async () => {
      const videoUrl = await signMunchVideo(video.date, video.edition, VIDEO_URL_SECONDS);
      return videoUrl ? (access) => publishInstagramReel(access, { videoUrl, caption: post.text }) : null;
    },
  };
}

export async function publishInstagramDay(date: string): Promise<DayResult> {
  const client = readInstagramClient();
  if (!client) return { status: "not_configured" };
  const service = createServiceClient();
  if (!service) return { status: "unavailable" };
  return publishDay({
    ...accountPorts(service, PLATFORM, INSTAGRAM_EDITION, date, client.appSecret),
    authorize: (account) => authorize(service, client, account),
    async loadDay() {
      const video = await loadMunchVideo(date, INSTAGRAM_EDITION);
      return video ? dayPost(video) : null;
    },
  });
}
