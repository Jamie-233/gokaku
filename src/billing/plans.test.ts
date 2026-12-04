import { describe, expect, it } from "vitest";
import { annualSavingsPercent, formatJstDate, formatMoney, parseStripePrices } from "./plans";

describe("parseStripePrices", () => {
  it("filters to active prices with valid scope metadata and sorts monthly, annual, lifetime", () => {
    const plans = parseStripePrices([
      {
        id: "price_life",
        active: true,
        unit_amount: 5900,
        currency: "usd",
        type: "one_time",
        metadata: { scope: "all", plan: "lifetime", compare_at_amount: "11900", early_bird_limit: "100" },
      },
      {
        id: "price_year",
        active: true,
        unit_amount: 4900,
        currency: "usd",
        type: "recurring",
        recurring: { interval: "year" },
        metadata: { scope: "all" },
      },
      {
        id: "price_month",
        active: true,
        unit_amount: 799,
        currency: "usd",
        type: "recurring",
        recurring: { interval: "month" },
        metadata: { scope: "all" },
      },
      {
        id: "price_inactive",
        active: false,
        unit_amount: 999,
        currency: "usd",
        type: "recurring",
        recurring: { interval: "month" },
        metadata: { scope: "all" },
      },
      {
        id: "price_invalid_scope",
        active: true,
        unit_amount: 999,
        currency: "usd",
        type: "one_time",
        metadata: { scope: "bogus" },
      },
    ]);

    expect(plans.map((plan) => [plan.id, plan.tier, plan.mode])).toEqual([
      ["price_month", "monthly", "subscription"],
      ["price_year", "annual", "subscription"],
      ["price_life", "lifetime", "payment"],
    ]);
    expect(plans[2].compareAtAmount).toBe(11900);
    expect(plans[2].earlyBirdLimit).toBe(100);
  });
});

describe("billing formatters", () => {
  it("formats decimal and zero-decimal currencies", () => {
    expect(formatMoney(799, "usd", "en-US")).toBe("$7.99");
    expect(formatMoney(4900, "usd", "en-US")).toBe("$49");
    expect(formatMoney(1200, "jpy", "ja-JP")).toContain("1,200");
  });

  it("formats timestamps in Asia/Tokyo timezone", () => {
    expect(formatJstDate("2026-12-31T16:00:00Z", "en-US")).toContain("2027");
  });

  it("calculates annual savings percentage", () => {
    expect(annualSavingsPercent(799, 4900)).toBe(49);
    expect(annualSavingsPercent(500, 7000)).toBeNull();
  });
});
