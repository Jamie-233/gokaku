import { parseLevel } from "../domain/jlpt.ts";
import { TOEIC_PARTS, TOEIC_PART_NUMBERS, toeicPartSlug, type ToeicPartNumber } from "../domain/toeic.ts";
import { GOAL_OPTIONS, type GoalState } from "./studyGoal.ts";
import type { LocalWeakSpot } from "./weakSpots.ts";

export const SHORT_SET_SIZE = 10;
export const WEAK_SECTION_MISSES = 3;
export const MAX_ROUND = 20;

export type ToeicTarget = (typeof GOAL_OPTIONS)["toeic"]["targets"][number];
export type TargetCounts = Partial<Record<ToeicTarget, Partial<Record<ToeicPartNumber, number>>>>;

export function parseShortSet(input: unknown): number | null {
  return input === String(SHORT_SET_SIZE) ? SHORT_SET_SIZE : null;
}

export function parseToeicTarget(input: unknown): ToeicTarget | null {
  return GOAL_OPTIONS.toeic.targets.find((target) => target === input) ?? null;
}

export function targetTags(target: ToeicTarget): readonly string[] {
  const score = Number(target);
  if (score <= 600) return ["target:600"];
  if (score <= 750) return ["target:730"];
  return ["target:730", "target:860"];
}

export function parseRound(input: unknown): number {
  return typeof input === "string" && /^([1-9]|1\d|20)$/.test(input) ? Number(input) : 0;
}

export function roundOf(answeredToday: number): number {
  return Math.min(Math.floor(answeredToday / SHORT_SET_SIZE), MAX_ROUND);
}

export function shortSetQuery(target: ToeicTarget | null = null, round = 0): string {
  return `?set=${SHORT_SET_SIZE}${target ? `&target=${target}` : ""}${round > 0 ? `&round=${round}` : ""}`;
}

export type NextStep =
  | { kind: "review"; count: number }
  | { kind: "diagnostic"; href: string }
  | { kind: "set"; reason: "target" | "focus" | "diagnosed" | "weak" | "start"; section: "VOC" | "GRA" | "REA" | "LIS"; part: ToeicPartNumber | null; target: ToeicTarget | null; href: string };

type Situation = { goal: GoalState; due: number; weak: LocalWeakSpot | null; diagnosed?: string | null; round?: number };

function chosen(goal: GoalState) {
  return goal && goal !== "skip" ? goal : null;
}

export function nextToeicStep({ goal, due, weak, round = 0 }: Situation, counts: TargetCounts): NextStep {
  if (due > 0) return { kind: "review", count: due };
  const target = parseToeicTarget(chosen(goal)?.target);
  const available = target ? counts[target] : undefined;
  const focus = chosen(goal)?.focus;
  const weakSection = weak && weak.misses >= WEAK_SECTION_MISSES ? weak.section : null;
  const wanted = focus === "lis" ? "LIS" : focus === "rea" ? "REA" : weakSection;
  const parts = TOEIC_PART_NUMBERS.filter((part) => (wanted ? TOEIC_PARTS[part].section === wanted : true));
  const ranked = parts.filter((part) => (available?.[part] ?? 0) >= SHORT_SET_SIZE).sort((a, b) => (available?.[b] ?? 0) - (available?.[a] ?? 0));
  const part = ranked[0] ?? (wanted === "LIS" ? 2 : 5);
  const fitted = ranked.length > 0 ? target : null;
  return {
    kind: "set",
    reason: focus ? "focus" : weakSection ? "weak" : fitted ? "target" : "start",
    section: TOEIC_PARTS[part].section,
    part,
    target: fitted,
    href: `/toeic/practice/${toeicPartSlug(part)}${shortSetQuery(fitted, round)}`,
  };
}

export function nextJlptStep(levelInput: string, { goal, due, weak, diagnosed = null, round = 0 }: Situation, practiced: boolean, sections: readonly string[]): NextStep | null {
  const level = parseLevel(levelInput);
  if (!level) return null;
  if (due > 0) return { kind: "review", count: due };
  if (sections.length === 0) return null;
  const own = chosen(goal);
  const focus = own?.focus && (!own.target || own.target === level) ? own.focus.toUpperCase() : null;
  const weakSection = weak && weak.level === level && weak.misses >= WEAK_SECTION_MISSES ? weak.section : null;
  const wanted = [focus, diagnosed, weakSection].find((section) => section && sections.includes(section));
  if (!wanted && !practiced) return { kind: "diagnostic", href: `/jlpt/${level}/diagnostic` };
  const section = (wanted ?? sections[0]) as "VOC" | "GRA" | "REA" | "LIS";
  return {
    kind: "set",
    reason: section === focus ? "focus" : section === diagnosed ? "diagnosed" : section === weakSection ? "weak" : "start",
    section,
    part: null,
    target: null,
    href: `/jlpt/${level}/practice/${section.toLowerCase()}${shortSetQuery(null, round)}`,
  };
}
