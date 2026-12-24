import type { ExamId } from "../domain/exams.ts";

const CHANGE_EVENT = "gokaku:mastered-change";

export function masteredKey(exam: ExamId, userId: string | null): string {
  return `gokaku:mastered:v1:${userId === null ? "guest" : "user:" + userId}:${exam}`;
}

export function parseMastered(raw: string | null): string[] {
  try {
    const value: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.length < 40))] : [];
  } catch {
    return [];
  }
}

export function readMastered(exam: ExamId, userId: string | null): string {
  try {
    return window.localStorage.getItem(masteredKey(exam, userId)) ?? "[]";
  } catch {
    return "[]";
  }
}

export function writeMastered(exam: ExamId, userId: string | null, ids: readonly string[]): boolean {
  try {
    window.localStorage.setItem(masteredKey(exam, userId), JSON.stringify([...new Set(ids)]));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function mergeGuestMastered(exam: ExamId, userId: string): string[] {
  const guestIds = parseMastered(readMastered(exam, null));
  const userIds = parseMastered(readMastered(exam, userId));
  if (guestIds.length === 0) return userIds;
  const merged = [...new Set([...userIds, ...guestIds])];
  if (merged.length === userIds.length || writeMastered(exam, userId, merged)) {
    writeMastered(exam, null, []);
  }
  return merged;
}

export function subscribeMastered(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("gokaku:mastered:")) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function withoutMastered<T extends { id: string }>(questions: readonly T[], mastered: readonly string[]): T[] {
  if (mastered.length === 0) return [...questions];
  const skip = new Set(mastered);
  return questions.filter((question) => !skip.has(question.id));
}

export type Highlight = { text: string; evidence: boolean };

export function highlightEvidence(text: string, quotes: readonly string[]): Highlight[] {
  const ranges: [number, number][] = [];
  for (const quote of quotes) {
    let from = text.indexOf(quote);
    while (from !== -1 && quote !== "") {
      ranges.push([from, from + quote.length]);
      from = text.indexOf(quote, from + quote.length);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  const parts: Highlight[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) parts.push({ text: text.slice(cursor, start), evidence: false });
    parts.push({ text: text.slice(start, end), evidence: true });
    cursor = end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), evidence: false });
  return parts.length > 0 ? parts : [{ text, evidence: false }];
}
