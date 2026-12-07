import type { ScheduledTask } from "@/schedule/model";

export type PublishResult =
  | { ok: true; mode: "auto"; publishedUrl?: string }
  | { ok: false; mode: "manual_required"; reason: "api_not_configured" | "manual_platform" }
  | { ok: false; mode: "error"; reason: string };

export interface PlatformPublisher {
  readonly platform: string;
  publish(task: ScheduledTask): Promise<PublishResult>;
}

const xPublisher: PlatformPublisher = {
  platform: "x",
  async publish() {
    if (!process.env.X_ACCESS_TOKEN?.trim()) {
      return { ok: false, mode: "manual_required", reason: "api_not_configured" };
    }
    return { ok: false, mode: "manual_required", reason: "api_not_configured" };
  },
};

const youtubeShortsPublisher: PlatformPublisher = {
  platform: "youtube_shorts",
  async publish() {
    if (!process.env.YOUTUBE_ACCESS_TOKEN?.trim()) {
      return { ok: false, mode: "manual_required", reason: "api_not_configured" };
    }
    return { ok: false, mode: "manual_required", reason: "api_not_configured" };
  },
};

function manualPublisher(platform: string): PlatformPublisher {
  return {
    platform,
    async publish() {
      return { ok: false, mode: "manual_required", reason: "manual_platform" };
    },
  };
}

const PUBLISHERS: ReadonlyMap<string, PlatformPublisher> = new Map<string, PlatformPublisher>([
  ["x", xPublisher],
  ["youtube_shorts", youtubeShortsPublisher],
  ["xiaohongshu", manualPublisher("xiaohongshu")],
  ["instagram", manualPublisher("instagram")],
  ["tiktok", manualPublisher("tiktok")],
  ["instagram_reels", manualPublisher("instagram_reels")],
]);

export function getPlatformPublisher(platform: string): PlatformPublisher {
  return PUBLISHERS.get(platform) ?? manualPublisher(platform);
}

export async function publishTaskToPlatforms(task: ScheduledTask): Promise<Record<string, PublishResult>> {
  const results: Record<string, PublishResult> = {};
  for (const platform of task.platforms) {
    const publisher = getPlatformPublisher(platform);
    results[platform] = await publisher.publish(task);
  }
  return results;
}
