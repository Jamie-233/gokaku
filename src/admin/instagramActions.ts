"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/server/admin";
import { publishInstagramDay, removeInstagramAccount } from "@/server/instagramAccount";
import type { AccountActionStatus } from "@/server/socialPublish";
import { todayInTokyo } from "@/social/dates";

const SOCIAL_PAGE = "/admin/social";

export async function publishInstagramNow(): Promise<AccountActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const result = await publishInstagramDay(todayInTokyo()).catch(() => null);
  revalidatePath(SOCIAL_PAGE);
  return result?.status ?? "unavailable";
}

export async function disconnectInstagram(): Promise<AccountActionStatus> {
  if (!(await isAdmin())) return "unavailable";
  const removed = await removeInstagramAccount();
  revalidatePath(SOCIAL_PAGE);
  return removed ? "disconnected" : "unavailable";
}
