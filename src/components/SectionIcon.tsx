import { BookText, Headphones, PenLine, Type, type LucideIcon } from "lucide-react";
import type { Section } from "@/domain/jlpt";

export const SECTION_ICONS: Record<Section, LucideIcon> = {
  VOC: Type,
  GRA: PenLine,
  REA: BookText,
  LIS: Headphones,
};

export const SECTION_TINTS: Record<Section, string> = {
  VOC: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  GRA: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  REA: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  LIS: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
};
