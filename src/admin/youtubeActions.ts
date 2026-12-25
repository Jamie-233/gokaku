"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/server/admin";
import { publishYoutubeDay, removeYoutubeAccount } from "@/server/youtubeAccount";
import type { YoutubePublishResult } from "@/server/youtubePublish";
import { todayInTokyo } from "@/social/pick";

const SOCIAL_PAGE = "/admin/social";

export type YoutubeActionStatus = YoutubePublishResult["status"] | "not_configured" | "unavailable" | "disconnected";

export async function publishYoutubeNow(): Promise<YoutubeActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const result = await publishYoutubeDay(todayInTokyo()).catch(() => null);
  revalidatePath(SOCIAL_PAGE);
  return result?.status ?? "unavailable";
}

export async function disconnectYoutube(): Promise<YoutubeActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const removed = await removeYoutubeAccount();
  revalidatePath(SOCIAL_PAGE);
  return removed ? "disconnected" : "unavailable";
}
