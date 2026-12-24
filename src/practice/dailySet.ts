import { jstDay } from "./progress.ts";

export function parseDailyLimit(input: unknown): number | null {
  if (typeof input !== "string" || !/^([5-9]|1\d|2[0-5])$/.test(input)) return null;
  return Number(input);
}

export function dailySet<T extends { id: string; passage: { id: string } | null }>(available: T[], limit: number, now: number, round = 0): T[] {
  if (available.length <= limit) return available;
  const grouped = new Map<string, T[]>();
  for (const item of available) {
    const key = item.passage?.id ?? item.id;
    const group = grouped.get(key) ?? [];
    group.push(item);
    grouped.set(key, group);
  }
  const groups = [...grouped.values()];
  const day = Date.parse(jstDay(now)) / 86_400_000;
  const start = ((day + round) * limit) % available.length;
  let offset = 0;
  const first = groups.findIndex(group => (offset += group.length) > start);
  const chosen: T[] = [];
  for (let i = 0; i < groups.length && chosen.length < limit; i++) {
    const group = groups[(first + i) % groups.length];
    if (chosen.length + group.length <= limit) chosen.push(...group);
  }
  return chosen.length ? chosen : groups[first].slice(0, limit);
}

export function dailyRounds<T extends { id: string; passage: { id: string } | null }>(available: T[], limit: number, now: number, rounds: number): string[][] {
  return Array.from({ length: rounds }, (_, round) => dailySet(available, limit, now, round).map((item) => item.id));
}

export function freshestRound(rounds: readonly (readonly string[])[], seenIds: readonly string[]): number {
  const seen = new Set(seenIds);
  const repeats = rounds.map((ids) => ids.filter((id) => seen.has(id)).length);
  return Math.max(0, repeats.indexOf(Math.min(...repeats)));
}
