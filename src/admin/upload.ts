import { EXAMS, type ExamLevel } from "../domain/exams.ts";
import type { ContentSnapshot } from "../content/model.ts";

export function uploadFileNames(exam: ExamLevel["exam"]): string[] {
  return [...EXAMS[exam].sections.map((section) => `${section.toLowerCase()}.csv`), "passages.csv", "mocks.csv"];
}

export type UploadedFile = { name: string; text: string };

export type UploadError = "noFiles" | "unknownFile" | "duplicateFile";

export type UploadSnapshotResult =
  | { ok: true; snapshot: ContentSnapshot }
  | { ok: false; error: "noFiles" }
  | { ok: false; error: "unknownFile" | "duplicateFile"; file: string };

export function uploadSnapshot({ exam, level }: ExamLevel, files: UploadedFile[]): UploadSnapshotResult {
  if (files.length === 0) return { ok: false, error: "noFiles" };
  const allowed = uploadFileNames(exam);
  const snapshot = new Map<string, string>();
  for (const file of files) {
    const name = file.name.toLowerCase();
    if (!allowed.includes(name)) return { ok: false, error: "unknownFile", file: file.name };
    const key = `content/${exam}/${level}/${name}`;
    if (snapshot.has(key)) return { ok: false, error: "duplicateFile", file: file.name };
    snapshot.set(key, file.text);
  }
  return { ok: true, snapshot };
}
