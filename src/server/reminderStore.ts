import { EXAMS, parseExamId } from "@/domain/exams";
import { DEFAULT_LANGUAGE, isLanguageCode } from "@/i18n/languages";
import type { ReminderCandidate } from "@/practice/reminder";
import { createServiceClient } from "./admin";
import { parseRemindersSetting, REMINDERS_SETTING_KEY, type ReminderStore } from "./studyReminders";

type CandidateRow = {
  user_id: string;
  exam: string;
  level: string;
  exam_date: string;
  reminder_hour: number | null;
  timezone: string | null;
  unsubscribe_token: string;
};

export function supabaseReminderStore(): ReminderStore | null {
  const service = createServiceClient();
  if (!service) return null;
  return {
    async remindersEnabled() {
      const { data, error } = await service.from("app_settings").select("value").eq("key", REMINDERS_SETTING_KEY).maybeSingle();
      return !error && parseRemindersSetting(data?.value);
    },
    async listCandidates() {
      const { data, error } = await service
        .from("study_plans")
        .select("user_id, exam, level, exam_date, reminder_hour, timezone, unsubscribe_token")
        .eq("reminder_enabled", true)
        .not("exam", "is", null)
        .returns<CandidateRow[]>();
      if (error || !data) return [];
      const ids = data.map((row) => row.user_id);
      const { data: profiles } = ids.length
        ? await service.from("profiles").select("user_id, locale").in("user_id", ids)
        : { data: [] };
      const locales = new Map((profiles ?? []).map((row) => [row.user_id as string, row.locale as string | null]));
      return data.flatMap((row): ReminderCandidate[] => {
        const exam = parseExamId(row.exam);
        if (!exam) return [];
        const locale = locales.get(row.user_id) ?? "";
        return [
          {
            userId: row.user_id,
            exam,
            level: row.level,
            examDate: row.exam_date,
            reminderHour: row.reminder_hour,
            timezone: row.timezone,
            unsubscribeToken: row.unsubscribe_token,
            locale: isLanguageCode(locale) ? locale : DEFAULT_LANGUAGE,
          },
        ];
      });
    },
    async progress(candidate, since) {
      const prefix = `${EXAMS[candidate.exam].idPrefix(candidate.level)}-%`;
      const [total, attempts] = await Promise.all([
        service.from("questions").select("id", { count: "exact", head: true }).eq("is_active", true).like("id", prefix),
        service.from("attempts").select("question_id, answered_at").eq("user_id", candidate.userId).like("question_id", prefix),
      ]);
      if (total.error || attempts.error || total.count === null) return null;
      const rows = attempts.data ?? [];
      return {
        total: total.count,
        solved: new Set(rows.map((row) => row.question_id)).size,
        today: rows.filter((row) => Date.parse(row.answered_at) >= since).length,
      };
    },
    async claim(userId, sentOn) {
      const { data, error } = await service
        .from("reminder_sends")
        .upsert({ user_id: userId, sent_on: sentOn }, { onConflict: "user_id,sent_on", ignoreDuplicates: true })
        .select("user_id");
      return !error && (data?.length ?? 0) > 0;
    },
    async release(userId, sentOn) {
      await service.from("reminder_sends").delete().eq("user_id", userId).eq("sent_on", sentOn);
    },
    async recipient(userId) {
      const { data, error } = await service.auth.admin.getUserById(userId);
      return error ? null : (data.user?.email ?? null);
    },
  };
}

export async function unsubscribeByToken(token: string): Promise<"done" | "invalid" | "unavailable"> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return "invalid";
  const service = createServiceClient();
  if (!service) return "unavailable";
  const { data, error } = await service
    .from("study_plans")
    .update({ reminder_enabled: false })
    .eq("unsubscribe_token", token)
    .select("user_id");
  if (error) return "unavailable";
  return data.length > 0 ? "done" : "invalid";
}
