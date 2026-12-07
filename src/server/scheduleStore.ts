import path from "node:path";
import type { Content, MockEntry, Passage, Question } from "@/content/model";
import { parseQuestionType } from "@/content/questionTypes";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { validateContent } from "@/content/validate";
import { parseLevel, parseSection, type Level } from "@/domain/jlpt";
import { isLanguageCode, type Explanations } from "@/i18n/languages";
import { buildAiMentionDraft, buildDailyQuestionDraft, buildSeoIndexDraft } from "@/schedule/generators";
import {
  isTaskKind,
  isTaskStatus,
  jstDateAndTimeToUtcIso,
  jstWeekday,
  type ChecklistItem,
  type PlatformContentBlock,
  type ScheduleDefault,
  type ScheduledTask,
  type TaskKind,
  type TaskPayload,
  type TaskStatus,
} from "@/schedule/model";
import { todayInTokyo } from "@/social/pick";
import { createServiceClient } from "./admin";
import { publishTaskToPlatforms } from "./publishers";
import { sendScheduleNotification } from "./scheduleNotify";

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

export type TickSummary =
  | { ok: true; created: number; notified: number; reminded: number; published: number }
  | { ok: false; reason: "unavailable" };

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

  const level = typeof record.level === "string" ? (parseLevel(record.level) ?? undefined) : undefined;
  const questionType = typeof record.questionType === "string" ? record.questionType : undefined;

  return {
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

async function loadContentFromService(service: ServiceClient): Promise<Content> {
  const { data: qRows } = await service
    .from("questions")
    .select("id, level, section, question_type, group_id, group_order, stem, choices, answer, audio_id, image_id, is_free, is_active, tags")
    .eq("is_active", true)
    .eq("is_free", true)
    .order("id")
    .limit(500);

  if (qRows && qRows.length > 0) {
    const ids = qRows.map((row) => String(row.id));
    const groupIds = [...new Set(qRows.map((row) => row.group_id).filter((value): value is string => typeof value === "string"))];
    const [{ data: expRows }, { data: passRows }, { data: mockRows }] = await Promise.all([
      service.from("question_explanations").select("question_id, language, body").in("question_id", ids),
      groupIds.length
        ? service.from("passages").select("id, level, section, body, transcript, audio_id, image_id, is_active").in("id", groupIds)
        : Promise.resolve({ data: [] }),
      service.from("mock_questions").select("mock_id, position, question_id").in("question_id", ids),
    ]);

    const expByQ = new Map<string, Explanations>();
    for (const row of (expRows ?? []) as { question_id: string; language: string; body: string }[]) {
      if (!isLanguageCode(row.language)) continue;
      const current = expByQ.get(row.question_id) ?? {};
      current[row.language] = row.body;
      expByQ.set(row.question_id, current);
    }

    const questions: Question[] = [];
    for (const row of qRows as {
      id: string;
      level: string;
      section: string;
      question_type: string;
      group_id: string | null;
      group_order: number | null;
      stem: string | null;
      choices: string[];
      answer: number;
      audio_id: string | null;
      image_id: string | null;
      is_free: boolean;
      is_active: boolean;
      tags: string[] | null;
    }[]) {
      const level = parseLevel(row.level);
      const section = parseSection(row.section);
      const questionType = parseQuestionType(row.question_type);
      if (!level || !section || !questionType) continue;
      questions.push({
        id: row.id,
        level,
        section,
        questionType,
        group: row.group_id ? { id: row.group_id, order: row.group_order ?? 1 } : null,
        stem: row.stem ?? "",
        choices: row.choices,
        answer: row.answer,
        explanations: expByQ.get(row.id) ?? {},
        audioId: row.audio_id ?? null,
        imageId: row.image_id ?? null,
        isFree: row.is_free,
        isActive: row.is_active,
        tags: Array.isArray(row.tags) ? row.tags : [],
        source: { file: "db", row: 0 },
      });
    }

    const passages: Passage[] = [];
    for (const row of (passRows ?? []) as {
      id: string;
      level: string;
      section: string;
      body: string | null;
      transcript: string | null;
      audio_id: string | null;
      image_id: string | null;
      is_active: boolean;
    }[]) {
      const level = parseLevel(row.level);
      const section = parseSection(row.section);
      if (!level || !section) continue;
      passages.push({
        id: row.id,
        level,
        section,
        body: row.body ?? null,
        transcript: row.transcript ?? null,
        audioId: row.audio_id ?? null,
        imageId: row.image_id ?? null,
        isActive: row.is_active,
        source: { file: "db", row: 0 },
      });
    }

    const mockEntries: MockEntry[] = [];
    for (const row of (mockRows ?? []) as { mock_id: string; position: number; question_id: string }[]) {
      const level = parseLevel(row.mock_id.slice(0, 2));
      if (!level) continue;
      mockEntries.push({
        mockId: row.mock_id,
        level,
        position: row.position,
        questionId: row.question_id,
        source: { file: "db", row: 0 },
      });
    }

    return { questions, passages, mockEntries };
  }

  const rootSnapshot = await readWorkingSnapshot(process.cwd());
  if (rootSnapshot.size > 0) {
    return validateContent(rootSnapshot, null, null).content;
  }
  const sampleSnapshot = await readWorkingSnapshot(path.join(process.cwd(), "samples"));
  return validateContent(sampleSnapshot, null, null).content;
}

async function loadExcludedQuestionIds(service: ServiceClient): Promise<Set<string>> {
  const { data } = await service
    .from("scheduled_tasks")
    .select("question_id")
    .eq("kind", "daily_question")
    .in("status", ["approved", "published"])
    .not("question_id", "is", null);
  return new Set(
    ((data ?? []) as { question_id: string | null }[])
      .map((row) => row.question_id)
      .filter((id): id is string => typeof id === "string" && id !== ""),
  );
}

async function createDraftRow(
  service: ServiceClient,
  taskDefault: ScheduleDefault,
  dateYmd: string,
  options?: { excludeQuestionIds?: ReadonlySet<string>; level?: Level },
): Promise<ScheduledTask> {
  const scheduledAt = jstDateAndTimeToUtcIso(dateYmd, taskDefault.defaultTimeJst);
  let draft;
  if (taskDefault.kind === "daily_question") {
    const content = await loadContentFromService(service);
    const exclude = options?.excludeQuestionIds ?? (await loadExcludedQuestionIds(service));
    draft = buildDailyQuestionDraft(content, dateYmd, { excludeQuestionIds: exclude, level: options?.level });
  } else if (taskDefault.kind === "ai_mention_check") {
    draft = buildAiMentionDraft(dateYmd);
  } else {
    draft = buildSeoIndexDraft(dateYmd);
  }

  const { data, error } = await service
    .from("scheduled_tasks")
    .upsert(
      {
        kind: taskDefault.kind,
        scheduled_date: dateYmd,
        scheduled_at: scheduledAt,
        status: "pending_review",
        title: draft.title,
        platforms: taskDefault.defaultPlatforms,
        question_id: draft.questionId,
        payload: draft.payload,
      },
      { onConflict: "kind,scheduled_date" },
    )
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toTask(data as TaskRow);
}

export async function generateDraftForKind(
  kind: TaskKind,
  dateYmd: string = todayInTokyo(),
  options?: { overwrite?: boolean; level?: Level },
): Promise<{ task: ScheduledTask; created: boolean } | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { data: defRow, error: defErr } = await service.from("schedule_defaults").select("*").eq("kind", kind).single();
  if (defErr) throw new Error(defErr.message);
  const taskDefault = toDefault(defRow as DefaultRow);

  if (!options?.overwrite) {
    const { data: existing } = await service
      .from("scheduled_tasks")
      .select("*")
      .eq("kind", kind)
      .eq("scheduled_date", dateYmd)
      .maybeSingle();
    if (existing) {
      return { task: toTask(existing as TaskRow), created: false };
    }
  }

  const task = await createDraftRow(service, taskDefault, dateYmd, { level: options?.level });
  return { task, created: true };
}

