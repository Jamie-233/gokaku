import { EXAMS, parseExamId, type ExamId } from "../domain/exams.ts";

export const ACTIVE_EXAM_KEY = "gokaku:exam:v1";
export const TODAY_HREF = "/today";
export const EXAM_LIST_HREF = "/#exams";
const CHANGE_EVENT = "gokaku:active-exam-change";
const FOCUS_ROUTES = [/\/practice\//, /\/mock\//, /\/mistakes\/review$/];

export function isFocusRoute(pathname: string): boolean {
  return FOCUS_ROUTES.some((pattern) => pattern.test(pathname));
}

function liveExam(exam: ExamId | null): ExamId | null {
  return exam && EXAMS[exam].status === "live" ? exam : null;
}

function examOfPage(pathname: string): ExamId | null {
  return parseExamId(pathname.split("/").find((part) => part.length > 0) ?? "");
}

export function examFromPathname(pathname: string): ExamId | null {
  return liveExam(examOfPage(pathname));
}

export function activeExamOf(pathname: string, remembered: ExamId | null): ExamId | null {
  return examOfPage(pathname) ? examFromPathname(pathname) : remembered;
}

export function examHomeHref(exam: ExamId): string {
  return `/${exam}`;
}

export function examScoringHref(exam: ExamId): string {
  return `/${exam}/scoring`;
}

export function examScheduleHref(exam: ExamId): string {
  return `/${exam}/schedule`;
}

export function examMistakesHref(exam: ExamId): string {
  return `/${exam}/mistakes`;
}

export function examEntryHref(exam: ExamId | null): string {
  return exam ? examHomeHref(exam) : EXAM_LIST_HREF;
}

export function mistakesEntryHref(exam: ExamId | null): string {
  return exam ? examMistakesHref(exam) : "/mistakes";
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
    return liveExam(parseExamId(window.localStorage.getItem(ACTIVE_EXAM_KEY) ?? ""));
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
