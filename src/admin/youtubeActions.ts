"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/server/admin";
import type { AccountActionStatus } from "@/server/socialPublish";
import { publishYoutubeDay, removeYoutubeAccount } from "@/server/youtubeAccount";
import { todayInTokyo } from "@/social/dates";

const SOCIAL_PAGE = "/admin/social";

export async function publishYoutubeNow(): Promise<AccountActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const result = await publishYoutubeDay(todayInTokyo()).catch(() => null);
  revalidatePath(SOCIAL_PAGE);
  return result?.status ?? "unavailable";
}

export async function disconnectYoutube(): Promise<AccountActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const removed = await removeYoutubeAccount();
  revalidatePath(SOCIAL_PAGE);
  return removed ? "disconnected" : "unavailable";
}
