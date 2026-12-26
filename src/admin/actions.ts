"use server";

import { revalidatePath } from "next/cache";
import { audioObjectKey, parseAudioId } from "@/audio/keys";
import { MANUAL_AUDIO_METADATA } from "@/audio/targets";
import { parseScope } from "@/domain/access";
import { EXAMS, isExamLevel, parseContentId, parseExamId } from "@/domain/exams";
import { parseLevel } from "@/domain/jlpt";
import { normalizePracticeMixConfig, type PracticeMixConfig } from "@/practice/mixMode";
import { planImport, runImport, supabaseImportWriter, type ImportStep, type ImportTable } from "@/content/importPlan";
import { formatError, validateContent } from "@/content/validate";
import { parseXlsx } from "@/content/xlsx";
import { createServiceClient, isAdmin } from "@/server/admin";
import { savePracticeMixConfig } from "@/server/practiceSettings";
import { uploadR2Object } from "@/server/r2Sign";
import { planStudyImport, validateStudyCsvFiles, validateStudySheets } from "@/study/validate";
import { contentAudioSources, dispatchAudioGeneration, readAudioStatus, studyAudioSources, type AudioDispatchResult, type AudioStatus } from "./audio";
import { uploadSnapshot, type UploadError } from "./upload";
import { convertWorkbookToSnapshot } from "./workbook";

const MAX_LISTED_ERRORS = 200;
const MAX_PREVIEW_ROWS = 8;

export type ImportCounts = { questions: number; passages: number; mockEntries: number };

export type ImportPreviewRow = {
  id: string;
  level: string;
  section: string;
  questionType: string;
  stem: string;
  answer: number;
  isFree: boolean;
};

export type ImportReport =
  | { ok: true; imported: boolean; counts: ImportCounts; preview: ImportPreviewRow[]; audio: AudioStatus | null }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" | "unsupportedExam" | "invalidWorkbook" }
  | { ok: false; reason: Exclude<UploadError, "noFiles">; file: string }
  | { ok: false; reason: "noFiles" | "invalidLevel" }
  | { ok: false; reason: "invalid"; total: number; errors: string[] };

function countRows(steps: ImportStep[]): ImportCounts {
  const rows = (table: ImportTable) =>
    steps.reduce((sum, step) => sum + (step.kind === "upsert" && step.table === table ? step.rows.length : 0), 0);
  const mockEntries = steps.reduce((sum, step) => sum + (step.kind === "replaceMock" ? step.questionIds.length : 0), 0);
  return { questions: rows("questions"), passages: rows("passages"), mockEntries };
}

async function readAudioStatusSafely(sources: Parameters<typeof readAudioStatus>[0]): Promise<AudioStatus | null> {
  try {
    return await readAudioStatus(sources);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "audio status failed");
    return null;
  }
}

export async function generateAudio(audioIds: unknown): Promise<AudioDispatchResult | { ok: false; reason: "forbidden" }> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!Array.isArray(audioIds) || !audioIds.every((id): id is string => typeof id === "string")) return { ok: false, reason: "invalid" };
  return dispatchAudioGeneration(audioIds);
}

export async function importContent(formData: FormData): Promise<ImportReport> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };

  const rawExam = formData.get("exam");
  const exam = rawExam ? parseExamId(String(rawExam)) : "jlpt";
  if (!exam) return { ok: false, reason: "unsupportedExam" };

  const rawFiles = formData
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (rawFiles.length === 0) return { ok: false, reason: "noFiles" };

  const rawLevel = String(formData.get("level") ?? "");
  const xlsxFile = rawFiles.find((file) => file.name.toLowerCase().endsWith(".xlsx"));
  if (xlsxFile && exam !== "jlpt") return { ok: false, reason: "unsupportedExam" };

  let snapshot: ReadonlyMap<string, string>;
  if (xlsxFile) {
    try {
      const sheets = parseXlsx(await xlsxFile.arrayBuffer());
      const converted = convertWorkbookToSnapshot(sheets, parseLevel(rawLevel));
      if (!converted.ok) {
        return { ok: false, reason: "invalid", total: 1, errors: [converted.error] };
      }
      snapshot = converted.snapshot;
    } catch {
      return { ok: false, reason: "invalidWorkbook" };
    }
  } else {
    if (!isExamLevel(exam, rawLevel)) return { ok: false, reason: "invalidLevel" };
    const files = await Promise.all(rawFiles.map(async (file) => ({ name: file.name, text: await file.text() })));
    const upload = uploadSnapshot({ exam, level: rawLevel }, files);
    if (!upload.ok) {
      return upload.error === "noFiles"
        ? { ok: false, reason: "noFiles" }
        : { ok: false, reason: upload.error, file: upload.file };
    }
    snapshot = upload.snapshot;
  }

  const { content, errors } = validateContent(snapshot);
  if (errors.length > 0) {
    return {
      ok: false,
      reason: "invalid",
      total: errors.length,
      errors: errors.slice(0, MAX_LISTED_ERRORS).map(formatError),
    };
  }
  const steps = planImport(content);
  const counts = countRows(steps);
  const preview: ImportPreviewRow[] = content.questions.slice(0, MAX_PREVIEW_ROWS).map((q) => ({
    id: q.id,
    level: q.level.toUpperCase(),
    section: q.section,
    questionType: q.questionType,
    stem: q.stem,
    answer: q.answer,
    isFree: q.isFree,
  }));

  if (formData.get("mode") !== "import") return { ok: true, imported: false, counts, preview, audio: null };

  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };
  try {
    await runImport(steps, supabaseImportWriter(service));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "import failed");
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/questions");
  revalidatePath("/[locale]", "page");
  return { ok: true, imported: true, counts, preview, audio: await readAudioStatusSafely(contentAudioSources(content)) };
}

