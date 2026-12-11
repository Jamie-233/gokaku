import { EXAM_IDS, EXAMS, parseExamId, type ExamId } from "./exams.ts";

export type Scope = "all" | `exam:${ExamId}` | `level:${string}` | `mock:${string}`;

export type Entitlement = { scope: Scope; expiresAt: Date | null };

export type ScopeTarget = { exam: ExamId; level: string };

const levelScopes = new Map<string, ScopeTarget>();
const mockPrefixes = new Map<string, ScopeTarget>();

for (const exam of EXAM_IDS) {
  const definition = EXAMS[exam];
  for (const level of definition.levels) {
    mockPrefixes.set(definition.mockPrefix(level), { exam, level });
    if (definition.levelScope) levelScopes.set(definition.levelScope(level), { exam, level });
  }
}

const mockPattern = /^mock:(.+)-([0-9]{2})$/;

export function scopeTarget(scope: string): ScopeTarget | null {
  if (scope.startsWith("level:")) return levelScopes.get(scope) ?? null;
  const mock = mockPattern.exec(scope);
  return mock ? (mockPrefixes.get(mock[1]) ?? null) : null;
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

function covers(granted: Scope, requested: Scope): boolean {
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
