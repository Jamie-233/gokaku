import { EXAMS, parseExamId, type ExamId } from "../domain/exams.ts";

export const ACTIVE_EXAM_KEY = "gokaku:exam:v1";
const CHANGE_EVENT = "gokaku:active-exam-change";

function liveExam(value: string): ExamId | null {
  const exam = parseExamId(value);
  return exam && EXAMS[exam].status === "live" ? exam : null;
}

export function examFromPathname(pathname: string): ExamId | null {
  const segment = pathname.split("/").find((part) => part.length > 0);
  return segment ? liveExam(segment) : null;
}

export function examHomeHref(exam: ExamId): string {
  return `/${exam}`;
}

export function examMistakesHref(exam: ExamId): string {
  return `/${exam}/mistakes`;
}

export function examStatsHref(exam: ExamId): string {
  return `/${exam}/stats`;
}

export function examPricingHref(exam: ExamId | null): string | null {
  return exam && EXAMS[exam].status === "live" && EXAMS[exam].pricing === "paid" ? `/pricing?exam=${exam}` : null;
}

export function subscribeActiveExam(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === ACTIVE_EXAM_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function readActiveExam(): ExamId | null {
  try {
    return liveExam(window.localStorage.getItem(ACTIVE_EXAM_KEY) ?? "");
  } catch {
    return null;
  }
}

export function saveActiveExam(exam: ExamId): void {
  try {
    if (EXAMS[exam].status !== "live" || window.localStorage.getItem(ACTIVE_EXAM_KEY) === exam) return;
    window.localStorage.setItem(ACTIVE_EXAM_KEY, exam);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    return;
  }
}

export function clearActiveExam(): void {
  try {
    window.localStorage.removeItem(ACTIVE_EXAM_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    return;
  }
}
