"use server";

import { createSupabaseServer } from "@/auth/server";
import { isLanguageCode } from "@/i18n/languages";
import { DEFAULT_REMINDER_HOUR, parseTimezone } from "@/practice/reminder";

export type ReminderSettings = { enabled: boolean; hour: number } | null;

export async function saveReminderSettings(input: {
  enabled: boolean;
  hour: number;
  timezone: string;
  locale: string;
}): Promise<{ ok: boolean }> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false };
  if (typeof input.enabled !== "boolean" || !Number.isInteger(input.hour) || input.hour < 0 || input.hour > 23) {
    return { ok: false };
  }
  const timezone = parseTimezone(input.timezone);
  const { data, error } = await supabase
    .from("study_plans")
    .update({ reminder_enabled: input.enabled, reminder_hour: input.hour, ...(timezone ? { timezone } : {}) })
    .eq("user_id", auth.user.id)
    .select("user_id");
  if (error || !data?.length) return { ok: false };
  if (isLanguageCode(input.locale)) {
    await supabase.from("profiles").update({ locale: input.locale }).eq("user_id", auth.user.id);
  }
  return { ok: true };
}

export async function loadReminderSettings(): Promise<ReminderSettings> {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("study_plans")
    .select("reminder_enabled, reminder_hour")
    .eq("user_id", auth.user.id)
    .maybeSingle<{ reminder_enabled: boolean; reminder_hour: number | null }>();
  return data ? { enabled: data.reminder_enabled, hour: data.reminder_hour ?? DEFAULT_REMINDER_HOUR } : null;
}
