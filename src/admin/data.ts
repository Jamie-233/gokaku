import path from "node:path";
import { aiProviderConfig } from "@/ai/chatStream";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { validateContent } from "@/content/validate";
import { EXAM_IDS, EXAMS, type ExamId } from "@/domain/exams";
import { LANGUAGE_CODES, isLanguageCode, type Explanations } from "@/i18n/languages";
import { createServiceClient } from "@/server/admin";
import { todayInTokyo } from "@/social/dates";
import { SOCIAL_EXAMS, socialProfile, type LevelRef } from "@/social/profile";
import { examOfDay } from "@/social/rotation";
import { buildGrowthFunnel, buildOmikujiMetrics, buildRetention, buildSegmentFunnel, cohortStart, withLandingLocale, type AttributionRow, type SegmentRow, type GrowthFunnel, type GrowthInput, type OmikujiMetrics, type RetentionRow } from "./growth";
import { aiUsageCap, aiUsageSince, summarizeAiUsage, type AiUsageCap, type AiUsageDay, type AiUsageRow } from "./aiUsage";
import type { SocialQuestion } from "./social";
import { activeEntitlements, signInProviders, type ActiveEntitlement, type EntitlementRow } from "./view";

export const ADMIN_PAGE_SIZE = 50;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const QUALITY_MIN_ATTEMPTS = 10;
const QUALITY_MAX_ACCURACY = 0.25;

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type QualityAlert = {
  questionId: string;
  attempts: number;
  accuracy: number;
  stem: string | null;
};

export type ExamDistribution = { exam: ExamId; sections: readonly string[]; rows: { level: string; counts: number[] }[] };

export function examDistributions(countOf: (exam: ExamId, level: string, section: string) => number): ExamDistribution[] {
  return EXAM_IDS.map((exam) => ({
    exam,
    sections: EXAMS[exam].sections,
    rows: EXAMS[exam].levels.map((level) => ({ level, counts: EXAMS[exam].sections.map((section) => countOf(exam, level, section)) })),
  })).filter((table) => table.exam === "jlpt" || table.rows.some((row) => row.counts.some((value) => value > 0)));
}

export type Overview = {
  users: number;
  admins: number;
  activeQuestions: number;
  inactiveQuestions: number;
  vocabCount: number;
  grammarCount: number;
  attemptsWeek: number;
  entitlements: number;
  distribution: ExamDistribution[];
  alerts: QualityAlert[];
};

export function detectQualityAlerts(
  attempts: readonly { question_id: string; is_correct: boolean }[],
  stems: ReadonlyMap<string, string | null>,
): QualityAlert[] {
  const stats = new Map<string, { total: number; correct: number }>();
  for (const row of attempts) {
    const current = stats.get(row.question_id) ?? { total: 0, correct: 0 };
    current.total += 1;
    if (row.is_correct) current.correct += 1;
    stats.set(row.question_id, current);
  }
  const alerts: QualityAlert[] = [];
  for (const [questionId, { total, correct }] of stats) {
    if (total < QUALITY_MIN_ATTEMPTS) continue;
    const accuracy = correct / total;
    if (accuracy < QUALITY_MAX_ACCURACY) {
      alerts.push({ questionId, attempts: total, accuracy, stem: stems.get(questionId) ?? null });
    }
  }
  return alerts.sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts).slice(0, 10);
}

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const { count: total, error } = await query;
  if (error) throw new Error(error.message);
  return total ?? 0;
}

async function safeCount(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>,
): Promise<number> {
  const { count: total, error } = await query;
  return error ? 0 : (total ?? 0);
}

function questionCount(service: ServiceClient) {
  return service.from("questions").select("id", { count: "exact", head: true });
}

