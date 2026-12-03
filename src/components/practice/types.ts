import type { Level, Section } from "@/domain/jlpt";

export type SessionQuestion = {
  id: string;
  level: Level;
  section: Section;
  stem: string;
  choices: string[];
  passage: string | null;
  audioId: string | null;
  known: { answer: number; explanation: string } | null;
};
