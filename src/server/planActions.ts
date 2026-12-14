"use server";

import { createSupabaseServer } from "@/auth/server";
import { isValidPlanDate, mergePlan, parsePlan, type CloudPlan, type StudyPlan } from "@/practice/plan";

type PlanRow = { exam: string | null; level: string | null; exam_date: string | null };

function parseTimezone(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: raw }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

async function signedInClient() {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ? { supabase, userId: data.user.id } : null;
}

function fromRow(row: PlanRow | null): CloudPlan {
  if (!row) return null;
  return { plan: row.exam === null ? null : parsePlan({ exam: row.exam, level: row.level, examDate: row.exam_date, createdAt: 0 }) };
}

async function writePlan(
  { supabase, userId }: NonNullable<Awaited<ReturnType<typeof signedInClient>>>,
  plan: StudyPlan | null,
  timezoneRaw: unknown,
): Promise<boolean> {
  const timezone = parseTimezone(timezoneRaw);
  const fields = plan
    ? { exam: plan.exam, level: plan.level, exam_date: plan.examDate }
    : { exam: null, level: null, exam_date: null, reminder_enabled: false };
  const { error } = await supabase
    .from("study_plans")
    .upsert({ user_id: userId, ...fields, ...(timezone ? { timezone } : {}) }, { onConflict: "user_id" });
  return !error;
}

function writable(plan: StudyPlan | null): boolean {
  return plan === null || isValidPlanDate(plan.examDate, Date.now());
}

export async function syncStudyPlan(localRaw: unknown, dirty: unknown, timezone: unknown): Promise<{ plan: StudyPlan | null } | null> {
  const session = await signedInClient();
  if (!session) return null;
  const { data, error } = await session.supabase
    .from("study_plans")
    .select("exam, level, exam_date")
    .eq("user_id", session.userId)
    .maybeSingle<PlanRow>();
  if (error) return null;
  const local = parsePlan(localRaw);
  const cloud = fromRow(data);
  const merge = mergePlan(local, dirty === true, cloud);
  if (merge === "pull") return { plan: cloud?.plan ?? null };
  if (merge === "push" && writable(local) && !(await writePlan(session, local, timezone))) return null;
  return { plan: local };
}

export async function saveStudyPlan(planRaw: unknown, timezone: unknown): Promise<{ ok: boolean }> {
  const session = await signedInClient();
  if (!session) return { ok: false };
  const plan = planRaw === null ? null : parsePlan(planRaw);
  if ((planRaw !== null && !plan) || !writable(plan)) return { ok: false };
  return { ok: await writePlan(session, plan, timezone) };
}