export async function loadOverview(): Promise<Overview | null> {
  const service = createServiceClient();
  if (!service) return null;
  const now = new Date();
  const cells = EXAM_IDS.flatMap((exam) => EXAMS[exam].levels.flatMap((level) => EXAMS[exam].sections.map((section) => ({ exam, level, section }))));
  const [
    users,
    admins,
    activeQuestions,
    inactiveQuestions,
    vocabCount,
    grammarCount,
    attemptsWeek,
    entitlements,
    cellCounts,
    recentAttempts,
  ] = await Promise.all([
    count(service.from("profiles").select("user_id", { count: "exact", head: true })),
    count(service.from("profiles").select("user_id", { count: "exact", head: true }).eq("role", "admin")),
    count(questionCount(service).eq("is_active", true)),
    count(questionCount(service).eq("is_active", false)),
    safeCount(service.from("vocab_entries").select("id", { count: "exact", head: true }).eq("is_active", true)),
    safeCount(service.from("grammar_entries").select("id", { count: "exact", head: true }).eq("is_active", true)),
    count(service.from("attempts").select("id", { count: "exact", head: true }).gte("answered_at", new Date(now.getTime() - WEEK_MS).toISOString())),
    count(service.from("entitlements").select("id", { count: "exact", head: true }).or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)),
    Promise.all(cells.map(({ exam, level, section }) => count(questionCount(service).eq("is_active", true).eq("exam", exam).eq("level", level).eq("section", section)))),
    service.from("attempts").select("question_id, is_correct").order("answered_at", { ascending: false }).limit(5000),
  ]);
  const cellCount = new Map(cells.map(({ exam, level, section }, index) => [`${exam}:${level}:${section}`, cellCounts[index]]));
  const distribution = examDistributions((exam, level, section) => cellCount.get(`${exam}:${level}:${section}`) ?? 0);

  const rawAttempts = (recentAttempts.data ?? []) as { question_id: string; is_correct: boolean }[];
  const prelim = detectQualityAlerts(rawAttempts, new Map());
  const stemMap = new Map<string, string | null>();
  if (prelim.length > 0) {
    const { data: stemRows } = await service
      .from("questions")
      .select("id, stem")
      .in("id", prelim.map((a) => a.questionId))
      .eq("is_active", true);
    for (const row of (stemRows ?? []) as { id: string; stem: string | null }[]) {
      stemMap.set(row.id, row.stem);
    }
  }
  const alerts = prelim
    .filter((alert) => stemMap.has(alert.questionId))
    .map((alert) => ({ ...alert, stem: stemMap.get(alert.questionId) ?? null }));

  return {
    users,
    admins,
    activeQuestions,
    inactiveQuestions,
    vocabCount,
    grammarCount,
    attemptsWeek,
    entitlements,
    distribution,
    alerts,
  };
}

const GROWTH_PAGE_SIZE = 1000;

async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += GROWTH_PAGE_SIZE) {
    const { data, error } = await page(from, from + GROWTH_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < GROWTH_PAGE_SIZE) return rows;
  }
}

export type GrowthOverview = {
  funnel: GrowthFunnel;
  channels: SegmentRow[];
  countries: SegmentRow[];
  locales: SegmentRow[];
  levels: SegmentRow[];
  retention: RetentionRow[];
  omikuji: OmikujiMetrics;
};

export async function loadGrowthOverview(now: Date): Promise<GrowthOverview | null> {
  const service = createServiceClient();
  if (!service) return null;
  const since = cohortStart(now);
  const [signups, attempts, mockSubmissions, purchases, attributions] = await Promise.all([
    readAllPages<GrowthInput["signups"][number]>((from, to) =>
      service.from("profiles").select("user_id, created_at, locale").neq("role", "admin").gte("created_at", since).order("user_id").range(from, to),
    ),
    readAllPages<GrowthInput["attempts"][number]>((from, to) =>
      service.from("attempts").select("user_id, answered_at, source, question_id").gte("answered_at", since).order("id").range(from, to),
    ),
    readAllPages<GrowthInput["mockSubmissions"][number]>((from, to) =>
      service.from("mock_sessions").select("user_id, mode").eq("status", "submitted").gte("submitted_at", since).order("id").range(from, to),
    ),
    readAllPages<GrowthInput["purchases"][number]>((from, to) =>
      service.from("entitlements").select("user_id").not("stripe_checkout_session_id", "is", null).gte("created_at", since).order("id").range(from, to),
    ),
    readAllPages<AttributionRow>((from, to) =>
      service.from("user_attributions").select("user_id, source, medium, country, landing_path").gte("created_at", since).order("user_id").range(from, to),
    ),
  ]);
  const input = { signups: withLandingLocale(signups, attributions), attempts, mockSubmissions, purchases };
  return {
    funnel: buildGrowthFunnel(input, now),
    channels: buildSegmentFunnel(input, attributions, "channel"),
    countries: buildSegmentFunnel(input, attributions, "country"),
    locales: buildSegmentFunnel(input, attributions, "locale"),
    levels: buildSegmentFunnel(input, attributions, "level"),
    retention: buildRetention(input, now),
    omikuji: buildOmikujiMetrics(attempts),
  };
}

