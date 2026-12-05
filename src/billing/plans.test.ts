import { describe, expect, it } from "vitest";
import {
  annualSavingsPercent,
  currencyForLocale,
  formatJstDate,
  formatMoney,
  parseStripePrices,
  previewPlansForLocale,
  selectPlansForLocale,
} from "./plans";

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

  it("selects plans matching locale currency and falls back to USD when unavailable", () => {
    const allPlans = parseStripePrices([
      { id: "price_usd_m", active: true, unit_amount: 799, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "all" } },
      { id: "price_usd_y", active: true, unit_amount: 4900, currency: "usd", type: "recurring", recurring: { interval: "year" }, metadata: { scope: "all" } },
      { id: "price_jpy_m", active: true, unit_amount: 1200, currency: "jpy", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "all" } },
      { id: "price_jpy_y", active: true, unit_amount: 7400, currency: "jpy", type: "recurring", recurring: { interval: "year" }, metadata: { scope: "all" } },
    ]);

    expect(selectPlansForLocale(allPlans, "ja").map((p) => p.id)).toEqual(["price_jpy_m", "price_jpy_y"]);
    expect(selectPlansForLocale(allPlans, "zh").map((p) => p.id)).toEqual(["price_usd_m", "price_usd_y"]);
    expect(currencyForLocale("ja")).toBe("jpy");
    expect(currencyForLocale("zh")).toBe("cny");
    expect(currencyForLocale("vi")).toBe("vnd");
    expect(previewPlansForLocale("ja").map((p) => [p.currency, p.amount])).toEqual([
      ["jpy", 1200],
      ["jpy", 7400],
      ["jpy", 8800],
    ]);
    expect(previewPlansForLocale("zh").map((p) => [p.currency, p.amount])).toEqual([
      ["cny", 5800],
      ["cny", 34800],
      ["cny", 42800],
    ]);
    expect(previewPlansForLocale("vi").map((p) => [p.currency, p.amount])).toEqual([
      ["vnd", 199000],
      ["vnd", 1199000],
      ["vnd", 1490000],
    ]);
  });
});

describe("billing formatters", () => {
  it("formats decimal and zero-decimal currencies", () => {
    expect(formatMoney(799, "usd", "en-US")).toBe("$7.99");
    expect(formatMoney(4900, "usd", "en-US")).toBe("$49");
    expect(formatMoney(1200, "jpy", "ja-JP")).toContain("1,200");
    expect(formatMoney(34800, "cny", "zh-CN")).toContain("348");
    expect(formatMoney(1199000, "vnd", "vi-VN")).toContain("1.199.000");
  });

  it("formats timestamps in Asia/Tokyo timezone", () => {
    expect(formatJstDate("2026-12-31T16:00:00Z", "en-US")).toContain("2027");
  });

  it("calculates annual savings percentage", () => {
    expect(annualSavingsPercent(799, 4900)).toBe(49);
    expect(annualSavingsPercent(1200, 7400)).toBe(49);
    expect(annualSavingsPercent(500, 7000)).toBeNull();
  });
});
