import { SECTIONS, type Level, type Section } from "@/domain/jlpt";

export const DIAGNOSTIC_PER_SECTION = 3;
export const DIAGNOSTIC_STANDARD_MIN_SAMPLES = 5;
export const DIAGNOSTIC_VERSION_N2 = "n2_v1";
export const DIAGNOSTIC_VERSION_STANDARD = "std_v2";

export const N2_DIAGNOSTIC_COUNTS: Readonly<Record<Section, number>> = {
  VOC: 6,
  GRA: 6,
  REA: 2,
  LIS: 4,
};

const N2_PREFERRED_TYPES: Partial<Record<Section, readonly string[]>> = {
  GRA: ["grammar_form", "sentence_composition"],
  REA: ["short_passage"],
  LIS: ["quick_response"],
};

export type SectionRating = "strong" | "borderline" | "weak";
export type SampleConfidence = "standard" | "preliminary";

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
  sampleConfidence: SampleConfidence;
};

export type DiagnosticMissedType = {
  section: Section;
  questionType: string;
  missed: number;
  total: number;
};

export type DiagnosticResult = {
  version: string;
  level: Level;
  completedAt: number;
  elapsedSeconds: number;
  correct: number;
  total: number;
  accuracy: number;
  sections: DiagnosticSectionSummary[];
  weakestSection: Section | null;
  weakestSections: Section[];
  missedTypes: DiagnosticMissedType[];
};

export type DiagnosticSelectOptions = {
  level?: Level;
  perSection?: number;
  seed?: number;
  excludeIds?: readonly string[];
};

export type DiagnosticDraft = {
  version: string;
  level: Level;
  questionIds: string[];
  index: number;
  outcomes: Record<string, boolean>;
  startedAt: number;
  elapsedSeconds: number;
};

export type DiagnosticExperience = "first" | "retake" | "review";

export type DiagnosticPretest = {
  experience: DiagnosticExperience | null;
};

const DIAGNOSTIC_EXPERIENCES: readonly DiagnosticExperience[] = ["first", "retake", "review"];

export function diagnosticVersion(level: Level): string {
  return level === "n2" ? DIAGNOSTIC_VERSION_N2 : DIAGNOSTIC_VERSION_STANDARD;
}

export function isPublicDiagnosticPage(level: Level, locale: string): boolean {
  return level === "n2" && (locale === "zh" || locale === "vi");
}

function sectionQuota(section: Section, options: DiagnosticSelectOptions): number {
  if (typeof options.perSection === "number") return options.perSection;
  if (options.level === "n2") return N2_DIAGNOSTIC_COUNTS[section];
  return DIAGNOSTIC_PER_SECTION;
}

