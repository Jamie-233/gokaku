import type { Level, Section } from "./jlpt.ts";

export type ExamPartKey = "languageReading" | "vocabulary" | "grammarReading" | "listening";

export type ExamPart = {
  key: ExamPartKey;
  officialName: string;
  sections: readonly Section[];
  minutes: number;
};

export const EXAM_STRUCTURE_SOURCE = {
  title: "2026年第2回 日本語能力試験 実施案内",
  url: "https://info.jees-jlpt.jp/info/2026-2jisshiannnai.html",
} as const;

const listening = (minutes: number): ExamPart => ({ key: "listening", officialName: "聴解", sections: ["LIS"], minutes });

export const EXAM_STRUCTURE: Record<Level, readonly ExamPart[]> = {
  n1: [
    { key: "languageReading", officialName: "言語知識（文字・語彙・文法）・読解", sections: ["VOC", "GRA", "REA"], minutes: 110 },
    listening(55),
  ],
  n2: [
    { key: "languageReading", officialName: "言語知識（文字・語彙・文法）・読解", sections: ["VOC", "GRA", "REA"], minutes: 105 },
    listening(50),
  ],
  n3: [
    { key: "vocabulary", officialName: "言語知識（文字・語彙）", sections: ["VOC"], minutes: 30 },
    { key: "grammarReading", officialName: "言語知識（文法）・読解", sections: ["GRA", "REA"], minutes: 70 },
    listening(40),
  ],
  n4: [
    { key: "vocabulary", officialName: "言語知識（文字・語彙）", sections: ["VOC"], minutes: 25 },
    { key: "grammarReading", officialName: "言語知識（文法）・読解", sections: ["GRA", "REA"], minutes: 55 },
    listening(35),
  ],
  n5: [
    { key: "vocabulary", officialName: "言語知識（文字・語彙）", sections: ["VOC"], minutes: 20 },
    { key: "grammarReading", officialName: "言語知識（文法）・読解", sections: ["GRA", "REA"], minutes: 40 },
    listening(30),
  ],
};

export function totalMinutes(level: Level): number {
  return EXAM_STRUCTURE[level].reduce((sum, part) => sum + part.minutes, 0);
}
