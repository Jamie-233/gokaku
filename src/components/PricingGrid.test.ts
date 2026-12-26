import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import ja from "../../messages/ja.json";
import viMessages from "../../messages/vi.json";
import zh from "../../messages/zh.json";
import { NO_MEMBERSHIP } from "@/billing/membership";
import { parseStripePrices, type RawStripePrice } from "@/billing/plans";
import { PricingGrid } from "./PricingGrid";

vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/billing/actions", () => ({}));
vi.mock("@/analytics/client", () => ({ track: () => undefined }));

const LOCALES = [
  ["en", en],
  ["ja", ja],
  ["zh", zh],
  ["vi", viMessages],
] as const;

const ANNUAL_SUBSCRIPTION: RawStripePrice = {
  id: "price_annual_subscription",
  active: true,
  unit_amount: 4900,
  currency: "usd",
  type: "recurring",
  recurring: { interval: "year" },
  metadata: { scope: "exam:jlpt", plan: "annual" },
};

const PERMANENT_PASS: RawStripePrice = {
  id: "price_permanent",
  active: true,
  unit_amount: 5900,
  currency: "usd",
  type: "one_time",
  metadata: { scope: "exam:jlpt", plan: "lifetime" },
};

const TWELVE_MONTH_PASS: RawStripePrice = {
  id: "price_twelve_months",
  active: true,
  unit_amount: 2900,
  currency: "usd",
  type: "one_time",
  metadata: { scope: "exam:jlpt", plan: "annual", duration_months: "12" },
};

const TWENTY_FOUR_MONTH_PASS: RawStripePrice = {
  id: "price_twenty_four_months",
  active: true,
  unit_amount: 3900,
  currency: "usd",
  type: "one_time",
  metadata: { scope: "exam:jlpt", plan: "lifetime", duration_months: "24" },
};

const JULY_CYCLE_PASS: RawStripePrice = {
  id: "price_cycle",
  active: true,
  unit_amount: 1900,
  currency: "usd",
  type: "one_time",
  metadata: { scope: "exam:jlpt", plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" },
};

const FREE_EXTENSION = /extend|extension|延期|延至|延长|顺延|延長|gia hạn miễn phí|dec(ember)? 2027|2027\s?年\s?12\s?月|12\/2027/i;

type GridOverrides = Partial<ComponentProps<typeof PricingGrid>>;

function pricingText(locale: Locale, messages: typeof en, ...prices: RawStripePrice[]): string {
  return gridText(locale, messages, { plans: parseStripePrices(prices) });
}

function gridText(locale: Locale, messages: typeof en, overrides: GridOverrides): string {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(PricingGrid, {
      passKey: "jlpt",
      passKeys: ["jlpt"],
      plans: [],
      live: true,
      signedIn: false,
      membership: NO_MEMBERSHIP,
      lifetimeClaims: {},
      checkoutStatus: null,
      ...overrides,
    }),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
}

describe.each(LOCALES)("pricing copy in %s", (locale, messages) => {
  const { plans, passes } = messages.pricing;

  it("describes a yearly subscription as renewing", () => {
    const text = pricingText(locale, messages, ANNUAL_SUBSCRIPTION);
    expect(text).not.toContain(plans.annual.name);
    expect(text).not.toContain(plans.annual.feature3);
    expect(text).toContain(plans.annualSubscription.name);
    expect(text).toContain(passes.jlpt.annualFeature3);
    expect(passes.jlpt.annualFeature3).toMatch(/Renews every year|毎年自動更新|按年自动续费|Tự động gia hạn hằng năm/);
  });

  it("describes a one-time price without an expiry as permanent", () => {
    const text = pricingText(locale, messages, PERMANENT_PASS);
    expect(text).not.toContain(plans.lifetime.name);
    expect(text).not.toContain(plans.lifetime.tagline);
    expect(text).not.toContain(plans.lifetime.feature1);
    expect(text).toContain(plans.permanent.name);
    expect(text).toContain(passes.jlpt.lifetimeFeature1);
  });

  it("describes fixed-term one-time passes by their term", () => {
    const annual = pricingText(locale, messages, TWELVE_MONTH_PASS);
    expect(annual).toContain(plans.annual.name);
    expect(annual).toContain(plans.annual.feature3);
    expect(annual).not.toContain(passes.jlpt.annualFeature3);

    const full = pricingText(locale, messages, TWENTY_FOUR_MONTH_PASS);
    expect(full).toContain(plans.lifetime.name);
    expect(full).toContain(plans.lifetime.feature1);
    expect(full).not.toContain(passes.jlpt.lifetimeFeature1);
  });

  it("centers the July pass when it is the only plan and promises no free extension", () => {
    const single = pricingText(locale, messages, JULY_CYCLE_PASS);
    expect(single).toContain(plans.cycle.name);
    expect(single).toContain("max-w-xl grid-cols-1");
    expect(single).not.toContain("md:grid-cols-3");
    expect(single).toContain(plans.cycle.feature3);
    expect(single).not.toMatch(FREE_EXTENSION);
    expect(JSON.stringify([messages.legal.tokushoho, messages.seo.tokushoho])).not.toMatch(FREE_EXTENSION);

    const pair = pricingText(locale, messages, JULY_CYCLE_PASS, TWELVE_MONTH_PASS);
    expect(pair).toContain("md:grid-cols-2");
    expect(pair).not.toContain("md:grid-cols-3");

    const triple = pricingText(locale, messages, JULY_CYCLE_PASS, TWELVE_MONTH_PASS, TWENTY_FOUR_MONTH_PASS);
    expect(triple).toContain("md:grid-cols-3");
  });

  it("mentions subscription renewal only to buyers and holders of a subscription", () => {
    const { noteSubscription, guaranteeSubscription, note, guaranteeNoAutoRenew } = messages.pricing;
    const passOnly = pricingText(locale, messages, JULY_CYCLE_PASS);
    expect(passOnly).toContain(note);
    expect(passOnly).toContain(guaranteeNoAutoRenew);
    expect(passOnly).not.toContain(noteSubscription);
    expect(passOnly).not.toContain(guaranteeSubscription);

    const subscription = pricingText(locale, messages, ANNUAL_SUBSCRIPTION);
    expect(subscription).toContain(noteSubscription);
    expect(subscription).toContain(guaranteeSubscription);

    const subscriber = gridText(locale, messages, {
      plans: parseStripePrices([JULY_CYCLE_PASS]),
      membership: { ...NO_MEMBERSHIP, subscribed: true },
    });
    expect(subscriber).toContain(noteSubscription);
  });

  it("says a chosen plan is highlighted only when that plan is listed", () => {
    const plans = parseStripePrices([JULY_CYCLE_PASS]);
    const hint = messages.pricing.selectedPlanHint;
    expect(gridText(locale, messages, { plans, signedIn: true, selectedPlan: "cycle" })).toContain(hint);
    expect(gridText(locale, messages, { plans, signedIn: true, selectedPlan: "annual" })).not.toContain(hint);
  });
});
