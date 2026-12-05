import type { Level } from "./jlpt.ts";

export type Scope = "all" | `level:${Level}` | `mock:${Level}-${string}`;

export type Entitlement = { scope: Scope; expiresAt: Date | null };

const scopePattern = /^(all|level:n[1-5]|mock:n[1-5]-[0-9]{2})$/;

export function parseScope(value: string): Scope | null {
  return scopePattern.test(value) ? (value as Scope) : null;
}

function covers(granted: Scope, requested: Scope): boolean {
  if (granted === "all" || granted === requested) return true;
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
