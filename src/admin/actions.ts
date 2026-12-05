"use server";

import { revalidatePath } from "next/cache";
import { parseScope } from "@/domain/access";
import { parseExamId } from "@/domain/exams";
import { parseLevel } from "@/domain/jlpt";
import { planImport, runImport, type ImportStep } from "@/content/importPlan";
import { formatError, validateContent } from "@/content/validate";
import { parseXlsx } from "@/content/xlsx";
import { createServiceClient, isAdmin } from "@/server/admin";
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
  | { ok: true; imported: boolean; counts: ImportCounts; preview: ImportPreviewRow[] }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" | "unsupportedExam" | "invalidWorkbook" }
  | { ok: false; reason: Exclude<UploadError, "noFiles">; file: string }
  | { ok: false; reason: "noFiles" | "invalidLevel" }
  | { ok: false; reason: "invalid"; total: number; errors: string[] };

function countRows(steps: ImportStep[]): ImportCounts {
  const rows = (table: ImportStep["table"]) => steps.find((step) => step.table === table)?.rows.length ?? 0;
  return { questions: rows("questions"), passages: rows("passages"), mockEntries: rows("mock_questions") };
}

export async function importContent(formData: FormData): Promise<ImportReport> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };

  const rawExam = formData.get("exam");
  const exam = rawExam ? parseExamId(String(rawExam)) : "jlpt";
  if (exam !== "jlpt") return { ok: false, reason: "unsupportedExam" };

  const rawFiles = formData
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (rawFiles.length === 0) return { ok: false, reason: "noFiles" };

  const level = parseLevel(String(formData.get("level") ?? ""));
  const xlsxFile = rawFiles.find((file) => file.name.toLowerCase().endsWith(".xlsx"));

  let snapshot: ReadonlyMap<string, string>;
  if (xlsxFile) {
    try {
      const sheets = parseXlsx(await xlsxFile.arrayBuffer());
      const converted = convertWorkbookToSnapshot(sheets, level);
      if (!converted.ok) {
        return { ok: false, reason: "invalid", total: 1, errors: [converted.error] };
      }
      snapshot = converted.snapshot;
    } catch {
      return { ok: false, reason: "invalidWorkbook" };
    }
  } else {
    if (!level) return { ok: false, reason: "invalidLevel" };
    const files = await Promise.all(rawFiles.map(async (file) => ({ name: file.name, text: await file.text() })));
    const upload = uploadSnapshot(level, files);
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

  if (formData.get("mode") !== "import") return { ok: true, imported: false, counts, preview };

  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };
  try {
    await runImport(steps, {
      async upsert({ table, onConflict, rows }) {
        const { error } = await service.from(table).upsert(rows, { onConflict });
        if (error) throw new Error(`upsert into ${table} failed: ${error.message}`);
      },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "import failed");
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/questions");
  return { ok: true, imported: true, counts, preview };
}

export async function toggleQuestionFlag(
  questionId: unknown,
  field: unknown,
  value: unknown,
): Promise<{ ok: boolean }> {
  if (!(await isAdmin())) return { ok: false };
  if (typeof questionId !== "string" || !/^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/.test(questionId)) return { ok: false };
  if (field !== "is_free" && field !== "is_active") return { ok: false };
  if (typeof value !== "boolean") return { ok: false };
  const service = createServiceClient();
  if (!service) return { ok: false };
  const { error } = await service.from("questions").update({ [field]: value }).eq("id", questionId);
  if (error) return { ok: false };
  revalidatePath("/admin");
  revalidatePath("/admin/questions");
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
