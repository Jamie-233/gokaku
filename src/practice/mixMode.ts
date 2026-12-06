import { LEVELS, type Level } from "../domain/jlpt.ts";

export type PracticeMode = "normal" | "mixed";

export type PracticeMixConfig = {
  mode: PracticeMode;
  lowerPercent: number;
  upperPercent: number;
};

export const DEFAULT_PRACTICE_MIX_CONFIG: PracticeMixConfig = {
  mode: "normal",
  lowerPercent: 20,
  upperPercent: 0,
};

export const MAX_DIRECTION_PERCENT = 50;
export const MAX_COMBINED_PERCENT = 60;

function clampPercent(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(MAX_DIRECTION_PERCENT, Math.round(num)));
}

export function normalizePracticeMixConfig(raw: unknown): PracticeMixConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_PRACTICE_MIX_CONFIG;
  const candidate = raw as Record<string, unknown>;
  const mode: PracticeMode = candidate.mode === "mixed" ? "mixed" : "normal";
  const lowerPercent = clampPercent(candidate.lowerPercent, DEFAULT_PRACTICE_MIX_CONFIG.lowerPercent);
  let upperPercent = clampPercent(candidate.upperPercent, DEFAULT_PRACTICE_MIX_CONFIG.upperPercent);
  if (lowerPercent + upperPercent > MAX_COMBINED_PERCENT) {
    upperPercent = Math.max(0, MAX_COMBINED_PERCENT - lowerPercent);
  }
  return { mode, lowerPercent, upperPercent };
}

export function lowerAdjacentLevel(level: Level): Level | null {
  const index = LEVELS.indexOf(level);
  if (index <= 0) return null;
  return LEVELS[index - 1] ?? null;
}

export function upperAdjacentLevel(level: Level): Level | null {
  const index = LEVELS.indexOf(level);
  if (index < 0 || index >= LEVELS.length - 1) return null;
  return LEVELS[index + 1] ?? null;
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickDeterministic<T extends { id: string }>(pool: readonly T[], count: number, seed: string): T[] {
  if (count <= 0 || pool.length === 0) return [];
  const ranked = pool
    .map((item) => ({ item, score: hashSeed(`${seed}:${item.id}`) }))
    .sort((a, b) => a.score - b.score || a.item.id.localeCompare(b.item.id));
  return ranked.slice(0, Math.min(count, ranked.length)).map((entry) => entry.item);
}

function interleaveEvenly<T>(primary: readonly T[], extras: readonly T[]): T[] {
  if (extras.length === 0) return [...primary];
  if (primary.length === 0) return [...extras];
  const result: T[] = [];
  const total = primary.length + extras.length;
  let primaryIndex = 0;
  let extraIndex = 0;
  for (let slot = 0; slot < total; slot += 1) {
    const expectedExtras = Math.floor(((slot + 1) * extras.length) / total);
    if (extraIndex < expectedExtras && extraIndex < extras.length) {
      result.push(extras[extraIndex]);
      extraIndex += 1;
    } else if (primaryIndex < primary.length) {
      result.push(primary[primaryIndex]);
      primaryIndex += 1;
    } else if (extraIndex < extras.length) {
      result.push(extras[extraIndex]);
      extraIndex += 1;
    }
  }
  return result;
}

export function mixPracticeQuestions<T extends { id: string }>(
  primary: readonly T[],
  lowerPool: readonly T[],
  upperPool: readonly T[],
  config: PracticeMixConfig,
  seed: string,
): T[] {
  if (config.mode !== "mixed" || primary.length === 0) return [...primary];
  const lowerCount = config.lowerPercent > 0 ? Math.round((primary.length * config.lowerPercent) / 100) : 0;
  const upperCount = config.upperPercent > 0 ? Math.round((primary.length * config.upperPercent) / 100) : 0;
  if (lowerCount === 0 && upperCount === 0) return [...primary];

  const primaryIds = new Set(primary.map((item) => item.id));
  const cleanLower = lowerPool.filter((item) => !primaryIds.has(item.id));
  const cleanUpper = upperPool.filter((item) => !primaryIds.has(item.id));

  const pickedLower = pickDeterministic(cleanLower, lowerCount, `${seed}:lower`);
  const pickedUpper = pickDeterministic(cleanUpper, upperCount, `${seed}:upper`);

  const mergedExtras: T[] = [];
  const maxExtras = Math.max(pickedLower.length, pickedUpper.length);
  for (let i = 0; i < maxExtras; i += 1) {
    if (i < pickedLower.length) mergedExtras.push(pickedLower[i]);
    if (i < pickedUpper.length) mergedExtras.push(pickedUpper[i]);
  }

  return interleaveEvenly(primary, mergedExtras);
}

export type LevelMixPreview = {
  level: Level;
  lower: { level: Level; percent: number } | null;
  upper: { level: Level; percent: number } | null;
};

export function describeMixPlan(config: PracticeMixConfig): LevelMixPreview[] {
  return [...LEVELS].reverse().map((level) => {
    const lowerLevel = lowerAdjacentLevel(level);
    const upperLevel = upperAdjacentLevel(level);
    return {
      level,
      lower: config.mode === "mixed" && lowerLevel && config.lowerPercent > 0 ? { level: lowerLevel, percent: config.lowerPercent } : null,
      upper: config.mode === "mixed" && upperLevel && config.upperPercent > 0 ? { level: upperLevel, percent: config.upperPercent } : null,
    };
  });
}