function hashId(id: string, seed: number): number {
  let hash = (seed ^ 2166136261) >>> 0;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

function questionWeight(question: DiagnosticQuestion): number {
  const passageLen = question.passage?.length ?? 0;
  return passageLen + question.stem.length;
}

function pickDiverse(pool: readonly DiagnosticQuestion[], count: number): DiagnosticQuestion[] {
  const chosen: DiagnosticQuestion[] = [];
  const chosenIds = new Set<string>();
  const byType = new Map<string, DiagnosticQuestion[]>();
  for (const item of pool) {
    const list = byType.get(item.questionType);
    if (list) list.push(item);
    else byType.set(item.questionType, [item]);
  }
  const queues = [...byType.values()];
  let madeProgress = true;
  while (chosen.length < count && madeProgress) {
    madeProgress = false;
    for (const queue of queues) {
      if (chosen.length >= count) break;
      const next = queue.shift();
      if (!next || chosenIds.has(next.id)) continue;
      chosenIds.add(next.id);
      chosen.push(next);
      madeProgress = true;
    }
  }
  return chosen;
}

function pickFromTiers(
  items: readonly DiagnosticQuestion[],
  section: Section,
  level: Level | undefined,
  seed: number | undefined,
  excluded: ReadonlySet<string>,
  quota: number,
): DiagnosticQuestion[] {
  const preferred = level === "n2" ? N2_PREFERRED_TYPES[section] : undefined;
  const sortTier = (tier: readonly DiagnosticQuestion[]) =>
    [...tier].sort((a, b) => {
      if (typeof seed === "number") {
        const hashDiff = hashId(a.id, seed) - hashId(b.id, seed);
        if (hashDiff !== 0) return hashDiff;
      } else {
        const weightDiff = questionWeight(a) - questionWeight(b);
        if (weightDiff !== 0) return weightDiff;
      }
      return a.id.localeCompare(b.id);
    });

  const tiers: DiagnosticQuestion[][] = preferred
    ? [
        items.filter((q) => !excluded.has(q.id) && preferred.includes(q.questionType)),
        items.filter((q) => !excluded.has(q.id) && !preferred.includes(q.questionType)),
        items.filter((q) => excluded.has(q.id) && preferred.includes(q.questionType)),
        items.filter((q) => excluded.has(q.id) && !preferred.includes(q.questionType)),
      ]
    : [
        items.filter((q) => !excluded.has(q.id)),
        items.filter((q) => excluded.has(q.id)),
      ];

  const chosen: DiagnosticQuestion[] = [];
  const chosenIds = new Set<string>();
  for (const tier of tiers) {
    if (chosen.length >= quota) break;
    if (tier.length === 0) continue;
    const picked = pickDiverse(sortTier(tier), quota - chosen.length);
    for (const item of picked) {
      if (chosenIds.has(item.id)) continue;
      chosenIds.add(item.id);
      chosen.push(item);
      if (chosen.length >= quota) break;
    }
  }
  return chosen;
}

export function selectDiagnosticQuestions(
  bySection: Partial<Record<Section, readonly DiagnosticQuestion[]>>,
  optionsOrPerSection: number | DiagnosticSelectOptions = DIAGNOSTIC_PER_SECTION,
): DiagnosticQuestion[] {
  const options: DiagnosticSelectOptions =
    typeof optionsOrPerSection === "number" ? { perSection: optionsOrPerSection } : optionsOrPerSection;
  const excluded = new Set(options.excludeIds ?? []);
  const selected: DiagnosticQuestion[] = [];

  for (const section of SECTIONS) {
    const raw = bySection[section] ?? [];
    if (raw.length === 0) continue;
    const quota = sectionQuota(section, options);
    selected.push(...pickFromTiers(raw, section, options.level, options.seed, excluded, quota));
  }

  return selected;
}

export function selectDiagnosticPool(
  bySection: Partial<Record<Section, readonly DiagnosticQuestion[]>>,
  level: Level,
  rotations = 3,
): Partial<Record<Section, DiagnosticQuestion[]>> {
  const pool: Partial<Record<Section, DiagnosticQuestion[]>> = {};
  for (const section of SECTIONS) {
    const raw = bySection[section] ?? [];
    if (raw.length === 0) continue;
    const quota = sectionQuota(section, { level }) * rotations;
    pool[section] = pickFromTiers(raw, section, level, 1, new Set(), quota);
  }
  return pool;
}

export function sectionRating(accuracy: number): SectionRating {
  if (accuracy >= 80) return "strong";
  if (accuracy >= 50) return "borderline";
  return "weak";
}

export function sampleConfidenceOf(total: number): SampleConfidence {
  return total >= DIAGNOSTIC_STANDARD_MIN_SAMPLES ? "standard" : "preliminary";
}

function weakestOf(sections: readonly DiagnosticSectionSummary[]): Section[] {
  const imperfect = sections.filter((summary) => summary.accuracy < 100);
  const standard = imperfect.filter((summary) => summary.sampleConfidence === "standard");
  const ranked = standard.length > 0 ? standard : imperfect;
  const minAccuracy = Math.min(...ranked.map((summary) => summary.accuracy));
  return ranked.filter((summary) => summary.accuracy === minAccuracy).map((summary) => summary.section);
}

export function evaluateDiagnostic(
  level: Level,
  questions: readonly (Pick<DiagnosticQuestion, "id" | "section"> & { questionType?: string })[],
  outcomes: Record<string, boolean>,
  elapsedSeconds: number,
  completedAt: number,
): DiagnosticResult {
  const grouped = new Map<Section, { correct: number; total: number }>();
  const byType = new Map<string, { section: Section; questionType: string; missed: number; total: number }>();

  for (const question of questions) {
    const bucket = grouped.get(question.section) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    const isCorrect = outcomes[question.id] === true;
    if (isCorrect) bucket.correct += 1;
    grouped.set(question.section, bucket);

    if (question.questionType) {
      const key = `${question.section}:${question.questionType}`;
      const typeBucket = byType.get(key) ?? {
        section: question.section,
        questionType: question.questionType,
        missed: 0,
        total: 0,
      };
      typeBucket.total += 1;
      if (!isCorrect) typeBucket.missed += 1;
      byType.set(key, typeBucket);
    }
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
      sampleConfidence: sampleConfidenceOf(bucket.total),
    });
  }

  const total = questions.length;
  const correct = questions.filter((q) => outcomes[q.id] === true).length;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

  const weakestSections = weakestOf(sections);

  const missedTypes = [...byType.values()]
    .filter((entry) => entry.missed > 0)
    .sort((a, b) => b.missed - a.missed || b.missed / b.total - a.missed / a.total || a.section.localeCompare(b.section));

  return {
    version: diagnosticVersion(level),
    level,
    completedAt,
    elapsedSeconds: Math.max(1, Math.round(elapsedSeconds)),
    correct,
    total,
    accuracy,
    sections,
    weakestSection: weakestSections[0] ?? null,
    weakestSections,
    missedTypes,
  };
}

