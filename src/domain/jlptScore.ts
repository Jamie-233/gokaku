import type { Level, Section } from "./jlpt.ts";

export type ScoringCategoryKey = "language" | "reading" | "languageReading" | "listening";

export type ScoringCategorySpec = {
  key: ScoringCategoryKey;
  officialName: string;
  sections: readonly Section[];
  maxScore: number;
  passMark: number;
};

export type ScoringRule = {
  level: Level;
  totalMax: number;
  totalPassMark: number;
  categories: readonly ScoringCategorySpec[];
};

export const SCORING_SOURCE = {
  title: "JLPT Scoring Sections, Pass Marks and Sectional Pass Marks",
  url: "https://www.jlpt.jp/guideline/results.html",
} as const;

const THREE_SECTION_CATEGORIES: readonly ScoringCategorySpec[] = [
  { key: "language", officialName: "言語知識（文字・語彙・文法）", sections: ["VOC", "GRA"], maxScore: 60, passMark: 19 },
  { key: "reading", officialName: "読解", sections: ["REA"], maxScore: 60, passMark: 19 },
  { key: "listening", officialName: "聴解", sections: ["LIS"], maxScore: 60, passMark: 19 },
];

const TWO_SECTION_CATEGORIES: readonly ScoringCategorySpec[] = [
  { key: "languageReading", officialName: "言語知識（文字・語彙・文法）・読解", sections: ["VOC", "GRA", "REA"], maxScore: 120, passMark: 38 },
  { key: "listening", officialName: "聴解", sections: ["LIS"], maxScore: 60, passMark: 19 },
];

export const SCORING_RULES: Record<Level, ScoringRule> = {
  n1: { level: "n1", totalMax: 180, totalPassMark: 100, categories: THREE_SECTION_CATEGORIES },
  n2: { level: "n2", totalMax: 180, totalPassMark: 90, categories: THREE_SECTION_CATEGORIES },
  n3: { level: "n3", totalMax: 180, totalPassMark: 95, categories: THREE_SECTION_CATEGORIES },
  n4: { level: "n4", totalMax: 180, totalPassMark: 90, categories: TWO_SECTION_CATEGORIES },
  n5: { level: "n5", totalMax: 180, totalPassMark: 80, categories: TWO_SECTION_CATEGORIES },
};

export type GradedMockItem = {
  section: Section;
  correct: boolean;
};

export type CategoryScore = {
  key: ScoringCategoryKey;
  officialName: string;
  score: number;
  maxScore: number;
  passMark: number;
  correctCount: number;
  questionCount: number;
  assessed: boolean;
  passed: boolean;
};

export type MockScoreResult = {
  level: Level;
  totalScore: number;
  totalMax: number;
  officialTotalMax: number;
  passMark: number;
  officialPassMark: number;
  passed: boolean;
  partial: boolean;
  estimated: true;
  categories: CategoryScore[];
};

export function scoreMockExam(level: Level, items: readonly GradedMockItem[]): MockScoreResult {
  const rule = SCORING_RULES[level];
  const categories: CategoryScore[] = rule.categories.map((spec) => {
    const matching = items.filter((item) => spec.sections.includes(item.section));
    const questionCount = matching.length;
    const correctCount = matching.filter((item) => item.correct).length;
    const assessed = questionCount > 0;
    const score = assessed ? Math.round((correctCount / questionCount) * spec.maxScore) : 0;
    const passed = assessed ? score >= spec.passMark : true;
    return {
      key: spec.key,
      officialName: spec.officialName,
      score,
      maxScore: spec.maxScore,
      passMark: spec.passMark,
      correctCount,
      questionCount,
      assessed,
      passed,
    };
  });

  const assessed = categories.filter((category) => category.assessed);
  const assessedMax = assessed.reduce((sum, category) => sum + category.maxScore, 0);
  const totalScore = assessed.reduce((sum, category) => sum + category.score, 0);
  const partial = assessedMax < rule.totalMax;
  const effectivePassMark =
    assessedMax === rule.totalMax
      ? rule.totalPassMark
      : assessedMax === 0
        ? rule.totalPassMark
        : Math.round((rule.totalPassMark * assessedMax) / rule.totalMax);
  const passed =
    assessed.length > 0 &&
    totalScore >= effectivePassMark &&
    categories.every((category) => category.passed);

  return {
    level,
    totalScore,
    totalMax: assessedMax,
    officialTotalMax: rule.totalMax,
    passMark: effectivePassMark,
    officialPassMark: rule.totalPassMark,
    passed,
    partial,
    estimated: true,
    categories,
  };
}

type RankedCategory = Pick<CategoryScore, "key" | "score" | "maxScore" | "assessed" | "passed">;

export function recommendedPracticeSections(score: {
  level: Level;
  categories: readonly RankedCategory[];
}): Section[] {
  const assessed = score.categories.filter((category) => category.assessed);
  if (assessed.length === 0) return [];
  const failed = assessed.filter((category) => !category.passed);
  let selected: RankedCategory[];
  if (failed.length > 0) {
    selected = [...failed].sort((a, b) => a.score / a.maxScore - b.score / b.maxScore);
  } else {
    const imperfect = assessed.filter((category) => category.score < category.maxScore);
    if (imperfect.length === 0) return [];
    selected = [[...imperfect].sort((a, b) => a.score / a.maxScore - b.score / b.maxScore)[0]];
  }
  const specByKey = new Map(SCORING_RULES[score.level].categories.map((spec) => [spec.key, spec]));
  const sections: Section[] = [];
  const seen = new Set<Section>();
  for (const category of selected) {
    const spec = specByKey.get(category.key);
    if (!spec) continue;
    for (const section of spec.sections) {
      if (seen.has(section)) continue;
      seen.add(section);
      sections.push(section);
    }
  }
  return sections;
}
