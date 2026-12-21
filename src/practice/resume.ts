import { parseDailyLimit } from "./dailySet.ts";
import { jstDay } from "./progress.ts";
import { parseQuestionType, questionTypeBelongs } from "../content/questionTypes.ts";
import { parseContentId, type ExamId } from "../domain/exams.ts";
import { parseLevel, parseSection } from "../domain/jlpt.ts";
import { parseToeicPartSlug, TOEIC_PARTS, toeicPartOfQuestionType, toeicPartSlug } from "../domain/toeic.ts";

export type PracticeScope = { exam: ExamId; href: string; userId: string | null };
type Bookmark = { ids: string[]; index: number; activeType: string; shuffled: boolean; flags: string[] };
type ResumeLink = { href: string; index: number; total: number };

function sectionOf({ exam, href }: PracticeScope): string | null {
  if (exam === "jlpt") {
    const match = /^\/jlpt\/(n[1-5])\/practice\/([a-z]+)(?:\?daily=(\d+))?$/.exec(href);
    if (match?.[3] && !parseDailyLimit(match[3])) return null;
    return match && parseLevel(match[1]) ? parseSection(match[2].toUpperCase()) : null;
  }
  if (exam === "toeic") {
    const match = /^\/toeic\/practice\/(part-\d)$/.exec(href);
    const part = match && parseToeicPartSlug(match[1]);
    return part ? TOEIC_PARTS[part].section : null;
  }
  return null;
}

function latestKey({ exam, userId }: Pick<PracticeScope, "exam" | "userId">) {
  return `gokaku:practice-resume:v1:${userId === null ? "guest" : "user:" + userId}:${exam}`;
}

function positionKey(scope: PracticeScope) {
  return `${latestKey(scope)}:${scope.href}`;
}

function readBookmark(scope: PracticeScope): Bookmark | null {
  const section = sectionOf(scope);
  if (!section) return null;
  try {
    const raw = window.localStorage.getItem(positionKey(scope));
    if (!raw) return null;
    const { ids, index, activeType, shuffled, flags, day } = JSON.parse(raw);
    if (scope.href.includes("?daily=") && day !== jstDay(Date.now())) return null;
    if (!Array.isArray(ids) || !Array.isArray(flags) || typeof shuffled !== "boolean" || typeof activeType !== "string") return null;
    if (!Number.isInteger(index) || index < 0 || index >= ids.length || new Set(ids).size !== ids.length) return null;
    const type = parseQuestionType(activeType);
    if (activeType !== "all") {
      if (!type || !questionTypeBelongs(type, scope.exam, section)) return null;
      if (scope.exam === "toeic") {
        const part = toeicPartOfQuestionType(type);
        if (!part || scope.href !== `/toeic/practice/${toeicPartSlug(part)}`) return null;
      }
    }
    for (const id of [...ids, ...flags]) {
      const info = typeof id === "string" && parseContentId(id);
      if (!info || info.kind !== "question" || info.exam !== scope.exam || info.section !== section) return null;
    }
    return { ids, index, activeType, shuffled, flags };
  } catch {
    return null;
  }
}

export function readPracticeResume(exam: ExamId, userId: string | null = null): ResumeLink | null {
  try {
    const href = window.localStorage.getItem(latestKey({ exam, userId }));
    if (!href) return null;
    const saved = readBookmark({ exam, href, userId });
    return saved ? { href, index: saved.index, total: saved.ids.length } : null;
  } catch {
    return null;
  }
}

export function savePracticeResume(scope: PracticeScope, { ids, index, activeType, shuffled, flags }: Bookmark) {
  if (!sectionOf(scope)) return;
  try {
    const day = scope.href.includes("?daily=") ? jstDay(Date.now()) : undefined;
    window.localStorage.setItem(positionKey(scope), JSON.stringify({ ids, index, activeType, shuffled, flags, day }));
    window.localStorage.setItem(latestKey(scope), scope.href);
  } catch {
    return;
  }
}

export function clearPracticeResume(scope: PracticeScope) {
  try {
    window.localStorage.removeItem(positionKey(scope));
    const key = latestKey(scope);
    if (window.localStorage.getItem(key) === scope.href) window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

export function restorePractice<T extends { id: string; questionType?: string }>(scope: PracticeScope, available: T[]) {
  const saved = readBookmark(scope);
  if (!saved) return null;
  const { ids, activeType, index, shuffled, flags } = saved;
  const filtered = activeType === "all" ? available : available.filter((item) => item.questionType === activeType);
  if (filtered.length !== ids.length) return null;
  const byId = new Map(filtered.map((item) => [item.id, item]));
  const questions: T[] = [];
  for (const id of ids) {
    const question = byId.get(id);
    if (!question) return null;
    questions.push(question);
  }
  const marks = new Set(flags);
  const flagged: Record<string, true> = {};
  for (const item of available) {
    if (marks.has(item.id)) flagged[item.id] = true;
  }
  return { questions, activeType, index, shuffled, flagged };
}

export function practiceFilterAction(
  current: { activeType: string; shuffled: boolean; checking: boolean; hasProgress: boolean },
  nextType: string,
  nextShuffled: boolean,
): "keep" | "confirm" | "change" {
  if (current.checking || (current.activeType === nextType && current.shuffled === nextShuffled)) return "keep";
  return current.hasProgress ? "confirm" : "change";
}
