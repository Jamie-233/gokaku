import { parseExamId, type ExamId } from "../domain/exams.ts";

export const EXAM_MEMORY_KEY = "gokaku:exam:v1";
const CHANGE_EVENT = "gokaku:exam-change";

export function examFromPathname(pathname: string): ExamId | null {
  const segment = pathname.split("/").find((part) => part.length > 0);
  return segment ? parseExamId(segment) : null;
}

export function subscribeExamMemory(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === EXAM_MEMORY_KEY) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function readRememberedExam(): ExamId | null {
  try {
    return parseExamId(window.localStorage.getItem(EXAM_MEMORY_KEY) ?? "");
  } catch {
    return null;
  }
}

export function rememberExam(exam: ExamId): void {
  try {
    if (window.localStorage.getItem(EXAM_MEMORY_KEY) === exam) return;
    window.localStorage.setItem(EXAM_MEMORY_KEY, exam);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    return;
  }
}
