"use server";

import { createSupabaseServer } from "@/auth/server";
import { isValidPlanDate, newerPlan, parsePlan, type StudyPlan } from "@/practice/plan";

type PlanRow = { exam: string; level: string; exam_date: string; updated_at: string };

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

function fromRow(row: PlanRow | null): StudyPlan | null {
  if (!row) return null;
  return parsePlan({ exam: row.exam, level: row.level, examDate: row.exam_date, createdAt: Date.parse(row.updated_at) });
}

async function upsertPlan(
  { supabase, userId }: NonNullable<Awaited<ReturnType<typeof signedInClient>>>,
  plan: StudyPlan,
  timezone: unknown,
): Promise<boolean> {
  const { error } = await supabase.from("study_plans").upsert(
    {
      user_id: userId,
      exam: plan.exam,
      level: plan.level,
      exam_date: plan.examDate,
      timezone: parseTimezone(timezone),
      updated_at: new Date(plan.createdAt).toISOString(),
    },
    { onConflict: "user_id" },
  );
  return !error;
}

export async function syncStudyPlan(localRaw: unknown, timezone: unknown): Promise<{ plan: StudyPlan | null } | null> {
  const session = await signedInClient();
  if (!session) return null;
  const { data, error } = await session.supabase
    .from("study_plans")
    .select("exam, level, exam_date, updated_at")
    .eq("user_id", session.userId)
    .maybeSingle<PlanRow>();
  if (error) return null;
  const local = parsePlan(localRaw);
  const plan = newerPlan(local, fromRow(data));
  if (plan && plan === local && isValidPlanDate(plan.examDate, Date.now())) {
    if (!(await upsertPlan(session, plan, timezone))) return null;
  }
  return { plan };
}

export async function saveStudyPlan(planRaw: unknown, timezone: unknown): Promise<{ ok: boolean }> {
  const session = await signedInClient();
  if (!session) return { ok: false };
  if (planRaw === null) {
    const { error } = await session.supabase.from("study_plans").delete().eq("user_id", session.userId);
    return { ok: !error };
  }
  const plan = parsePlan(planRaw);
  if (!plan || !isValidPlanDate(plan.examDate, Date.now())) return { ok: false };
  return { ok: await upsertPlan(session, plan, timezone) };
}
