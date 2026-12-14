import { describe, expect, it } from "vitest";
import type { Section } from "@/domain/jlpt";
import {
  evaluateDiagnostic,
  sectionRating,
  selectDiagnosticQuestions,
  type DiagnosticQuestion,
} from "./diagnostic";

function makeQ(id: string, section: Section, questionType: string, stemLen = 10): DiagnosticQuestion {
  return {
    id,
    level: "n5",
    section,
    questionType,
    stem: "あ".repeat(stemLen),
    choices: ["1", "2", "3", "4"],
    passage: null,
    readingAudioId: null,
    audioId: section === "LIS" ? id : null,
  };
}

describe("3-minute diagnostic engine", () => {
  it("selects up to 3 diverse, shorter questions per section in canonical section order", () => {
    const selected = selectDiagnosticQuestions({
      VOC: [
        makeQ("N5-VOC-0001", "VOC", "kanji_reading", 30),
        makeQ("N5-VOC-0002", "VOC", "kanji_reading", 10),
        makeQ("N5-VOC-0003", "VOC", "context", 12),
        makeQ("N5-VOC-0004", "VOC", "synonym", 14),
      ],
      GRA: [
        makeQ("N5-GRA-0001", "GRA", "sentence_grammar", 15),
        makeQ("N5-GRA-0002", "GRA", "star_order", 16),
      ],
      REA: [makeQ("N5-REA-0001", "REA", "short_passage", 20)],
      LIS: [makeQ("N5-LIS-0001", "LIS", "task_based", 10)],
    });

    expect(selected.map((q) => q.id)).toEqual([
      "N5-VOC-0002",
      "N5-VOC-0003",
      "N5-VOC-0004",
      "N5-GRA-0001",
      "N5-GRA-0002",
      "N5-REA-0001",
      "N5-LIS-0001",
    ]);
  });

  it("evaluates per-section ratings and identifies the weakest section", () => {
    const questions = [
      { id: "v1", section: "VOC" as const },
      { id: "v2", section: "VOC" as const },
      { id: "v3", section: "VOC" as const },
      { id: "g1", section: "GRA" as const },
      { id: "g2", section: "GRA" as const },
      { id: "g3", section: "GRA" as const },
      { id: "r1", section: "REA" as const },
      { id: "r2", section: "REA" as const },
      { id: "l1", section: "LIS" as const },
      { id: "l2", section: "LIS" as const },
    ];
    const outcomes = {
      v1: true,
      v2: true,
      v3: true,
      g1: true,
      g2: false,
      g3: false,
      r1: true,
      r2: false,
      l1: true,
      l2: true,
    };

    const result = evaluateDiagnostic("n5", questions, outcomes, 142, 1700000000000);
    expect(result.correct).toBe(7);
    expect(result.total).toBe(10);
    expect(result.accuracy).toBe(70);
    expect(result.weakestSection).toBe("GRA");
    expect(result.sections.find((s) => s.section === "VOC")?.rating).toBe("strong");
    expect(result.sections.find((s) => s.section === "REA")?.rating).toBe("borderline");
    expect(result.sections.find((s) => s.section === "GRA")?.rating).toBe("weak");
    expect(sectionRating(80)).toBe("strong");
    expect(sectionRating(50)).toBe("borderline");
    expect(sectionRating(49)).toBe("weak");
  });
});
