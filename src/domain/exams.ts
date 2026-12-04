export const EXAM_IDS = ["jlpt", "toeic", "itpassport", "eiken"] as const;

export type ExamId = (typeof EXAM_IDS)[number];

export type ExamDefinition = {
  id: ExamId;
  questionLanguage: "ja" | "en";
  status: "live" | "coming_soon";
  levels: readonly string[];
  sections: readonly string[];
};

export const EXAMS: Record<ExamId, ExamDefinition> = {
  jlpt: {
    id: "jlpt",
    questionLanguage: "ja",
    status: "live",
    levels: ["n5", "n4", "n3", "n2", "n1"],
    sections: ["VOC", "GRA", "REA", "LIS"],
  },
  toeic: {
    id: "toeic",
    questionLanguage: "en",
    status: "coming_soon",
    levels: ["all"],
    sections: ["LIS", "REA"],
  },
  itpassport: {
    id: "itpassport",
    questionLanguage: "ja",
    status: "coming_soon",
    levels: ["all"],
    sections: ["STR", "MGT", "TEC"],
  },
  eiken: {
    id: "eiken",
    questionLanguage: "en",
    status: "coming_soon",
    levels: ["3", "pre2", "2", "pre1", "1"],
    sections: ["REA", "LIS", "WRI"],
  },
};

export function parseExamId(value: string): ExamId | null {
  return (EXAM_IDS as readonly string[]).includes(value) ? (value as ExamId) : null;
}
