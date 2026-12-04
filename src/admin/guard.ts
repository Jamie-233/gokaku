import { notFound } from "next/navigation";
import type { LanguageCode } from "@/i18n/languages";
import { isAdmin } from "@/server/admin";

export const ADMIN_LOCALE = "zh" satisfies LanguageCode;

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) notFound();
}
