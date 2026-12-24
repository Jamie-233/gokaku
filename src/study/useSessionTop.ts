"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

export function useSessionTop(step: string, openedByLearner = false): RefObject<HTMLElement | null> {
  const topRef = useRef<HTMLElement>(null);
  const shownStep = useRef(openedByLearner ? null : step);

  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    topRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    topRef.current?.focus({ preventScroll: true });
  }, [step]);

  return topRef;
}
