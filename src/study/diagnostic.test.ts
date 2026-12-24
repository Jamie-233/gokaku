import { describe, expect, it } from "vitest";
import type { Level, Section } from "@/domain/jlpt";
import {
  DIAGNOSTIC_VERSION_N2,
  DIAGNOSTIC_VERSION_STANDARD,
  N2_DIAGNOSTIC_COUNTS,
  evaluateDiagnostic,
  isPublicDiagnosticPage,
  normalizeDiagnosticPretest,
  normalizeDiagnosticResult,
  sampleConfidenceOf,
  sectionRating,
  selectDiagnosticPool,
  selectDiagnosticQuestions,
  type DiagnosticQuestion,
} from "./diagnostic";

function makeQ(
  id: string,
  section: Section,
  questionType: string,
  stemLen = 10,
  level: Level = "n5",
): DiagnosticQuestion {
  return {
    id,
    level,
    section,
    questionType,
    stem: "あ".repeat(stemLen),
    choices: ["1", "2", "3", "4"],
    passage: section === "REA" ? "読".repeat(stemLen * 2) : null,
    readingAudioId: null,
    audioId: section === "LIS" ? id : null,
  };
}

describe("diagnostic engine", () => {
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

  it("selects 18 N2 questions following the 6/6/2/4 blueprint and rotates away from excludeIds", () => {
    const bySection: Partial<Record<Section, DiagnosticQuestion[]>> = {
      VOC: Array.from({ length: 18 }, (_, i) =>
        makeQ(`N2-VOC-${String(i + 1).padStart(4, "0")}`, "VOC", ["kanji_reading", "context", "usage"][i % 3], 10 + i, "n2"),
      ),
      GRA: Array.from({ length: 18 }, (_, i) =>
        makeQ(`N2-GRA-${String(i + 1).padStart(4, "0")}`, "GRA", i < 12 ? "grammar_form" : "sentence_composition", 10 + i, "n2"),
      ),
      REA: [
        ...Array.from({ length: 6 }, (_, i) =>
          makeQ(`N2-REA-S-${i + 1}`, "REA", "short_passage", 20 + i, "n2"),
        ),
        ...Array.from({ length: 4 }, (_, i) =>
          makeQ(`N2-REA-L-${i + 1}`, "REA", "long_passage", 80 + i, "n2"),
        ),
      ],
      LIS: [
        ...Array.from({ length: 10 }, (_, i) =>
          makeQ(`N2-LIS-Q-${i + 1}`, "LIS", "quick_response", 10 + i, "n2"),
        ),
        ...Array.from({ length: 4 }, (_, i) =>
          makeQ(`N2-LIS-T-${i + 1}`, "LIS", "task_based", 20 + i, "n2"),
        ),
      ],
    };

    const pool = selectDiagnosticPool(bySection, "n2");
    expect(pool.VOC?.length).toBe(N2_DIAGNOSTIC_COUNTS.VOC * 3);
    expect(pool.GRA?.length).toBe(N2_DIAGNOSTIC_COUNTS.GRA * 3);
    expect(pool.REA?.length).toBe(N2_DIAGNOSTIC_COUNTS.REA * 3);
    expect(pool.LIS?.length).toBe(N2_DIAGNOSTIC_COUNTS.LIS * 3);

    const first = selectDiagnosticQuestions(pool, { level: "n2", seed: 1 });
    expect(first).toHaveLength(18);
    expect(first.filter((q) => q.section === "VOC")).toHaveLength(6);
    expect(first.filter((q) => q.section === "GRA")).toHaveLength(6);
    expect(first.filter((q) => q.section === "REA")).toHaveLength(2);
    expect(first.filter((q) => q.section === "LIS")).toHaveLength(4);
    expect(first.filter((q) => q.section === "REA").every((q) => q.questionType === "short_passage")).toBe(true);
    expect(first.filter((q) => q.section === "LIS").every((q) => q.questionType === "quick_response")).toBe(true);

    const firstIds = first.map((q) => q.id);
    const second = selectDiagnosticQuestions(pool, { level: "n2", seed: 2, excludeIds: firstIds });
    expect(second).toHaveLength(18);
    const overlap = second.filter((q) => firstIds.includes(q.id));
    expect(overlap).toHaveLength(0);
  });

  it("evaluates per-section ratings, sample confidence, missedTypes, and identifies the weakest section", () => {
    const questions = [
      { id: "v1", section: "VOC" as const, questionType: "kanji_reading" },
      { id: "v2", section: "VOC" as const, questionType: "kanji_reading" },
      { id: "v3", section: "VOC" as const, questionType: "context" },
      { id: "v4", section: "VOC" as const, questionType: "context" },
      { id: "v5", section: "VOC" as const, questionType: "usage" },
      { id: "g1", section: "GRA" as const, questionType: "grammar_form" },
      { id: "g2", section: "GRA" as const, questionType: "grammar_form" },
      { id: "g3", section: "GRA" as const, questionType: "sentence_composition" },
      { id: "r1", section: "REA" as const, questionType: "short_passage" },
      { id: "r2", section: "REA" as const, questionType: "short_passage" },
      { id: "l1", section: "LIS" as const, questionType: "quick_response" },
      { id: "l2", section: "LIS" as const, questionType: "quick_response" },
    ];
    const outcomes = {
      v1: true,
      v2: true,
      v3: true,
      v4: true,
      v5: true,
      g1: true,
      g2: false,
      g3: false,
      r1: true,
      r2: false,
      l1: true,
      l2: true,
    };

    const result = evaluateDiagnostic("n2", questions, outcomes, 142, 1700000000000);
    expect(result.version).toBe(DIAGNOSTIC_VERSION_N2);
    expect(result.correct).toBe(9);
    expect(result.total).toBe(12);
    expect(result.accuracy).toBe(75);
    expect(result.weakestSection).toBe("GRA");
    expect(result.weakestSections).toEqual(["GRA"]);
    expect(result.sections.find((s) => s.section === "VOC")?.rating).toBe("strong");
    expect(result.sections.find((s) => s.section === "VOC")?.sampleConfidence).toBe("standard");
    expect(result.sections.find((s) => s.section === "REA")?.rating).toBe("borderline");
    expect(result.sections.find((s) => s.section === "REA")?.sampleConfidence).toBe("preliminary");
    expect(result.sections.find((s) => s.section === "GRA")?.rating).toBe("weak");
    expect(result.missedTypes).toEqual([
      { section: "GRA", questionType: "sentence_composition", missed: 1, total: 1 },
      { section: "GRA", questionType: "grammar_form", missed: 1, total: 2 },
      { section: "REA", questionType: "short_passage", missed: 1, total: 2 },
    ]);
    expect(sectionRating(80)).toBe("strong");
    expect(sectionRating(50)).toBe("borderline");
    expect(sectionRating(49)).toBe("weak");
    expect(sampleConfidenceOf(5)).toBe("standard");
    expect(sampleConfidenceOf(4)).toBe("preliminary");
  });

  it("returns no weakest section on a 100% score and preserves all tied weakest sections", () => {
    const perfectQuestions = [
      { id: "v1", section: "VOC" as const, questionType: "context" },
      { id: "g1", section: "GRA" as const, questionType: "grammar_form" },
    ];
    const perfect = evaluateDiagnostic("n5", perfectQuestions, { v1: true, g1: true }, 60, 1700000000000);
    expect(perfect.version).toBe(DIAGNOSTIC_VERSION_STANDARD);
    expect(perfect.accuracy).toBe(100);
    expect(perfect.weakestSection).toBeNull();
    expect(perfect.weakestSections).toEqual([]);
    expect(perfect.missedTypes).toEqual([]);

    const tiedQuestions = [
      { id: "v1", section: "VOC" as const },
      { id: "v2", section: "VOC" as const },
      { id: "g1", section: "GRA" as const },
      { id: "g2", section: "GRA" as const },
      { id: "l1", section: "LIS" as const },
    ];
    const tied = evaluateDiagnostic(
      "n2",
      tiedQuestions,
      { v1: true, v2: false, g1: true, g2: false, l1: true },
      90,
      1700000000000,
    );
    expect(tied.weakestSection).toBe("VOC");
    expect(tied.weakestSections).toEqual(["VOC", "GRA"]);
  });

  it("normalizes legacy stored diagnostic results without inventing a weakest section on 100%", () => {
    const legacyPerfect = normalizeDiagnosticResult({
      level: "n2",
      completedAt: 1700000000000,
      elapsedSeconds: 95,
      correct: 12,
      total: 12,
      accuracy: 100,
      sections: [
        { section: "VOC", correct: 3, total: 3, accuracy: 100, rating: "strong" },
        { section: "GRA", correct: 3, total: 3, accuracy: 100, rating: "strong" },
      ],
      weakestSection: "VOC",
    });
    expect(legacyPerfect?.weakestSection).toBeNull();
    expect(legacyPerfect?.weakestSections).toEqual([]);
    expect(legacyPerfect?.sections[0]?.sampleConfidence).toBe("preliminary");
    expect(legacyPerfect?.missedTypes).toEqual([]);
  });

  const scored = (section: Section, correct: number, total: number) =>
    Array.from({ length: total }, (_, i) => ({ id: `${section}-${i}`, section, passed: i < correct }));
  const evaluate = (...groups: ReturnType<typeof scored>[]) => {
    const questions = groups.flat();
    const outcomes = Object.fromEntries(questions.map((item) => [item.id, item.passed]));
    return evaluateDiagnostic("n2", questions, outcomes, 60, 1700000000000);
  };

  it("ranks sections with enough questions ahead of lower scores from two-question samples", () => {
    const result = evaluate(scored("VOC", 2, 6), scored("GRA", 2, 6), scored("REA", 0, 2), scored("LIS", 1, 4));
    expect(result.weakestSections).toEqual(["VOC", "GRA"]);
    expect(result.weakestSection).toBe("VOC");
  });

  it("falls back to small samples only when every well-sampled section is perfect", () => {
    const small = evaluate(scored("VOC", 6, 6), scored("GRA", 6, 6), scored("REA", 0, 2), scored("LIS", 3, 4));
    expect(small.weakestSections).toEqual(["REA"]);

    const oneMiss = evaluate(scored("VOC", 6, 6), scored("GRA", 5, 6), scored("REA", 0, 2), scored("LIS", 0, 4));
    expect(oneMiss.weakestSections).toEqual(["GRA"]);
  });

  it("re-ranks a stored result whose focus came from a two-question sample", () => {
    const fresh = evaluate(scored("VOC", 6, 6), scored("GRA", 2, 6), scored("REA", 0, 2), scored("LIS", 4, 4));
    const stored = normalizeDiagnosticResult({ ...fresh, weakestSection: "REA", weakestSections: ["REA"] });
    expect(stored?.weakestSection).toBe("GRA");
    expect(stored?.weakestSections).toEqual(["GRA"]);
  });

  it("loads pretest answers saved with a past score and drops the score", () => {
    expect(normalizeDiagnosticPretest({ experience: "retake", pastScoreNote: "86" })).toEqual({ experience: "retake" });
    expect(normalizeDiagnosticPretest({ experience: "unknown", pastScoreNote: 5 })).toEqual({ experience: null });
    expect(normalizeDiagnosticPretest(null)).toEqual({ experience: null });
  });

  it("exposes public SEO diagnostic only for zh and vi N2", () => {
    expect(isPublicDiagnosticPage("n2", "zh")).toBe(true);
    expect(isPublicDiagnosticPage("n2", "vi")).toBe(true);
    expect(isPublicDiagnosticPage("n2", "en")).toBe(false);
    expect(isPublicDiagnosticPage("n2", "ja")).toBe(false);
    expect(isPublicDiagnosticPage("n3", "zh")).toBe(false);
  });
});
