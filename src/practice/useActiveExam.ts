"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "@/i18n/navigation";
import { activeExamOf, readActiveExam, subscribeActiveExam } from "./examContext";

export function useActiveExam() {
  const pathname = usePathname();
  const remembered = useSyncExternalStore(subscribeActiveExam, readActiveExam, () => null);
  return activeExamOf(pathname, remembered);
}
