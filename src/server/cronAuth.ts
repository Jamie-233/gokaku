import { timingSafeEqual } from "node:crypto";

export type CronAuth = { ok: true } | { ok: false; status: 401 | 503; error: "cron_not_configured" | "unauthorized" };

export function checkCronAuth(request: Request): CronAuth {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return { ok: false, status: 503, error: "cron_not_configured" };
  const header = request.headers.get("authorization");
  if (!header) return { ok: false, status: 401, error: "unauthorized" };
  const actual = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  return { ok: true };
}
