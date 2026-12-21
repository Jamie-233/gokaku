import { describe, expect, it, vi } from "vitest";
import PricingPage from "./page";

vi.mock("@/i18n/locale", () => ({ resolveLocale: async () => "zh" }));
vi.mock("@/billing/stripe", () => ({ listStripePlans: async () => [] }));
vi.mock("@/server/access", () => ({ getSignedInUser: async () => null, countLifetimeClaims: async () => ({}) }));
vi.mock("@/server/practiceContent", () => ({ countAllQuestions: async () => ({}) }));
vi.mock("@/server/studyContent", () => ({ countAllStudyItems: async () => ({ vocab: 0, grammar: 0 }) }));
vi.mock("@/components/PricingGrid", () => ({ PricingGrid: () => null }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect to ${url}`); },
}));

function page(searchParams: Record<string, string>) {
  return PricingPage({ params: Promise.resolve({ locale: "zh" }), searchParams: Promise.resolve(searchParams) } as never);
}

describe("pricing entry", () => {
  it("returns requests for a free exam to its own localized page", async () => {
    await expect(page({ exam: "toeic" })).rejects.toThrow("redirect to /zh/toeic");
    await expect(page({ exam: "toeic", plan: "annual" })).rejects.toThrow("redirect to /zh/toeic");
  });

  it("preserves the pricing page and paid return links", async () => {
    expect((await page({})).props.passKey).toBe("jlpt");
    expect((await page({ exam: "jlpt", plan: "annual" })).props.selectedPlan).toBe("annual");
    expect((await page({ exam: "jlpt", checkout: "success" })).props.checkoutStatus).toBe("success");
    expect((await page({ checkout: "canceled" })).props.checkoutStatus).toBe("canceled");
  });
});
