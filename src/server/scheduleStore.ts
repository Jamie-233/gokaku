import { loadContent, type Content } from "@/content/model";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { examOfQuestion, isExamLevel, parseExamId } from "@/domain/exams";
import {
  buildAiMentionDraft,
  buildDailyQuestionDraft,
  buildSeoIndexDraft,
  buildSwappedDailyQuestionDraft,
  type GeneratedDraft,
} from "@/schedule/generators";
import {
  isTaskKind,
  isTaskStatus,
  jstDateAndTimeToUtcIso,
  TASK_TRANSITIONS,
  type ChecklistItem,
  type PlatformContentBlock,
  type ScheduleDefault,
  type ScheduledTask,
  type TaskAction,
  type TaskKind,
  type TaskPayload,
  type TaskStatus,
} from "@/schedule/model";
import { todayInTokyo } from "@/social/dates";
import { parseSocialExam, socialProfile } from "@/social/profile";
import { createServiceClient } from "./admin";
import { sendScheduleNotification } from "./scheduleNotify";
import { runTick, type ScheduleTickPorts, type TickSummary } from "./scheduleTick";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

type DefaultRow = {
  kind: string;
  enabled: boolean;
  default_time_jst: string;
  weekday: number | null;
  notify_before_minutes: number;
  default_platforms: string[] | null;
  notify_email: string | null;
  updated_at: string;
};

type TaskRow = {
  id: string;
  kind: string;
  scheduled_date: string;
  scheduled_at: string;
  status: string;
  title: string;
  platforms: string[] | null;
  question_id: string | null;
  payload: unknown;
  notes: string | null;
  published_urls: unknown;
  notified_at: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

function parsePayload(raw: unknown): TaskPayload {
  if (typeof raw !== "object" || raw === null) return { blocks: [] };
  const record = raw as Record<string, unknown>;
  const rawBlocks = Array.isArray(record.blocks) ? record.blocks : [];
  const blocks: PlatformContentBlock[] = rawBlocks
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item): PlatformContentBlock => {
      const phase = item.phase === "post" || item.phase === "answer" ? item.phase : undefined;
      return {
        platform: typeof item.platform === "string" ? item.platform : "",
        label: typeof item.label === "string" ? item.label : "",
        text: typeof item.text === "string" ? item.text : "",
        ...(phase ? { phase } : {}),
        ...(typeof item.language === "string" ? { language: item.language } : {}),
      };
    })
    .filter((item) => item.platform !== "");

  const rawChecklist = Array.isArray(record.checklist) ? record.checklist : undefined;
  const checklist: ChecklistItem[] | undefined = rawChecklist
    ? rawChecklist
        .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
        .map((item, index) => ({
          id: typeof item.id === "string" && item.id ? item.id : `item_${index + 1}`,
          label: typeof item.label === "string" ? item.label : "",
          done: Boolean(item.done),
          value: typeof item.value === "string" ? item.value : "",
        }))
    : undefined;

  const exam = typeof record.exam === "string" ? parseExamId(record.exam) : null;
  const level = typeof record.level === "string" && isExamLevel(exam ?? "jlpt", record.level) ? record.level : undefined;
  const questionType = typeof record.questionType === "string" ? record.questionType : undefined;

  return {
    ...(exam ? { exam } : {}),
    ...(level ? { level } : {}),
    ...(questionType ? { questionType } : {}),
    blocks,
    ...(checklist ? { checklist } : {}),
  };
}

function parsePublishedUrls(raw: unknown): Record<string, string> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") result[key] = value;
  }
  return result;
}

function toDefault(row: DefaultRow): ScheduleDefault {
  const kind: TaskKind = isTaskKind(row.kind) ? row.kind : "daily_question";
  return {
    kind,
    enabled: Boolean(row.enabled),
    defaultTimeJst: row.default_time_jst,
    weekday: typeof row.weekday === "number" ? row.weekday : null,
    notifyBeforeMinutes: row.notify_before_minutes,
    defaultPlatforms: Array.isArray(row.default_platforms) ? row.default_platforms : [],
    notifyEmail: row.notify_email ?? "",
    updatedAt: row.updated_at,
  };
}

