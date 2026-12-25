import { cookies } from "next/headers";
import { after } from "next/server";
import { ATTRIBUTION_COOKIE, decodeAttribution, type Attribution } from "@/analytics/attribution";
import { captureServerEvent } from "@/analytics/posthog";
import type { LanguageCode } from "@/i18n/languages";
import { createServiceClient } from "./admin";
import { linkFinishedDiagnostic } from "./diagnosticFinish";

const NEW_USER_WINDOW_MS = 15 * 60 * 1000;

export type SignedInUser = { id: string; created_at?: string | null; email_confirmed_at?: string | null };

export async function readAttribution(): Promise<Attribution | null> {
  const store = await cookies();
  return decodeAttribution(store.get(ATTRIBUTION_COOKIE)?.value);
}

export function isNewUser(user: SignedInUser, now: Date): boolean {
  const firstSignIn = Date.parse(user.email_confirmed_at ?? user.created_at ?? "");
  return !Number.isNaN(firstSignIn) && now.getTime() - firstSignIn < NEW_USER_WINDOW_MS;
}

export function attributionProperties(attribution: Attribution | null) {
  return {
    source: attribution?.source ?? "unknown",
    medium: attribution?.medium,
    campaign: attribution?.campaign,
    landing: attribution?.landing,
    country: attribution?.country,
  };
}

export async function recordSignIn(user: SignedInUser, method: string, locale: LanguageCode | null): Promise<void> {
  await linkFinishedDiagnostic(user.id);
  if (!isNewUser(user, new Date())) return;
  const attribution = await readAttribution();
  after(async () => {
    const service = createServiceClient();
    if (service) {
      const { error } = await service.from("user_attributions").upsert(
        {
          user_id: user.id,
          source: attribution?.source ?? "unknown",
          medium: attribution?.medium ?? null,
          campaign: attribution?.campaign ?? null,
          content: attribution?.content ?? null,
          term: attribution?.term ?? null,
          referrer: attribution?.referrer ?? null,
          landing_path: attribution?.landing ?? null,
          country: attribution?.country ?? null,
          first_seen_at: attribution?.at ?? null,
        },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
      if (error) console.error(`attribution insert failed: ${error.code ?? "unknown"}`);
      if (locale) {
        const profile = await service.from("profiles").update({ locale }).eq("user_id", user.id).is("locale", null);
        if (profile.error) console.error(`profile locale update failed: ${profile.error.code ?? "unknown"}`);
      }
    }
    await captureServerEvent("signed_up", user.id, { method, locale: locale ?? undefined, ...attributionProperties(attribution) });
  });
}
