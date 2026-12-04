"use server";

import { parseLevel } from "@/domain/jlpt";
import { planImport, runImport, type ImportStep } from "@/content/importPlan";
import { formatError, validateContent } from "@/content/validate";
import { createServiceClient, isAdmin } from "@/server/admin";
import { uploadSnapshot, type UploadError } from "./upload";

const MAX_LISTED_ERRORS = 200;

export type ImportCounts = { questions: number; passages: number; mockEntries: number };

export type ImportReport =
  | { ok: true; imported: boolean; counts: ImportCounts }
  | { ok: false; reason: "forbidden" | "unavailable" | "failed" }
  | { ok: false; reason: Exclude<UploadError, "noFiles">; file: string }
  | { ok: false; reason: "noFiles" | "invalidLevel" }
  | { ok: false; reason: "invalid"; total: number; errors: string[] };

function countRows(steps: ImportStep[]): ImportCounts {
  const rows = (table: ImportStep["table"]) => steps.find((step) => step.table === table)?.rows.length ?? 0;
  return { questions: rows("questions"), passages: rows("passages"), mockEntries: rows("mock_questions") };
}

export async function importContent(formData: FormData): Promise<ImportReport> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const level = parseLevel(String(formData.get("level")));
  if (!level) return { ok: false, reason: "invalidLevel" };
  const files = await Promise.all(
    formData
      .getAll("files")
      .filter((value): value is File => value instanceof File && value.size > 0)
      .map(async (file) => ({ name: file.name, text: await file.text() })),
  );
  const upload = uploadSnapshot(level, files);
  if (!upload.ok) return upload.error === "noFiles" ? { ok: false, reason: "noFiles" } : { ok: false, reason: upload.error, file: upload.file };

  const { content, errors } = validateContent(upload.snapshot);
  if (errors.length > 0) {
    return { ok: false, reason: "invalid", total: errors.length, errors: errors.slice(0, MAX_LISTED_ERRORS).map(formatError) };
  }
  const steps = planImport(content);
  const counts = countRows(steps);
  if (formData.get("mode") !== "import") return { ok: true, imported: false, counts };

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
  return { ok: true, imported: true, counts };
}