function toTask(row: TaskRow): ScheduledTask {
  const kind: TaskKind = isTaskKind(row.kind) ? row.kind : "daily_question";
  const status: TaskStatus = isTaskStatus(row.status) ? row.status : "pending_review";
  return {
    id: row.id,
    kind,
    scheduledDate: row.scheduled_date,
    scheduledAt: row.scheduled_at,
    status,
    title: row.title,
    platforms: Array.isArray(row.platforms) ? row.platforms : [],
    questionId: row.question_id ?? null,
    payload: parsePayload(row.payload),
    notes: row.notes ?? "",
    publishedUrls: parsePublishedUrls(row.published_urls),
    notifiedAt: row.notified_at ?? null,
    approvedAt: row.approved_at ?? null,
    publishedAt: row.published_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function loadScheduleDefaults(): Promise<ScheduleDefault[] | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service.from("schedule_defaults").select("*").order("kind");
  if (error) throw new Error(error.message);
  return ((data ?? []) as DefaultRow[]).map(toDefault);
}

export async function saveScheduleDefault(input: {
  kind: TaskKind;
  enabled: boolean;
  defaultTimeJst: string;
  weekday: number | null;
  notifyBeforeMinutes: number;
  defaultPlatforms: string[];
  notifyEmail: string;
}): Promise<ScheduleDefault | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service
    .from("schedule_defaults")
    .update({
      enabled: input.enabled,
      default_time_jst: input.defaultTimeJst,
      weekday: input.weekday,
      notify_before_minutes: input.notifyBeforeMinutes,
      default_platforms: input.defaultPlatforms,
      notify_email: input.notifyEmail,
    })
    .eq("kind", input.kind)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toDefault(data as DefaultRow);
}

export async function loadScheduledTasks(limit = 60): Promise<ScheduledTask[] | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service
    .from("scheduled_tasks")
    .select("*")
    .order("scheduled_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as TaskRow[]).map(toTask);
}

export async function loadScheduledTaskById(id: string): Promise<ScheduledTask | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service.from("scheduled_tasks").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toTask(data as TaskRow) : null;
}

async function loadDailyContent(): Promise<Content> {
  return loadContent(await readWorkingSnapshot(process.cwd())).content;
}

async function loadExcludedQuestionIds(service: ServiceClient): Promise<Set<string>> {
  const { data, error } = await service
    .from("scheduled_tasks")
    .select("question_id")
    .eq("kind", "daily_question")
    .in("status", ["approved", "published"])
    .not("question_id", "is", null);
  if (error) throw new Error(error.message);
  return new Set(
    ((data ?? []) as { question_id: string | null }[])
      .map((row) => row.question_id)
      .filter((id): id is string => typeof id === "string" && id !== ""),
  );
}

async function buildDraft(kind: TaskKind, dateYmd: string): Promise<GeneratedDraft> {
  if (kind === "daily_question") return buildDailyQuestionDraft(await loadDailyContent(), dateYmd);
  if (kind === "ai_mention_check") return buildAiMentionDraft(dateYmd);
  return buildSeoIndexDraft(dateYmd);
}

