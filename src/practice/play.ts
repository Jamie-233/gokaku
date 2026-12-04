import type { Level } from "../domain/jlpt.ts";
import { jstDay, type Progress } from "./progress.ts";

export const OMIKUJI_SIZE = 5;

export const FORTUNES = ["daikichi", "chukichi", "shokichi", "kichi"] as const;

export type Fortune = (typeof FORTUNES)[number];

export type DarumaStage = { leftEye: boolean; rightEye: boolean; glow: 0 | 1 | 2 | 3 };

export function setGoal(progress: Progress, goal: Level | null): Progress {
  return { ...progress, goal };
}

export function stampOmikuji(progress: Progress, now: number): Progress {
  return { ...progress, stamps: { ...progress.stamps, [jstDay(now)]: true } };
}

export function solvedCount(progress: Progress, level: Level): number {
  const prefix = `${level.toUpperCase()}-`;
  return Object.keys(progress.solved).filter((id) => id.startsWith(prefix)).length;
}

export function darumaStage(goal: Level | null, solved: number, total: number): DarumaStage {
  if (!goal) return { leftEye: false, rightEye: false, glow: 0 };
  if (total === 0) return { leftEye: true, rightEye: false, glow: 0 };
  const ratio = Math.min(solved / total, 1);
  return { leftEye: true, rightEye: ratio >= 1, glow: Math.floor(ratio * 3) as DarumaStage["glow"] };
}

function seedOf(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function random(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function pickDaily(ids: readonly string[], day: string, count: number): string[] {
  const next = random(seedOf(day));
  const pool = [...ids].sort();
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

export function dailyFortune(day: string): Fortune {
  return FORTUNES[seedOf(`fortune:${day}`) % FORTUNES.length];
}