export async function swapDailyQuestion(taskId: string, level?: Level): Promise<ScheduledTask | null> {
  const service = createServiceClient();
  if (!service) return null;

  const existing = await loadScheduledTaskById(taskId);
  if (!existing || existing.kind !== "daily_question") return null;

  const excluded = await loadExcludedQuestionIds(service);
  if (existing.questionId) excluded.add(existing.questionId);

  const content = await loadContentFromService(service);
  const draft = buildDailyQuestionDraft(content, existing.scheduledDate, {
    excludeQuestionIds: excluded,
    level,
  });

  const { data, error } = await service
    .from("scheduled_tasks")
    .update({
      title: draft.title,
      question_id: draft.questionId,
      payload: draft.payload,
    })
    .eq("id", taskId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toTask(data as TaskRow);
}

export async function updateScheduledTask(input: {
  id: string;
  title: string;
  platforms: string[];
  scheduledDate: string;
  scheduledAt: string;
  payload: TaskPayload;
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
      payload: input.payload,
      notes: input.notes,
      published_urls: input.publishedUrls,
    })
    .eq("id", input.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toTask(data as TaskRow);
}

export async function transitionScheduledTaskStatus(
  id: string,
  action: "approve" | "mark_published" | "skip" | "reopen",
  now: Date = new Date(),
): Promise<ScheduledTask | null> {
  const service = createServiceClient();
  if (!service) return null;

  const nowIso = now.toISOString();
  const patch: Record<string, unknown> =
    action === "approve"
      ? { status: "approved", approved_at: nowIso }
      : action === "mark_published"
        ? { status: "published", published_at: nowIso }
        : action === "skip"
          ? { status: "skipped" }
          : { status: "pending_review", approved_at: null };

  const { data, error } = await service.from("scheduled_tasks").update(patch).eq("id", id).select("*").single();
  if (error) throw new Error(error.message);
  return toTask(data as TaskRow);
}

export async function markTaskNotified(id: string, now: Date = new Date()): Promise<void> {
  const service = createServiceClient();
  if (!service) return;
  const { error } = await service.from("scheduled_tasks").update({ notified_at: now.toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function runScheduleTick(now: Date = new Date()): Promise<TickSummary> {
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };

  const defaults = await loadScheduleDefaults();
  if (!defaults) return { ok: false, reason: "unavailable" };

  const defaultsByKind = new Map<TaskKind, ScheduleDefault>(defaults.map((item) => [item.kind, item]));
  const todayJst = todayInTokyo(now);
  const weekdayJst = jstWeekday(todayJst);

  let created = 0;
  let notified = 0;
  let reminded = 0;
  let published = 0;

  for (const def of defaults) {
    if (!def.enabled) continue;
    if (def.weekday !== null && def.weekday !== weekdayJst) continue;

    const { data: existing } = await service
      .from("scheduled_tasks")
      .select("id")
      .eq("kind", def.kind)
      .eq("scheduled_date", todayJst)
      .maybeSingle();

    if (!existing) {
      await createDraftRow(service, def, todayJst);
      created += 1;
    }
  }

  const { data: pendingRows } = await service
    .from("scheduled_tasks")
    .select("*")
    .eq("status", "pending_review")
    .is("notified_at", null);

  for (const row of (pendingRows ?? []) as TaskRow[]) {
    const task = toTask(row);
    const def = defaultsByKind.get(task.kind) ?? null;
    const leadMs = (def?.notifyBeforeMinutes ?? 120) * 60 * 1000;
    const notifyAtMs = Date.parse(task.scheduledAt) - leadMs;
    if (Number.isNaN(notifyAtMs) || now.getTime() < notifyAtMs) continue;

    const result = await sendScheduleNotification(task, def, "review_reminder");
    if (result.sent) {
      await markTaskNotified(task.id, now);
      notified += 1;
    }
  }

  const { data: approvedRows } = await service
    .from("scheduled_tasks")
    .select("*")
    .eq("status", "approved")
    .lte("scheduled_at", now.toISOString());

  for (const row of (approvedRows ?? []) as TaskRow[]) {
    const task = toTask(row);
    const def = defaultsByKind.get(task.kind) ?? null;
    const results = await publishTaskToPlatforms(task);
    const entries = Object.entries(results);
    const allAutoPublished = entries.length > 0 && entries.every(([, outcome]) => outcome.ok);

    if (allAutoPublished) {
      const mergedUrls: Record<string, string> = { ...task.publishedUrls };
      for (const [platform, outcome] of entries) {
        if (outcome.ok && outcome.publishedUrl) mergedUrls[platform] = outcome.publishedUrl;
      }
      await service
        .from("scheduled_tasks")
        .update({
          status: "published",
          published_at: now.toISOString(),
          published_urls: mergedUrls,
        })
        .eq("id", task.id);
      published += 1;
      continue;
    }

    const scheduledMs = Date.parse(task.scheduledAt);
    const notifiedMs = task.notifiedAt ? Date.parse(task.notifiedAt) : Number.NaN;
    const alreadyRemindedAtDue = !Number.isNaN(notifiedMs) && notifiedMs >= scheduledMs;
    if (!alreadyRemindedAtDue) {
      const result = await sendScheduleNotification(task, def, "publish_due");
      if (result.sent) {
        await markTaskNotified(task.id, now);
        reminded += 1;
      }
    }
  }

  return { ok: true, created, notified, reminded, published };
}
