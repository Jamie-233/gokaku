import type { AccessResult, UploadResult, YoutubeVideo } from "./youtube";

export type PostStatus = "posting" | "published" | "failed";

export type DayVideo = { questionId: string; video: YoutubeVideo; read: () => Promise<Uint8Array<ArrayBuffer> | null> };

export type YoutubePublishPorts = {
  loadToken: () => Promise<{ kind: "none" } | { kind: "reconnect" } | { kind: "token"; refreshToken: string }>;
  markReconnect: () => Promise<void>;
  loadVideo: () => Promise<DayVideo | null>;
  refreshAccess: (refreshToken: string) => Promise<AccessResult>;
  claim: (questionId: string) => Promise<PostStatus | "claimed">;
  finish: (outcome: { status: PostStatus; externalId?: string; reason?: string }) => Promise<void>;
  upload: (accessToken: string, bytes: Uint8Array<ArrayBuffer>, video: YoutubeVideo) => Promise<UploadResult>;
};

export type YoutubePublishResult =
  | { status: "not_connected" | "already_published" }
  | { status: "published"; videoId: string }
  | { status: "needs_reconnect" | "no_video" | "unconfirmed" }
  | { status: "failed"; reason: string };

export function isHealthy(result: YoutubePublishResult): boolean {
  return result.status === "published" || result.status === "already_published" || result.status === "not_connected";
}

export async function publishYoutube(ports: YoutubePublishPorts): Promise<YoutubePublishResult> {
  const account = await ports.loadToken();
  if (account.kind === "none") return { status: "not_connected" };
  if (account.kind === "reconnect") return { status: "needs_reconnect" };
  const day = await ports.loadVideo();
  if (!day) return { status: "no_video" };
  const access = await ports.refreshAccess(account.refreshToken);
  if (!access.ok) {
    if (!access.revoked) return { status: "failed", reason: "token" };
    await ports.markReconnect();
    return { status: "needs_reconnect" };
  }
  const bytes = await day.read();
  if (!bytes) return { status: "no_video" };
  const claim = await ports.claim(day.questionId);
  if (claim === "published") return { status: "already_published" };
  if (claim !== "claimed") return { status: "unconfirmed" };
  const uploaded = await ports.upload(access.accessToken, bytes, day.video);
  if (uploaded.ok) {
    await ports.finish({ status: "published", externalId: uploaded.videoId });
    return { status: "published", videoId: uploaded.videoId };
  }
  await ports.finish({ status: uploaded.confirmed ? "failed" : "posting", reason: uploaded.reason });
  return uploaded.confirmed ? { status: "failed", reason: uploaded.reason } : { status: "unconfirmed" };
}
