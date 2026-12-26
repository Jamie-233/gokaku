import { EXAMS, type ExamDefinition, type ExamId } from "@/domain/exams";
import { TOEIC_PARTS, parseToeicPartSlug } from "@/domain/toeic";
import { dailyRounds, freshestRound } from "@/practice/dailySet";
import { MAX_ROUND, SHORT_SET_SIZE, parseShortSet, parseToeicTarget, shortSetQuery, targetTags, type ToeicTarget } from "@/practice/shortSet";
import { expandMockReservedIds } from "@/study/dailyTask";

export type SetRequest = {
  path: string;
  target: ToeicTarget | null;
  scope: { exam: ExamId; level: string; section: string; questionTypes: readonly string[] | null; tags?: readonly string[] };
};

export type SetQuestion = { id: string; passage: { id: string } | null; audioId: string | null };

export function parseSetHref(
  href: string,
  exams: Readonly<Record<string, Pick<ExamDefinition, "levels" | "sections">>> = EXAMS,
): SetRequest | null {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  if (!parseShortSet(params.get("set"))) return null;
  const three = /^\/([a-z0-9-]+)\/practice\/([a-z0-9-]+)$/.exec(path);
  if (three) {
    const [, exam, slug] = three;
    if (exam === "toeic") {
      const part = parseToeicPartSlug(slug);
      if (!part) return null;
      const { section, questionTypes } = TOEIC_PARTS[part];
      const target = parseToeicTarget(params.get("target"));
      return { path, target, scope: { exam: "toeic", level: "all", section, questionTypes, ...(target && { tags: targetTags(target) }) } };
    }
    const definition = exams[exam];
    const section = slug.toUpperCase();
    if (!definition || definition.levels.length !== 1 || !definition.sections.includes(section)) return null;
    return { path, target: null, scope: { exam: exam as ExamId, level: definition.levels[0], section, questionTypes: null } };
  }
  const four = /^\/([a-z0-9-]+)\/([a-z0-9-]+)\/practice\/([a-z0-9-]+)$/.exec(path);
  if (!four) return null;
  const [, exam, level, slug] = four;
  if (exam === "toeic") return null;
  const definition = exams[exam];
  const section = slug.toUpperCase();
  if (!definition || !definition.levels.includes(level) || !definition.sections.includes(section)) return null;
  return { path, target: null, scope: { exam: exam as ExamId, level, section, questionTypes: null } };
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
