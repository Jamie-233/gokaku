"use server";

import { hasLocale } from "next-intl";
import { headers } from "next/headers";
import { routing } from "@/i18n/routing";
import { localizedPath, SITE_URL } from "@/seo/site";
import { after } from "next/server";
import { captureUserEvent } from "@/server/analytics";
import { countLifetimeClaims, getSignedInUser, listUserEntitlements, readUserEntitlements } from "@/server/access";
import { attributionProperties, readAttribution } from "@/server/attribution";
import { linkFinishedDiagnostic } from "@/server/diagnosticFinish";
import { purchaseConflict, type PurchaseConflict } from "./membership";
import { earlyBirdClosed, isEarlyBirdPlan, passKeyOfScope, planExpired, scopeOnSale } from "./plans";
import { createBillingPortalSession, createCheckoutSession, listStripePlans, stripeConfigured } from "./stripe";

async function currentOrigin(): Promise<string> {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin;
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  if (host) return `${proto}://${host}`;
  return SITE_URL;
}

export type CheckoutActionResult =
  | { ok: true; url: string }
  | {
      ok: false;
      reason: "unauthenticated" | "unavailable" | "invalidPrice" | "earlyBirdClosed" | "failed" | PurchaseConflict;
    };

export async function startCheckout(priceId: unknown, rawLocale: unknown): Promise<CheckoutActionResult> {
  if (typeof priceId !== "string" || !priceId.startsWith("price_")) {
    return { ok: false, reason: "invalidPrice" };
  }
  const locale = typeof rawLocale === "string" && hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;
  const user = await getSignedInUser();
  if (!user) return { ok: false, reason: "unauthenticated" };
  if (!stripeConfigured()) return { ok: false, reason: "unavailable" };

  const plans = await listStripePlans();
  const plan = plans?.find((candidate) => candidate.priceId === priceId);
  if (!plan || !plan.priceId || !scopeOnSale(plan.scope) || planExpired(plan)) return { ok: false, reason: "invalidPrice" };
  if (isEarlyBirdPlan(plan) && earlyBirdClosed(plan, await countLifetimeClaims([plan.scope]))) {
    return { ok: false, reason: "earlyBirdClosed" };
  }

  const entitlements = await readUserEntitlements(user.id);
  if (!entitlements) return { ok: false, reason: "failed" };
  const conflict = purchaseConflict(plan, entitlements, new Date());
  if (conflict) return { ok: false, reason: conflict };
  const customerId = entitlements.find((item) => item.stripeCustomerId)?.stripeCustomerId ?? null;
  const origin = await currentOrigin();
  const passKey = passKeyOfScope(plan.scope);
  const pricingPath = `${localizedPath(locale, "/pricing")}${passKey ? `?exam=${passKey}&` : "?"}`;
  const attribution = await readAttribution();
  await linkFinishedDiagnostic(user.id);
  const url = await createCheckoutSession({
    priceId: plan.priceId,
    mode: plan.mode,
    userId: user.id,
    email: user.email,
    scope: plan.scope,
    customerId,
    successUrl: `${origin}${pricingPath}checkout=success`,
    cancelUrl: `${origin}${pricingPath}checkout=canceled`,
    expiresAt: plan.expiresAt,
    durationMonths: plan.durationMonths,
    attribution,
  });
  if (url) {
    after(() =>
      captureUserEvent("checkout_started", user.id, {
        exam: passKeyOfScope(plan.scope),
        plan: plan.tier,
        scope: plan.scope,
        mode: plan.mode,
        locale,
        ...attributionProperties(attribution),
      }),
    );
  }
  return url ? { ok: true, url } : { ok: false, reason: "failed" };
}

export type PortalActionResult =
  | { ok: true; url: string }
  | { ok: false; reason: "unauthenticated" | "unavailable" | "noCustomer" | "failed" };

export async function openBillingPortal(rawLocale: unknown): Promise<PortalActionResult> {
  const locale = typeof rawLocale === "string" && hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;
  const user = await getSignedInUser();
  if (!user) return { ok: false, reason: "unauthenticated" };
  if (!stripeConfigured()) return { ok: false, reason: "unavailable" };

  const entitlements = await listUserEntitlements(user.id);
  const customer =
    entitlements.find((item) => item.stripeSubscriptionId && item.stripeCustomerId) ??
    entitlements.find((item) => item.stripeCustomerId);
  const customerId = customer?.stripeCustomerId ?? null;
  if (!customerId) return { ok: false, reason: "noCustomer" };

  const origin = await currentOrigin();
  const returnUrl = `${origin}${localizedPath(locale, "/account")}`;
  const url = await createBillingPortalSession(customerId, returnUrl);
  return url ? { ok: true, url } : { ok: false, reason: "failed" };
}