export type FlaggedFollowup = { id: number; question_id: string; locale: string; question: string | null; answer: string | null; created_at: string };

export type AiUsageOverview = { days: AiUsageDay[]; cap: AiUsageCap; configured: boolean; flagged: FlaggedFollowup[] };

export async function loadAiUsage(now: Date): Promise<AiUsageOverview | null> {
  const service = createServiceClient();
  if (!service) return null;
  const since = aiUsageSince(now).toISOString();
  const [rows, flagged] = await Promise.all([
    readAllPages<AiUsageRow>((from, to) =>
      service.from("ai_followups").select("created_at, input_tokens, output_tokens, flagged").gte("created_at", since).order("id").range(from, to),
    ),
    service
      .from("ai_followups")
      .select("id, question_id, locale, question, answer, created_at")
      .eq("flagged", true)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (flagged.error) throw new Error(flagged.error.message);
  const config = aiProviderConfig(process.env);
  const prices = config?.prices ?? null;
  return { days: summarizeAiUsage(rows, prices, now), cap: aiUsageCap(prices), configured: config !== null, flagged: (flagged.data ?? []) as FlaggedFollowup[] };
}

export async function loadGrowthFunnel(now: Date): Promise<GrowthFunnel | null> {
  const overview = await loadGrowthOverview(now);
  return overview ? overview.funnel : null;
}

export type QuestionRow = {
  id: string;
  exam: ExamId;
  level: string;
  section: string;
  question_type: string;
  stem: string | null;
  is_free: boolean;
  is_active: boolean;
  updated_at: string;
};

export type QuestionFilter = { exam: ExamId; level: string | null; section: string | null; page: number };

export async function loadQuestions(filter: QuestionFilter): Promise<{ rows: QuestionRow[]; total: number } | null> {
  const service = createServiceClient();
  if (!service) return null;
  let query = service
    .from("questions")
    .select("id, exam, level, section, question_type, stem, is_free, is_active, updated_at", { count: "exact" })
    .eq("exam", filter.exam)
    .order("id");
  if (filter.level) query = query.eq("level", filter.level);
  if (filter.section) query = query.eq("section", filter.section);
  const from = (filter.page - 1) * ADMIN_PAGE_SIZE;
  const { data, count: total, error } = await query.range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as QuestionRow[], total: total ?? 0 };
}

export type UserRow = {
  id: string;
  email: string | null;
  providers: string[];
  role: string;
  entitlements: ActiveEntitlement[];
  createdAt: string;
  lastSignInAt: string | null;
};

export async function loadUsers(page: number): Promise<{ rows: UserRow[]; total: number } | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service.auth.admin.listUsers({ page, perPage: ADMIN_PAGE_SIZE });
  if (error) throw new Error(error.message);
  const ids = data.users.map((user) => user.id);
  const [profiles, entitlements, total] = await Promise.all([
    ids.length ? service.from("profiles").select("user_id, role").in("user_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length
      ? service
          .from("entitlements")
          .select("id, user_id, scope, expires_at, stripe_subscription_id, stripe_checkout_session_id")
          .in("user_id", ids)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    count(service.from("profiles").select("user_id", { count: "exact", head: true })),
  ]);
  if (profiles.error) throw new Error(profiles.error.message);
  if (entitlements.error) throw new Error(entitlements.error.message);
  const roles = new Map((profiles.data ?? []).map((row) => [row.user_id as string, row.role as string]));
  const grants = new Map<string, EntitlementRow[]>();
  for (const row of (entitlements.data ?? []) as (EntitlementRow & { user_id: string })[]) {
    grants.set(row.user_id, [...(grants.get(row.user_id) ?? []), row]);
  }
  const now = new Date();
  const rows = data.users.map((user) => ({
    id: user.id,
    email: user.email ?? null,
    providers: signInProviders(user.app_metadata),
    role: roles.get(user.id) ?? "user",
    entitlements: activeEntitlements(grants.get(user.id) ?? [], now),
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  }));
  return { rows, total };
}

const STUDIO_QUESTIONS_PER_EXAM = 50;

type StudioRow = { id: string; level: string; question_type: string; group_id: string | null; stem: string | null; choices: string[]; answer: number };

function studioExams(): ExamId[] {
  const today = examOfDay(todayInTokyo());
  return [today, ...SOCIAL_EXAMS.filter((exam) => exam !== today)];
}

function studioTypes(exam: ExamId): string[] {
  const { cards, listening } = socialProfile(exam);
  return [...cards.map((card) => card.type), ...(listening?.types ?? [])];
}

function studioIdentity(exam: ExamId, level: string): Pick<SocialQuestion, "exam" | "label" | "tags" | "markers"> {
  const { label, munch } = socialProfile(exam);
  const ref = { level } as LevelRef;
  return {
    exam,
    label: label(ref),
    tags: Object.fromEntries(LANGUAGE_CODES.map((language) => [language, munch.tags[language](ref)])) as SocialQuestion["tags"],
    markers: EXAMS[exam].choiceMarkers,
  };
}

async function studioRows(service: ServiceClient, exam: ExamId): Promise<(StudioRow & { exam: ExamId })[]> {
  const { data } = await service
    .from("questions")
    .select("id, level, question_type, group_id, stem, choices, answer")
    .eq("exam", exam)
    .eq("is_active", true)
    .in("question_type", studioTypes(exam))
    .order("id")
    .limit(STUDIO_QUESTIONS_PER_EXAM);
  return ((data ?? []) as StudioRow[]).map((row) => ({ ...row, exam }));
}

export async function loadSocialQuestions(): Promise<SocialQuestion[]> {
  const service = createServiceClient();
  if (service) {
    const qRows = (await Promise.all(studioExams().map((exam) => studioRows(service, exam)))).flat();
    if (qRows.length > 0) {
      const ids = qRows.map((row) => String(row.id));
      const groupIds = [...new Set(qRows.map((row) => row.group_id).filter((v): v is string => typeof v === "string"))];
      const [{ data: expRows }, { data: passRows }] = await Promise.all([
        service.from("question_explanations").select("question_id, language, body").in("question_id", ids),
        groupIds.length
          ? service.from("passages").select("id, transcript").in("id", groupIds)
          : Promise.resolve({ data: [] }),
      ]);
      const expByQ = new Map<string, Explanations>();
      for (const row of (expRows ?? []) as { question_id: string; language: string; body: string }[]) {
        if (!isLanguageCode(row.language)) continue;
        const current = expByQ.get(row.question_id) ?? {};
        current[row.language] = row.body;
        expByQ.set(row.question_id, current);
      }
      const transcriptByGroup = new Map<string, string | null>(
        ((passRows ?? []) as { id: string; transcript?: string | null }[]).map((row) => [row.id, row.transcript ?? null]),
      );
      return qRows.map((row) => ({
        ...studioIdentity(row.exam, row.level),
        id: row.id,
        stem: row.stem ?? "",
        choices: row.choices,
        answer: row.answer,
        explanations: expByQ.get(row.id) ?? {},
        transcript: row.group_id ? (transcriptByGroup.get(row.group_id) ?? null) : null,
      }));
    }
  }

  const { content } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  const passages = new Map(content.passages.map((p) => [p.id, p]));
  return studioExams().flatMap((exam) =>
    content.questions
      .filter((q) => q.exam === exam && q.isActive && studioTypes(exam).includes(q.questionType))
      .slice(0, STUDIO_QUESTIONS_PER_EXAM)
      .map((q) => ({
        ...studioIdentity(q.exam, q.level),
        id: q.id,
        stem: q.stem,
        choices: q.choices,
        answer: q.answer,
        explanations: q.explanations,
        transcript: q.group ? (passages.get(q.group.id)?.transcript ?? null) : null,
      })),
  );
}
