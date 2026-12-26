import { createHash, randomBytes } from "node:crypto";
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
const CLAIM_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

export type DiagnosticFinish = {
  finishedOn: string;
  campaign: string;
  locale: LanguageCode;
  claimed: boolean;
  expiresAt: number;
  claim: string | null;
};

export function createClaimToken(): string {
  return randomBytes(24).toString("base64url");
}

export function claimTokenDigest(claim: string): string {
  return createHash("sha256").update(claim).digest("hex");
}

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

export function encodeDiagnosticFinish({ finishedOn, campaign, locale, claimed, expiresAt, claim }: DiagnosticFinish): string {
  if (!claimed && claim) return JSON.stringify({ finished: finishedOn, campaign, locale, claimed: false, expiresAt, claim });
  return JSON.stringify({ finished: finishedOn, campaign, locale, claimed: true, expiresAt });
}

export function decodeDiagnosticFinish(raw: string | null | undefined, now: Date): DiagnosticFinish | null {
  if (!raw) return null;
  try {
    const { finished, campaign, locale, claimed, expiresAt, claim } = JSON.parse(raw) as Record<string, unknown>;
    if (!isIsoDate(finished) || finished > jstDateIso(now.getTime())) return null;
    if (typeof locale !== "string" || !isLanguageCode(locale)) return null;
    if (claimed !== undefined && claimed !== null && typeof claimed !== "boolean") return null;
    if (claim !== undefined && claim !== null && (typeof claim !== "string" || !CLAIM_TOKEN_PATTERN.test(claim))) return null;
    const earliestExpiry = Date.parse(`${finished}T00:00:00+09:00`) / 1000 + DIAGNOSTIC_FINISH_MAX_AGE_SECONDS;
    const expiry = expiresAt === undefined ? earliestExpiry : expiresAt;
    if (typeof expiry !== "number" || !Number.isSafeInteger(expiry)) return null;
    if (expiry < earliestExpiry || expiry >= earliestExpiry + 86400 || expiry * 1000 <= now.getTime()) return null;
    const token = claimed === true || typeof claim !== "string" ? null : claim;
    return {
      finishedOn: finished,
      campaign: campaignLabel(typeof campaign === "string" ? campaign : null),
      locale,
      claimed: claimed === true || token === null,
      expiresAt: expiry,
      claim: token,
    };
  } catch {
    return null;
  }
}

export function networkGroup(address: string | null, day: string): number {
  const trimmed = address?.trim() ?? "";
  const network = trimmed.includes(":") ? trimmed.split(":", 3).join(":") : trimmed;
  return (createHash("sha256").update(`${day} ${network}`).digest()[0] % NETWORK_GROUPS) + 1;
}
