import type { Level } from "./jlpt.ts";

export type Stage = "beginner" | "intermediate" | "advanced";

export const LEVEL_STAGE: Record<Level, Stage> = {
  n5: "beginner",
  n4: "beginner",
  n3: "intermediate",
  n2: "advanced",
  n1: "advanced",
};

export const LEVEL_COLORS: Record<Level, { fill: string; tile: string }> = {
  n5: { fill: "#2a9d8f", tile: "bg-pop-teal text-white" },
  n4: { fill: "#ffb703", tile: "bg-pop-yellow text-ink-900" },
  n3: { fill: "#457b9d", tile: "bg-pop-blue text-white" },
  n2: { fill: "#e63946", tile: "bg-brand-500 text-white" },
  n1: { fill: "#1d3557", tile: "bg-ink-900 text-white" },
};
