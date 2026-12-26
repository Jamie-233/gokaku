import type { MouseEvent } from "react";

export const EXAM_FILTER_ID = "exam-filter";

export function focusExamFilter(event: MouseEvent) {
  const field = document.getElementById(EXAM_FILTER_ID);
  if (!field) return;
  event.preventDefault();
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center" });
}