async function insertDraftIfMissing(service: ServiceClient, taskDefault: ScheduleDefault, dateYmd: string): Promise<boolean> {
  const { data: existing, error: existingError } = await service
    .from("scheduled_tasks")
    .select("id")
    .eq("kind", taskDefault.kind)
    .eq("scheduled_date", dateYmd)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) return false;

  const draft = await buildDraft(taskDefault.kind, dateYmd);
  const { data, error } = await service
    .from("scheduled_tasks")
    .upsert(
      {
        kind: taskDefault.kind,
        scheduled_date: dateYmd,
        scheduled_at: jstDateAndTimeToUtcIso(dateYmd, taskDefault.defaultTimeJst),
        status: "pending_review",
        title: draft.title,
        platforms: taskDefault.defaultPlatforms,
        question_id: draft.questionId,
        payload: draft.payload,
      },
      { onConflict: "kind,scheduled_date", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

async function loadDefault(service: ServiceClient, kind: TaskKind): Promise<ScheduleDefault> {
  const { data, error } = await service.from("schedule_defaults").select("*").eq("kind", kind).single();
  if (error) throw new Error(error.message);
  return toDefault(data as DefaultRow);
}

export async function generateDraftForKind(
  kind: TaskKind,
  dateYmd: string = todayInTokyo(),
): Promise<{ task: ScheduledTask; created: boolean } | null> {
  const service = createServiceClient();
  if (!service) return null;

  const created = await insertDraftIfMissing(service, await loadDefault(service, kind), dateYmd);
  const { data, error } = await service
    .from("scheduled_tasks")
    .select("*")
    .eq("kind", kind)
    .eq("scheduled_date", dateYmd)
    .single();
  if (error) throw new Error(error.message);
  return { task: toTask(data as TaskRow), created };
}

export async function swapDailyQuestion(taskId: string, requestedLevel?: string): Promise<ScheduledTask | null> {
  const service = createServiceClient();
  if (!service) return null;

  const existing = await loadScheduledTaskById(taskId);
  if (!existing || existing.kind !== "daily_question" || existing.status !== "pending_review") return null;

  const excluded = await loadExcludedQuestionIds(service);
  if (existing.questionId) excluded.add(existing.questionId);

  const exam = parseSocialExam(existing.payload.exam ?? examOfQuestion(existing.questionId ?? ""));
  if (!exam) return null;
  const level = requestedLevel ?? existing.payload.level ?? socialProfile(exam).draftLevels[0];
  if (!isExamLevel(exam, level)) return null;

  const draft = buildSwappedDailyQuestionDraft(await loadDailyContent(), existing.scheduledDate, exam, level, excluded);
  if (!draft) return null;

  const { data, error } = await service
    .from("scheduled_tasks")
    .update({
      title: draft.title,
      question_id: draft.questionId,
      payload: draft.payload,
    })
    .eq("id", taskId)
    .eq("status", "pending_review")
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toTask(data as TaskRow) : null;
}

export async function updateScheduledTask(input: {
  id: string;
  title: string;
  platforms: string[];
  scheduledDate: string;
  scheduledAt: string;
  payload: unknown;
  notes: string;
  publishedUrls: Record<string, string>;
}): Promise<ScheduledTask | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { data, error } = await service
    .from("scheduled_tasks")
    .update({
      title: input.title,
      platforms: input.platforms,
      scheduled_date: input.scheduledDate,
      scheduled_at: input.scheduledAt,
      payload: parsePayload(input.payload),
      notes: input.notes,
      published_urls: input.publishedUrls,
    })
    .eq("id", input.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toTask(data as TaskRow);
}

function transitionPatch(action: TaskAction, nowIso: string): Record<string, unknown> {
  const status = TASK_TRANSITIONS[action].to;
  if (action === "approve") return { status, approved_at: nowIso };
  if (action === "mark_published") return { status, published_at: nowIso };
  if (action === "reopen") return { status, approved_at: null, published_at: null };
  return { status };
}

export async function transitionScheduledTaskStatus(
  id: string,
  action: TaskAction,
  now: Date = new Date(),
): Promise<ScheduledTask | "not_allowed" | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { data, error } = await service
    .from("scheduled_tasks")
    .update(transitionPatch(action, now.toISOString()))
    .eq("id", id)
    .in("status", [...TASK_TRANSITIONS[action].from])
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toTask(data as TaskRow) : "not_allowed";
}

export async function markTaskNotified(id: string, now: Date = new Date()): Promise<void> {
  const service = createServiceClient();
  if (!service) return;
  const { error } = await service.from("scheduled_tasks").update({ notified_at: now.toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

function toTasks({ data, error }: { data: unknown[] | null; error: { message: string } | null }): ScheduledTask[] {
  if (error) throw new Error(error.message);
  return ((data ?? []) as TaskRow[]).map(toTask);
}

function tickPorts(service: ServiceClient): ScheduleTickPorts {
  const tasks = () => service.from("scheduled_tasks").select("*");
  return {
    async loadDefaults() {
      const { data, error } = await service.from("schedule_defaults").select("*").order("kind");
      if (error) throw new Error(error.message);
      return ((data ?? []) as DefaultRow[]).map(toDefault);
    },
    createDraftIfMissing: (taskDefault, dateYmd) => insertDraftIfMissing(service, taskDefault, dateYmd),
    loadPendingUnnotified: async () => toTasks(await tasks().eq("status", "pending_review").is("notified_at", null)),
    loadApprovedDue: async (now) => toTasks(await tasks().eq("status", "approved").lte("scheduled_at", now.toISOString())),
    notify: (task, taskDefault, mode) => sendScheduleNotification(task, taskDefault, mode),
    markNotified: (id, now) => markTaskNotified(id, now),
  };
}

export async function runScheduleTick(now: Date = new Date()): Promise<TickSummary> {
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };
  return runTick(tickPorts(service), now);
}
