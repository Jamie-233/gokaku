import { LEVELS, SECTIONS, type Level, type Section } from "@/domain/jlpt";
import { createServiceClient } from "@/server/admin";
import { activeScopes, signInProviders, type EntitlementRow } from "./view";

export const ADMIN_PAGE_SIZE = 50;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type Overview = {
  users: number;
  admins: number;
  activeQuestions: number;
  inactiveQuestions: number;
  attemptsWeek: number;
  entitlements: number;
  byLevel: Record<Level, Record<Section, number>>;
};

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const { count: total, error } = await query;
  if (error) throw new Error(error.message);
  return total ?? 0;
}

function questionCount(service: ServiceClient) {
  return service.from("questions").select("id", { count: "exact", head: true });
}

export async function loadOverview(): Promise<Overview | null> {
  const service = createServiceClient();
  if (!service) return null;
  const now = new Date();
  const cells = LEVELS.flatMap((level) => SECTIONS.map((section) => ({ level, section })));
  const [users, admins, activeQuestions, inactiveQuestions, attemptsWeek, entitlements, cellCounts] = await Promise.all([
    count(service.from("profiles").select("user_id", { count: "exact", head: true })),
    count(service.from("profiles").select("user_id", { count: "exact", head: true }).eq("role", "admin")),
    count(questionCount(service).eq("is_active", true)),
    count(questionCount(service).eq("is_active", false)),
    count(service.from("attempts").select("id", { count: "exact", head: true }).gte("answered_at", new Date(now.getTime() - WEEK_MS).toISOString())),
    count(service.from("entitlements").select("id", { count: "exact", head: true }).or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)),
    Promise.all(cells.map(({ level, section }) => count(questionCount(service).eq("is_active", true).eq("level", level).eq("section", section)))),
  ]);
  const byLevel = Object.fromEntries(
    LEVELS.map((level) => [level, Object.fromEntries(SECTIONS.map((section) => [section, 0]))]),
  ) as Record<Level, Record<Section, number>>;
  cells.forEach(({ level, section }, index) => {
    byLevel[level][section] = cellCounts[index];
  });
  return { users, admins, activeQuestions, inactiveQuestions, attemptsWeek, entitlements, byLevel };
}

export type QuestionRow = {
  id: string;
  level: Level;
  section: Section;
  question_type: string;
  stem: string | null;
  is_free: boolean;
  is_active: boolean;
  updated_at: string;
};

export type QuestionFilter = { level: Level | null; section: Section | null; page: number };

export async function loadQuestions(filter: QuestionFilter): Promise<{ rows: QuestionRow[]; total: number } | null> {
  const service = createServiceClient();
  if (!service) return null;
  let query = service
    .from("questions")
    .select("id, level, section, question_type, stem, is_free, is_active, updated_at", { count: "exact" })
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
  scopes: string[];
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
      ? service.from("entitlements").select("user_id, scope, expires_at").in("user_id", ids)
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
    scopes: activeScopes(grants.get(user.id) ?? [], now),
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  }));
  return { rows, total };
}
