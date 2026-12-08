export const ATTEMPT_SOURCES = ["practice", "omikuji", "mistakes", "mock", "trial"] as const;

export type AttemptSource = (typeof ATTEMPT_SOURCES)[number];

export function parseAttemptSource(value: unknown): AttemptSource | null {
  return typeof value === "string" && (ATTEMPT_SOURCES as readonly string[]).includes(value)
    ? (value as AttemptSource)
    : null;
}
