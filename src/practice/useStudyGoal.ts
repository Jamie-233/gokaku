"use client";

import { useSyncExternalStore } from "react";
import type { ExamId } from "@/domain/exams";
import { goalKey, parseGoal } from "./studyGoal";

const EVENT = "gokaku:goal-change";

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

export function storeGoal(exam: ExamId, userId: string | null, value: string): boolean {
  try {
    localStorage.setItem(goalKey(exam, userId), value);
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

function savedGoal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readGoal(exam: ExamId, userId: string | null) {
  return parseGoal(exam, savedGoal(goalKey(exam, userId)));
}

export function useStudyGoal(exam: ExamId, userId: string | null) {
  const key = goalKey(exam, userId);
  return parseGoal(exam, useSyncExternalStore(subscribe, () => savedGoal(key), () => null));
}
