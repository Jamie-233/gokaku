import type { Level } from "../domain/jlpt.ts";
import type { ContentSnapshot } from "../content/model.ts";

export const UPLOAD_FILE_NAMES = ["voc.csv", "gra.csv", "rea.csv", "lis.csv", "passages.csv", "mocks.csv"] as const;

export type UploadedFile = { name: string; text: string };

export type UploadError = "noFiles" | "unknownFile" | "duplicateFile";

export type UploadSnapshotResult =
  | { ok: true; snapshot: ContentSnapshot }
  | { ok: false; error: "noFiles" }
  | { ok: false; error: "unknownFile" | "duplicateFile"; file: string };

export function uploadSnapshot(level: Level, files: UploadedFile[]): UploadSnapshotResult {
  if (files.length === 0) return { ok: false, error: "noFiles" };
  const snapshot = new Map<string, string>();
  for (const file of files) {
    const name = file.name.toLowerCase();
    if (!(UPLOAD_FILE_NAMES as readonly string[]).includes(name)) return { ok: false, error: "unknownFile", file: file.name };
    const key = `content/jlpt/${level}/${name}`;
    if (snapshot.has(key)) return { ok: false, error: "duplicateFile", file: file.name };
    snapshot.set(key, file.text);
  }
  return { ok: true, snapshot };
}