export function normalizeDiagnosticResult(raw: unknown): DiagnosticResult | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Partial<DiagnosticResult>;
  if (!candidate.level || !Array.isArray(candidate.sections)) return null;
  const sections: DiagnosticSectionSummary[] = candidate.sections
    .filter((item): item is DiagnosticSectionSummary => typeof item === "object" && item !== null && typeof item.section === "string")
    .map((item) => ({
      section: item.section,
      correct: typeof item.correct === "number" ? item.correct : 0,
      total: typeof item.total === "number" ? item.total : 0,
      accuracy: typeof item.accuracy === "number" ? item.accuracy : 0,
      rating: item.rating ?? sectionRating(typeof item.accuracy === "number" ? item.accuracy : 0),
      sampleConfidence: item.sampleConfidence ?? sampleConfidenceOf(typeof item.total === "number" ? item.total : 0),
    }));

  const weakestSections = weakestOf(sections);

  return {
    version: typeof candidate.version === "string" ? candidate.version : diagnosticVersion(candidate.level),
    level: candidate.level,
    completedAt: typeof candidate.completedAt === "number" ? candidate.completedAt : Date.now(),
    elapsedSeconds: typeof candidate.elapsedSeconds === "number" ? candidate.elapsedSeconds : 1,
    correct: typeof candidate.correct === "number" ? candidate.correct : 0,
    total: typeof candidate.total === "number" ? candidate.total : 0,
    accuracy: typeof candidate.accuracy === "number" ? candidate.accuracy : 0,
    sections,
    weakestSection: weakestSections[0] ?? null,
    weakestSections,
    missedTypes: Array.isArray(candidate.missedTypes) ? candidate.missedTypes : [],
  };
}

export function normalizeDiagnosticPretest(raw: unknown): DiagnosticPretest {
  const saved = typeof raw === "object" && raw !== null ? (raw as { experience?: unknown }).experience : null;
  return { experience: DIAGNOSTIC_EXPERIENCES.find((item) => item === saved) ?? null };
}
