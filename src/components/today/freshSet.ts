import { parseLevel, parseSection } from "@/domain/jlpt";
import { TOEIC_PARTS, parseToeicPartSlug } from "@/domain/toeic";
import { dailyRounds, freshestRound } from "@/practice/dailySet";
import { MAX_ROUND, SHORT_SET_SIZE, parseShortSet, parseToeicTarget, shortSetQuery, targetTags, type ToeicTarget } from "@/practice/shortSet";
import { expandMockReservedIds } from "@/study/dailyTask";

export type SetRequest = {
  path: string;
  target: ToeicTarget | null;
  scope: { exam: "jlpt" | "toeic"; level: string; section: string; questionTypes: readonly string[] | null; tags?: readonly string[] };
};

export type SetQuestion = { id: string; passage: { id: string } | null; audioId: string | null };

export function parseSetHref(href: string): SetRequest | null {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  if (!parseShortSet(params.get("set"))) return null;
  const jlpt = /^\/jlpt\/(n[1-5])\/practice\/([a-z]{3})$/.exec(path);
  if (jlpt) {
    const level = parseLevel(jlpt[1]);
    const section = parseSection(jlpt[2].toUpperCase());
    return level && section ? { path, target: null, scope: { exam: "jlpt", level, section, questionTypes: null } } : null;
  }
  const toeic = /^\/toeic\/practice\/(part-\d)$/.exec(path);
  const part = toeic && parseToeicPartSlug(toeic[1]);
  if (!part) return null;
  const { section, questionTypes } = TOEIC_PARTS[part];
  const target = parseToeicTarget(params.get("target"));
  return { path, target, scope: { exam: "toeic", level: "all", section, questionTypes, ...(target && { tags: targetTags(target) }) } };
}

export function freshSetHref(
  { path, target }: SetRequest,
  questions: readonly SetQuestion[],
  reservedMockIds: readonly string[],
  answeredIds: readonly string[],
  now: number,
): string {
  const pool = questions.map(({ id, passage, audioId }) => ({ id, groupId: passage?.id ?? null, audioId }));
  const reserved = expandMockReservedIds(pool, reservedMockIds);
  const rounds = dailyRounds([...questions], SHORT_SET_SIZE, now, MAX_ROUND + 1);
  return `${path}${shortSetQuery(target, freshestRound(rounds, [...answeredIds, ...reserved]))}`;
}
