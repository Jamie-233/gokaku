import { createHash } from "node:crypto";
import { jstDateIso } from "@/domain/jlptSchedule";
import { isLanguageCode, type LanguageCode } from "@/i18n/languages";

export const DIAGNOSTIC_FINISH_COOKIE = "gk_n2";
export const DIAGNOSTIC_FINISH_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;
export const FINISHES_PER_NETWORK_GROUP = 20;
export const FINISHES_PER_DAY = 300;
export const NO_CAMPAIGN = "none";
export const OTHER_CAMPAIGN = "other";

const NETWORK_GROUPS = 64;
const CAMPAIGN_PATTERN = /^[a-z0-9][a-z0-9_-]{0,59}$/;

export type DiagnosticFinish = { finishedOn: string; campaign: string; locale: LanguageCode };

export function campaignLabel(raw: string | null | undefined): string {
  const campaign = raw?.trim().toLowerCase();
  if (!campaign) return NO_CAMPAIGN;
  return CAMPAIGN_PATTERN.test(campaign) ? campaign : OTHER_CAMPAIGN;
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export function encodeDiagnosticFinish({ finishedOn, campaign, locale }: DiagnosticFinish): string {
  return JSON.stringify({ finished: finishedOn, campaign, locale });
}

export function decodeDiagnosticFinish(raw: string | null | undefined, now: Date): DiagnosticFinish | null {
  if (!raw) return null;
  try {
    const { finished, campaign, locale } = JSON.parse(raw) as Record<string, unknown>;
    if (!isIsoDate(finished) || finished > jstDateIso(now.getTime())) return null;
    if (typeof locale !== "string" || !isLanguageCode(locale)) return null;
    return { finishedOn: finished, campaign: campaignLabel(typeof campaign === "string" ? campaign : null), locale };
  } catch {
    return null;
  }
}

export function networkGroup(address: string | null, day: string): number {
  const trimmed = address?.trim() ?? "";
  const network = trimmed.includes(":") ? trimmed.split(":", 3).join(":") : trimmed;
  return (createHash("sha256").update(`${day} ${network}`).digest()[0] % NETWORK_GROUPS) + 1;
}
