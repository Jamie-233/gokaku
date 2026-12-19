import { parseLevel, type Level, type Section } from "./jlpt.ts";
import { SCORING_RULES, recommendedPracticeSections, type ScoringCategoryKey } from "./jlptScore.ts";

export type ScoreIssue = "missing" | "notInteger" | "outOfRange";

export type PassOutcome = "pass" | "sectionShort" | "totalShort" | "bothShort";

export type PassVerdict = {
  level: Level;
  outcome: PassOutcome;
  total: number;
  totalMax: number;
  totalPassMark: number;
  totalMargin: number;
  categories: {
    key: ScoringCategoryKey;
    score: number;
    maxScore: number;
    passMark: number;
    margin: number;
  }[];
  practice: Section[];
};

export type PassCheck =
  | { ok: true; verdict: PassVerdict }
  | { ok: false; issues: (ScoreIssue | null)[] };

export const SAME_TOTAL_EXAMPLES = [
  [40, 32, 18],
  [40, 31, 19],
] as const;

const ANCHOR_PREFIX = "check-";

export function checkerAnchor(level: Level): string {
  return `${ANCHOR_PREFIX}${level}`;
}

export function levelFromAnchor(hash: string): Level | null {
  const prefix = `#${ANCHOR_PREFIX}`;
  return hash.startsWith(prefix) ? parseLevel(hash.slice(prefix.length)) : null;
}

function normalizeScore(raw: string): string {
  return raw.normalize("NFKC").trim();
}

function findIssue(value: string, maxScore: number): ScoreIssue | null {
  if (value === "") return "missing";
  if (!/^-?\d+$/.test(value)) return "notInteger";
  const score = Number(value);
  return score < 0 || score > maxScore ? "outOfRange" : null;
}

function outcomeOf(totalMet: boolean, sectionsMet: boolean): PassOutcome {
  if (totalMet) return sectionsMet ? "pass" : "sectionShort";
  return sectionsMet ? "totalShort" : "bothShort";
}

export function judgeScaledScores(level: Level, scores: readonly number[]): PassVerdict {
  const rule = SCORING_RULES[level];
  const categories = rule.categories.map(({ key, maxScore, passMark }, index) => ({
    key,
    score: scores[index],
    maxScore,
    passMark,
    margin: scores[index] - passMark,
  }));
  const total = categories.reduce((sum, category) => sum + category.score, 0);
  const totalMargin = total - rule.totalPassMark;
  return {
    level,
    outcome: outcomeOf(totalMargin >= 0, categories.every((category) => category.margin >= 0)),
    total,
    totalMax: rule.totalMax,
    totalPassMark: rule.totalPassMark,
    totalMargin,
    categories,
    practice: recommendedPracticeSections({
      level,
      categories: categories.map((category) => ({ ...category, assessed: true, passed: category.margin >= 0 })),
    }),
  };
}

export function checkPass(level: Level, inputs: readonly string[]): PassCheck {
  const { categories } = SCORING_RULES[level];
  const values = categories.map((_, index) => normalizeScore(inputs[index] ?? ""));
  const issues = categories.map((category, index) => findIssue(values[index], category.maxScore));
  if (issues.some((issue) => issue !== null)) return { ok: false, issues };
  return { ok: true, verdict: judgeScaledScores(level, values.map(Number)) };
}
