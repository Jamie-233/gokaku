import { SECTIONS, type Level, type Section } from "@/domain/jlpt";

export const DIAGNOSTIC_PER_SECTION = 3;

export type SectionRating = "strong" | "borderline" | "weak";

export type DiagnosticQuestion = {
  id: string;
  level: Level;
  section: Section;
  questionType: string;
  stem: string;
  choices: string[];
  passage: string | null;
  readingAudioId: string | null;
  audioId: string | null;
};

export type DiagnosticSectionSummary = {
  section: Section;
  correct: number;
  total: number;
  accuracy: number;
  rating: SectionRating;
};

export type DiagnosticResult = {
  level: Level;
  completedAt: number;
  elapsedSeconds: number;
  correct: number;
  total: number;
  accuracy: number;
  sections: DiagnosticSectionSummary[];
  weakestSection: Section;
};

function questionWeight(question: DiagnosticQuestion): number {
  const passageLen = question.passage?.length ?? 0;
  return passageLen + question.stem.length;
}

export function selectDiagnosticQuestions(
  bySection: Partial<Record<Section, readonly DiagnosticQuestion[]>>,
  perSection = DIAGNOSTIC_PER_SECTION,
): DiagnosticQuestion[] {
  const selected: DiagnosticQuestion[] = [];

  for (const section of SECTIONS) {
    const pool = [...(bySection[section] ?? [])].sort((a, b) => {
      const diff = questionWeight(a) - questionWeight(b);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });
    if (pool.length === 0) continue;

    const chosen: DiagnosticQuestion[] = [];
    const seenTypes = new Set<string>();
    const chosenIds = new Set<string>();

    for (const item of pool) {
      if (chosen.length >= perSection) break;
      if (seenTypes.has(item.questionType)) continue;
      seenTypes.add(item.questionType);
      chosenIds.add(item.id);
      chosen.push(item);
    }

    for (const item of pool) {
      if (chosen.length >= perSection) break;
      if (chosenIds.has(item.id)) continue;
      chosenIds.add(item.id);
      chosen.push(item);
    }

    selected.push(...chosen);
  }

  return selected;
}

export function sectionRating(accuracy: number): SectionRating {
  if (accuracy >= 80) return "strong";
  if (accuracy >= 50) return "borderline";
  return "weak";
}

export function evaluateDiagnostic(
  level: Level,
  questions: readonly Pick<DiagnosticQuestion, "id" | "section">[],
  outcomes: Record<string, boolean>,
  elapsedSeconds: number,
  completedAt: number,
): DiagnosticResult {
  const grouped = new Map<Section, { correct: number; total: number }>();

  for (const question of questions) {
    const bucket = grouped.get(question.section) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (outcomes[question.id] === true) bucket.correct += 1;
    grouped.set(question.section, bucket);
  }

  const sections: DiagnosticSectionSummary[] = [];
  for (const section of SECTIONS) {
    const bucket = grouped.get(section);
    if (!bucket || bucket.total === 0) continue;
    const accuracy = Math.round((bucket.correct / bucket.total) * 100);
    sections.push({
      section,
      correct: bucket.correct,
      total: bucket.total,
      accuracy,
      rating: sectionRating(accuracy),
    });
  }

  const total = questions.length;
  const correct = questions.filter((q) => outcomes[q.id] === true).length;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

  let weakestSection: Section = sections[0]?.section ?? "VOC";
  let weakestScore = sections[0]?.accuracy ?? 100;
  for (const summary of sections) {
    if (summary.accuracy < weakestScore) {
      weakestScore = summary.accuracy;
      weakestSection = summary.section;
    }
  }

  return {
    level,
    completedAt,
    elapsedSeconds: Math.max(1, Math.round(elapsedSeconds)),
    correct,
    total,
    accuracy,
    sections,
    weakestSection,
  };
}
