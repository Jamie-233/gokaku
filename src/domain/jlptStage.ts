import type { Level } from "./jlpt.ts";

export type Stage = "beginner" | "intermediate" | "advanced";

export const LEVEL_STAGE: Record<Level, Stage> = {
  n5: "beginner",
  n4: "beginner",
  n3: "intermediate",
  n2: "advanced",
  n1: "advanced",
};

export const LEVEL_GRADIENTS: Record<Level, string> = {
  n5: "from-emerald-400 to-teal-500",
  n4: "from-sky-400 to-cyan-500",
  n3: "from-indigo-400 to-violet-500",
  n2: "from-fuchsia-400 to-pink-500",
  n1: "from-stamp-400 to-orange-500",
};
