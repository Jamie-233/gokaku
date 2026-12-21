"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "@/i18n/navigation";
import { examFromPathname, readActiveExam, subscribeActiveExam } from "./examContext";

export function useActiveExam() {
  const pathname = usePathname();
  const remembered = useSyncExternalStore(subscribeActiveExam, readActiveExam, () => null);
  return examFromPathname(pathname) ?? remembered;
}
