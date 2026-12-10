import { EXAM_IDS, type ExamId } from "./exams.ts";
import type { Level } from "./jlpt.ts";

export type Scope = "all" | `exam:${ExamId}` | `level:${Level}` | `mock:${Level}-${string}`;

export type Entitlement = { scope: Scope; expiresAt: Date | null };

const scopePattern = new RegExp(`^(all|exam:(${EXAM_IDS.join("|")})|level:n[1-5]|mock:n[1-5]-[0-9]{2})$`);

export function parseScope(value: string): Scope | null {
  return scopePattern.test(value) ? (value as Scope) : null;
}

export function examOfScope(scope: Scope): ExamId | null {
  if (scope === "all") return null;
  if (scope.startsWith("exam:")) return scope.slice("exam:".length) as ExamId;
  return "jlpt";
}

function covers(granted: Scope, requested: Scope): boolean {
  if (granted === "all" || granted === requested) return true;
  if (granted.startsWith("exam:")) return requested !== "all" && examOfScope(requested) === examOfScope(granted);
  if (granted.startsWith("level:") && requested.startsWith("mock:")) {
    return requested.slice("mock:".length).startsWith(`${granted.slice("level:".length)}-`);
  }
  return false;
}

export function grants(entitlements: readonly Entitlement[], requested: Scope, now: Date): boolean {
  return entitlements.some(
    (entitlement) => (entitlement.expiresAt === null || entitlement.expiresAt > now) && covers(entitlement.scope, requested),
  );
}
