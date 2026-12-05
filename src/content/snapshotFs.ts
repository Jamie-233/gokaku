import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ContentSnapshot } from "./model.ts";

export async function readWorkingSnapshot(root: string): Promise<ContentSnapshot> {
  const contentDir = path.join(root, "content");
  const entries = await readdir(contentDir, { recursive: true, withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const snapshot = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".")) continue;
    const absolute = path.join(entry.parentPath, entry.name);
    const relative = path.relative(root, absolute).split(path.sep).join("/");
    if (relative.includes("/study/")) continue;
    snapshot.set(relative, await readFile(absolute, "utf8"));
  }
  return snapshot;
}

export function readGitSnapshot(ref: string, root: string): ContentSnapshot {
  const git = (args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const files = git(["ls-tree", "-r", "--name-only", ref, "--", "content"])
    .split("\n")
    .filter((file) => file !== "" && !file.includes("/study/") && !path.posix.basename(file).startsWith("."));
  return new Map(files.map((file) => [file, git(["show", `${ref}:${file}`])]));
}
