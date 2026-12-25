import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import { parseStripePrices, type RawStripePrice } from "@/billing/plans";
import type { UserEntitlement } from "@/server/access";
import PricingPage from "./page";

const state = vi.hoisted(() => ({ prices: [] as unknown[], entitlements: [] as unknown[] }));

vi.mock("@/i18n/locale", () => ({ resolveLocale: async () => "en" }));
vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/analytics/client", () => ({ track: () => undefined }));
vi.mock("@/billing/actions", () => ({}));
vi.mock("@/billing/stripe", () => ({ listStripePlans: async () => parseStripePrices(state.prices as RawStripePrice[]) }));
vi.mock("@/server/access", () => ({
  getSignedInUser: async () => ({ id: "user-1", email: null }),
  countLifetimeClaims: async () => ({}),
  listUserEntitlements: async () => state.entitlements,
}));
vi.mock("@/server/practiceContent", () => ({ countAllQuestions: async () => ({}) }));
vi.mock("@/server/studyContent", () => ({ countAllStudyItems: async () => ({ vocab: 0, grammar: 0 }) }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

const { pricing } = en;
const base = { active: true, unit_amount: 1900, currency: "usd" } as const;
const MONTHLY: RawStripePrice = { ...base, id: "price_month", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } };
const PERMANENT: RawStripePrice = { ...base, id: "price_permanent", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } };
const CYCLE: RawStripePrice = { ...base, id: "price_cycle", type: "one_time", metadata: { scope: "exam:jlpt", plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" } };
const TWELVE_MONTHS: RawStripePrice = { ...base, id: "price_annual", type: "one_time", metadata: { scope: "exam:jlpt", plan: "annual", duration_months: "12" } };

function owned(overrides: Partial<UserEntitlement> = {}): UserEntitlement {
  return { scope: "exam:jlpt", expiresAt: null, stripeCustomerId: null, stripeSubscriptionId: null, ...overrides };
}

const subscribed = (overrides: Partial<UserEntitlement> = {}) =>
  owned({ expiresAt: "2027-01-20T00:00:00Z", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1", ...overrides });

async function render(prices: RawStripePrice[], entitlements: UserEntitlement[], search: Record<string, string> = {}) {
  state.prices = prices;
  state.entitlements = entitlements;
  const page = await PricingPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve(search) } as never);
  const intl: ComponentProps<typeof NextIntlClientProvider> = { locale: "en", messages: en, timeZone: "Asia/Tokyo", children: page };
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
  const card = (name: string) => html.split("<section").find((section) => section.includes(`>${name}</h2>`)) ?? "";
  return { html, card };
}

const count = (html: string, text: string) => html.split(`>${text}<`).length - 1;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-25T00:00:00Z"), toFake: ["Date"] });
});

describe("pricing buttons by current access", () => {
  it("sells the permanent plan to someone whose access is time-limited", async () => {
    const { html, card } = await render([MONTHLY, PERMANENT], [owned({ expiresAt: "2027-07-31T14:59:59Z" })]);
    expect(card(pricing.plans.permanent.name)).toContain(pricing.ctaOneTime);
    expect(card(pricing.plans.permanent.name)).not.toContain(pricing.ctaActive);
    expect(card(pricing.plans.monthly.name)).toContain(pricing.ctaSubscribe);
    expect(html).toContain("Valid through Jul 31, 2027 (JST)");
  });

  it("marks only the fixed-term plans that the current pass already reaches", async () => {
    const { card } = await render([CYCLE, TWELVE_MONTHS, PERMANENT], [owned({ expiresAt: "2027-07-31T14:59:59Z" })]);
    expect(card(pricing.plans.cycle.name)).toContain(pricing.ctaActive);
    expect(card(pricing.plans.annual.name)).toContain(pricing.ctaOneTime);
    expect(card(pricing.plans.permanent.name)).toContain(pricing.ctaOneTime);
  });

  it("marks a duration pass active right after it is bought", async () => {
    const { card } = await render([TWELVE_MONTHS], [owned({ expiresAt: "2027-12-24T23:59:00Z" })]);
    expect(card(pricing.plans.annual.name)).toContain(pricing.ctaActive);
  });

  it("does not mark a pass active when the current access ends first", async () => {
    const { card } = await render([CYCLE], [subscribed()]);
    expect(card(pricing.plans.cycle.name)).toContain(pricing.ctaOneTime);
  });

  it("keeps billing reachable for someone holding a subscription and permanent access", async () => {
    const { html, card } = await render([MONTHLY, PERMANENT], [owned(), subscribed()]);
    expect(card(pricing.plans.monthly.name)).toContain(pricing.ctaManage);
    expect(card(pricing.plans.permanent.name)).toContain(pricing.ctaActive);
    expect(count(html, pricing.ctaManage)).toBe(1);
  });

  it("keeps billing reachable when no subscription plan is listed", async () => {
    expect(count((await render([PERMANENT], [subscribed()])).html, pricing.ctaManage)).toBe(1);
    expect(count((await render([CYCLE], [owned(), subscribed({ scope: "exam:toeic" })])).html, pricing.ctaManage)).toBe(1);
  });

  it("lets a subscriber buy permanent access", async () => {
    const { card } = await render([MONTHLY, PERMANENT], [subscribed()]);
    expect(card(pricing.plans.monthly.name)).toContain(pricing.ctaManage);
    expect(card(pricing.plans.permanent.name)).toContain(pricing.ctaOneTime);
  });

  it("marks every plan active for permanent access without a subscription", async () => {
    const { html } = await render([MONTHLY, CYCLE, PERMANENT], [owned({ scope: "all" })]);
    expect(count(html, pricing.ctaActive)).toBe(3);
    expect(count(html, pricing.ctaManage)).toBe(0);
  });

  it("ignores expired access and access to other scopes", async () => {
    const { html } = await render([PERMANENT], [owned({ expiresAt: "2026-12-01T00:00:00Z" }), owned({ scope: "level:n3" })]);
    expect(count(html, pricing.ctaActive)).toBe(0);
    expect(count(html, pricing.ctaOneTime)).toBe(1);
  });
});

describe("message after checkout", () => {
  it("says access is active only once it has been granted", async () => {
    const waiting = await render([CYCLE], [], { checkout: "success" });
    expect(waiting.html).toContain(pricing.checkoutPending);
    expect(waiting.html).not.toContain(pricing.checkoutSuccess);
    const granted = await render([CYCLE], [owned({ expiresAt: "2027-07-31T14:59:59Z" })], { checkout: "success" });
    expect(granted.html).toContain(pricing.checkoutSuccess);
    expect(granted.html).not.toContain(pricing.checkoutPending);
  });
});