export async function toggleQuestionFlag(
  questionId: unknown,
  field: unknown,
  value: unknown,
): Promise<{ ok: boolean }> {
  if (!(await isAdmin())) return { ok: false };
  if (typeof questionId !== "string" || parseContentId(questionId)?.kind !== "question") return { ok: false };
  if (field !== "is_free" && field !== "is_active") return { ok: false };
  if (typeof value !== "boolean") return { ok: false };
  const service = createServiceClient();
  if (!service) return { ok: false };
  const { error } = await service.from("questions").update({ [field]: value }).eq("id", questionId);
  if (error) return { ok: false };
  revalidatePath("/admin");
  revalidatePath("/admin/questions");
  revalidatePath("/[locale]", "page");
  return { ok: true };
}

export async function toggleStudyFlag(
  kind: unknown,
  itemId: unknown,
  field: unknown,
  value: unknown,
): Promise<{ ok: boolean }> {
  if (!(await isAdmin())) return { ok: false };
  if (kind !== "vocab" && kind !== "grammar") return { ok: false };
  const pattern = kind === "vocab" ? /^N[1-5]-WORD-[0-9]{4}$/ : /^N[1-5]-GRAM-[0-9]{4}$/;
  if (typeof itemId !== "string" || !pattern.test(itemId)) return { ok: false };
  if (field !== "is_free" && field !== "is_active") return { ok: false };
  if (typeof value !== "boolean") return { ok: false };
  const service = createServiceClient();
  if (!service) return { ok: false };
  const table = kind === "vocab" ? "vocab_entries" : "grammar_entries";
  const { error } = await service.from(table).update({ [field]: value }).eq("id", itemId);
  if (error) return { ok: false };
  revalidatePath("/admin");
  revalidatePath("/admin/study");
  return { ok: true };
}

export async function grantManualEntitlement(
  userId: unknown,
  rawScope: unknown,
  rawDays: unknown,
): Promise<{ ok: boolean }> {
  if (!(await isAdmin())) return { ok: false };
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false };
  const scope = typeof rawScope === "string" ? parseScope(rawScope) : null;
  if (!scope) return { ok: false };
  let expiresAt: string | null = null;
  if (rawDays !== null && rawDays !== "" && rawDays !== "lifetime") {
    const days = Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) return { ok: false };
    expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  }
  const service = createServiceClient();
  if (!service) return { ok: false };
  const { error } = await service.from("entitlements").insert({
    user_id: userId,
    scope,
    expires_at: expiresAt,
  });
  if (error) return { ok: false };
  revalidatePath("/admin");
  revalidatePath("/admin/users");
  return { ok: true };
}

export type StudyImportReport =
  | {
      ok: true;
      imported: boolean;
      counts: { textbooks: number; vocab: number; grammar: number };
      preview: { id: string; kind: string; title: string; tier: string }[];
      audio: AudioStatus | null;
    }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" | "noFiles" | "invalidWorkbook" }
  | { ok: false; reason: "invalid"; total: number; errors: string[] };

