import { EXAM_IDS, EXAMS, parseExamId, parseMockId, type ExamId, type ExamLevel } from "./exams.ts";

export type Scope = "all" | `exam:${ExamId}` | `level:${string}` | `mock:${string}`;

export type Entitlement = { scope: Scope; expiresAt: Date | null };

export type ScopeTarget = ExamLevel;

const levelScopes = new Map<string, ScopeTarget>(
  EXAM_IDS.flatMap((exam) => {
    const levelScope = EXAMS[exam].levelScope;
    return levelScope ? EXAMS[exam].levels.map((level) => [levelScope(level), { exam, level }] as const) : [];
  }),
);

export function scopeTarget(scope: string): ScopeTarget | null {
  if (scope.startsWith("level:")) return levelScopes.get(scope) ?? null;
  return scope.startsWith("mock:") ? parseMockId(scope.slice("mock:".length)) : null;
}

export function contentScope({ exam, level }: ExamLevel): Scope {
  const levelScope = EXAMS[exam].levelScope;
  return levelScope ? (levelScope(level) as Scope) : `exam:${exam}`;
}

export function parseScope(value: string): Scope | null {
  if (value === "all") return value;
  if (value.startsWith("exam:")) return parseExamId(value.slice("exam:".length)) ? (value as Scope) : null;
  return scopeTarget(value) ? (value as Scope) : null;
}

export function examOfScope(scope: Scope): ExamId | null {
  if (scope === "all") return null;
  if (scope.startsWith("exam:")) return scope.slice("exam:".length) as ExamId;
  return scopeTarget(scope)?.exam ?? null;
}

export function covers(granted: Scope, requested: Scope): boolean {
  if (granted === "all" || granted === requested) return true;
  if (granted.startsWith("exam:")) return requested !== "all" && examOfScope(requested) === examOfScope(granted);
  if (granted.startsWith("level:") && requested.startsWith("mock:")) {
    const level = scopeTarget(granted);
    const mock = scopeTarget(requested);
    return level !== null && mock !== null && level.exam === mock.exam && level.level === mock.level;
  }
  return false;
}

export function grants(entitlements: readonly Entitlement[], requested: Scope, now: Date): boolean {
  return entitlements.some(
    (entitlement) => (entitlement.expiresAt === null || entitlement.expiresAt > now) && covers(entitlement.scope, requested),
  );
}