export async function importStudyMaterials(formData: FormData): Promise<StudyImportReport> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };

  const rawFiles = formData
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (rawFiles.length === 0) return { ok: false, reason: "noFiles" };

  const level = parseLevel(String(formData.get("level") ?? ""));
  const xlsxFile = rawFiles.find((file) => file.name.toLowerCase().endsWith(".xlsx"));

  let validated;
  if (xlsxFile) {
    try {
      const sheets = parseXlsx(await xlsxFile.arrayBuffer());
      validated = validateStudySheets(sheets, level);
    } catch {
      return { ok: false, reason: "invalidWorkbook" };
    }
  } else {
    const csvFiles = await Promise.all(
      rawFiles
        .filter((file) => file.name.toLowerCase().endsWith(".csv"))
        .map(async (file) => ({ name: file.name, text: await file.text() })),
    );
    if (csvFiles.length === 0) return { ok: false, reason: "invalidWorkbook" };
    validated = validateStudyCsvFiles(csvFiles, level);
  }

  if (validated.errors.length > 0) {
    return {
      ok: false,
      reason: "invalid",
      total: validated.errors.length,
      errors: validated.errors.slice(0, MAX_LISTED_ERRORS),
    };
  }

  const counts = {
    textbooks: validated.bundle.textbooks.length,
    vocab: validated.bundle.vocab.length,
    grammar: validated.bundle.grammar.length,
  };
  const preview = [
    ...validated.bundle.textbooks.slice(0, 3).map((item) => ({
      id: item.slug,
      kind: "教材",
      title: item.title.zh ?? item.title.en ?? item.slug,
      tier: item.levelRange,
    })),
    ...validated.bundle.vocab.slice(0, 5).map((item) => ({
      id: item.id,
      kind: "词汇",
      title: `${item.word} (${item.reading || "-"})`,
      tier: item.frequencyTier,
    })),
    ...validated.bundle.grammar.slice(0, 5).map((item) => ({
      id: item.id,
      kind: "语法",
      title: item.pattern,
      tier: item.frequencyTier,
    })),
  ].slice(0, MAX_PREVIEW_ROWS);

  if (formData.get("mode") !== "import") {
    return { ok: true, imported: false, counts, preview, audio: null };
  }

  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };

  try {
    for (const step of planStudyImport(validated.bundle)) {
      const { error } = await service.from(step.table).upsert(step.rows, { onConflict: step.onConflict });
      if (error) throw new Error(`upsert into ${step.table} failed: ${error.message}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "study import failed");
    return { ok: false, reason: "failed" };
  }

  revalidatePath("/admin");
  return { ok: true, imported: true, counts, preview, audio: await readAudioStatusSafely(studyAudioSources(validated.bundle)) };
}

const MAX_MP3_BYTES = 15 * 1024 * 1024;

export type AudioUploadReport =
  | { ok: true; uploaded: string[] }
  | { ok: false; reason: "forbidden" | "unconfigured" | "noFiles" | "failed" }
  | { ok: false; reason: "invalid"; errors: string[] };

export async function uploadAudioFiles(formData: FormData): Promise<AudioUploadReport> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };

  const files = formData
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length === 0) return { ok: false, reason: "noFiles" };

  const named = files.map((file) => ({
    file,
    ref: /\.mp3$/i.test(file.name) ? parseAudioId(file.name.replace(/\.mp3$/i, "").toUpperCase()) : null,
  }));
  const errors: string[] = [];
  for (const { file, ref } of named) {
    if (!ref) {
      errors.push(`文件名「${file.name}」不符合规范（需如 N4-WORD-0001.mp3 或 N3-LIS-0001.mp3）`);
    } else if (file.size > MAX_MP3_BYTES) {
      errors.push(`文件「${file.name}」超过 15 MB 大小限制`);
    }
  }
  if (errors.length > 0) return { ok: false, reason: "invalid", errors };

  const uploaded: string[] = [];
  for (const { file, ref } of named) {
    if (!ref) continue;
    const normalizedKey = audioObjectKey(ref);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const res = await uploadR2Object(normalizedKey, bytes, "audio/mpeg", MANUAL_AUDIO_METADATA);
    if (!res.ok) {
      return { ok: false, reason: res.reason === "unconfigured" ? "unconfigured" : "failed" };
    }
    uploaded.push(normalizedKey);
  }
  return { ok: true, uploaded };
}

export type PracticeMixActionResult =
  | { ok: true; config: PracticeMixConfig }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" };

export async function updatePracticeMix(raw: PracticeMixConfig): Promise<PracticeMixActionResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const normalized = normalizePracticeMixConfig(raw);
  const saved = await savePracticeMixConfig(normalized);
  if (!saved.ok) return saved;
  revalidatePath("/admin");
  revalidatePath("/[locale]/jlpt/[level]/practice/[section]", "page");
  return saved;
}

export type BulkQuestionAction = "setFree" | "setPaid" | "keepFirstFree" | "setActive" | "setInactive";

export type BulkActionResult =
  | { ok: true; updated: number }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" | "invalid" };

export async function bulkUpdateQuestions(input: {
  exam: string;
  level: string | null;
  section: string | null;
  action: BulkQuestionAction;
  freeCount?: number;
}): Promise<BulkActionResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };

  const exam = parseExamId(input.exam);
  if (!exam) return { ok: false, reason: "invalid" };
  const level = input.level;
  const section = input.section;
  if (level !== null && !isExamLevel(exam, level)) return { ok: false, reason: "invalid" };
  if (section !== null && !EXAMS[exam].sections.includes(section)) return { ok: false, reason: "invalid" };

  let selectQuery = service.from("questions").select("id, level, section, is_active").eq("exam", exam).order("id", { ascending: true });
  if (level) selectQuery = selectQuery.eq("level", level);
  if (section) selectQuery = selectQuery.eq("section", section);
  const { data: rows, error: loadError } = await selectQuery;
  if (loadError || !rows) return { ok: false, reason: "failed" };
  if (rows.length === 0) return { ok: true, updated: 0 };

  const typedRows = rows as { id: string; level: string; section: string; is_active: boolean }[];

  if (input.action === "keepFirstFree") {
    const keepCount = Math.max(0, Math.min(200, Math.round(Number(input.freeCount ?? 5))));
    const grouped = new Map<string, string[]>();
    for (const row of typedRows) {
      if (!row.is_active) continue;
      const key = `${row.level}:${row.section}`;
      const list = grouped.get(key) ?? [];
      list.push(row.id);
      grouped.set(key, list);
    }
    const freeIds: string[] = [];
    const paidIds: string[] = [];
    for (const ids of grouped.values()) {
      freeIds.push(...ids.slice(0, keepCount));
      paidIds.push(...ids.slice(keepCount));
    }
    for (let i = 0; i < freeIds.length; i += 200) {
      const { error } = await service.from("questions").update({ is_free: true }).in("id", freeIds.slice(i, i + 200));
      if (error) return { ok: false, reason: "failed" };
    }
    for (let i = 0; i < paidIds.length; i += 200) {
      const { error } = await service.from("questions").update({ is_free: false }).in("id", paidIds.slice(i, i + 200));
      if (error) return { ok: false, reason: "failed" };
    }
    revalidatePath("/admin");
    revalidatePath("/admin/questions");
    revalidatePath("/[locale]/jlpt/[level]", "page");
    revalidatePath("/[locale]/jlpt/[level]/practice/[section]", "page");
    return { ok: true, updated: freeIds.length + paidIds.length };
  }

  const patch =
    input.action === "setFree"
      ? { is_free: true }
      : input.action === "setPaid"
        ? { is_free: false }
        : input.action === "setActive"
          ? { is_active: true }
          : { is_active: false };

  const allIds = typedRows.map((row) => row.id);
  for (let i = 0; i < allIds.length; i += 200) {
    const { error } = await service.from("questions").update(patch).in("id", allIds.slice(i, i + 200));
    if (error) return { ok: false, reason: "failed" };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/questions");
  revalidatePath("/[locale]/jlpt/[level]", "page");
  revalidatePath("/[locale]/jlpt/[level]/practice/[section]", "page");
  return { ok: true, updated: allIds.length };
}

export async function bulkUpdateStudy(input: {
  table: "vocab_entries" | "grammar_entries";
  level: string | null;
  action: "setFree" | "setPaid" | "setActive" | "setInactive";
}): Promise<BulkActionResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };

  const level = input.level ? parseLevel(input.level) : null;
  if (input.level && !level) return { ok: false, reason: "invalid" };

  let selectQuery = service.from(input.table).select("id").eq("exam", "jlpt");
  if (level) selectQuery = selectQuery.eq("level", level);
  const { data: rows, error: loadError } = await selectQuery;
  if (loadError || !rows) return { ok: false, reason: "failed" };
  if (rows.length === 0) return { ok: true, updated: 0 };

  const patch =
    input.action === "setFree"
      ? { is_free: true }
      : input.action === "setPaid"
        ? { is_free: false }
        : input.action === "setActive"
          ? { is_active: true }
          : { is_active: false };

  const ids = (rows as { id: string }[]).map((row) => row.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await service.from(input.table).update(patch).in("id", ids.slice(i, i + 200));
    if (error) return { ok: false, reason: "failed" };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/study");
  revalidatePath("/[locale]/jlpt/[level]/vocab", "page");
  revalidatePath("/[locale]/jlpt/[level]/grammar", "page");
  return { ok: true, updated: ids.length };
}
