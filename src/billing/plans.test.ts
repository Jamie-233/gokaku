import { afterEach, describe, expect, it } from "vitest";
import { EXAMS } from "@/domain/exams";
import {
  annualSavingsPercent,
  currencyForLocale,
  earlyBirdClosed,
  earlyBirdScopes,
  groupPlansForLocale,
  passKeyOfScope,
  scopeOfPassKey,
  scopeOnSale,
  formatJstDate,
  formatMoney,
  parseStripePrices,
  planCopyKey,
  previewPlansForLocale,
  selectPlansForLocale,
  selectPricingView,
  type RawStripePrice,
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
        metadata: { scope: "exam:jlpt", plan: "lifetime", compare_at_amount: "11900", early_bird_limit: "100" },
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

  it("hides the early-bird lifetime price once its limit is claimed and falls back to the regular price", () => {
    const allPlans = parseStripePrices([
      { id: "price_month", active: true, unit_amount: 799, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } },
      { id: "price_early", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime", compare_at_amount: "11900", early_bird_limit: "100" } },
      { id: "price_regular", active: true, unit_amount: 11900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
    ]);
    const early = allPlans.find((plan) => plan.id === "price_early")!;
    const regular = allPlans.find((plan) => plan.id === "price_regular")!;

    expect(selectPlansForLocale(allPlans, "en", { "exam:jlpt": 99 }).map((p) => p.id)).toEqual(["price_month", "price_early"]);
    expect(selectPlansForLocale(allPlans, "en", { "exam:jlpt": 100 }).map((p) => p.id)).toEqual(["price_month", "price_regular"]);
    expect(selectPlansForLocale(allPlans, "en", { "exam:jlpt": 150 }).some((p) => p.id === "price_early")).toBe(false);
    expect(earlyBirdClosed(early, { "exam:jlpt": 99 })).toBe(false);
    expect(earlyBirdClosed(early, { "exam:jlpt": 100 })).toBe(true);
    expect(earlyBirdClosed(regular, { "exam:jlpt": 10_000 })).toBe(false);
  });

  it("counts early-bird spots per exam pass and never applies early-bird to the all-exam bundle", () => {
    const allPlans = parseStripePrices([
      { id: "price_jlpt_early", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime", early_bird_limit: "100" } },
      { id: "price_toeic_early", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:toeic", plan: "lifetime", early_bird_limit: "100" } },
      { id: "price_bundle", active: true, unit_amount: 19900, currency: "usd", type: "one_time", metadata: { scope: "all", plan: "lifetime", early_bird_limit: "10", early_bird_ends_at: "2020-01-01T00:00:00Z" } },
    ]);
    const byId = (id: string) => allPlans.find((plan) => plan.id === id)!;
    const claims = { "exam:jlpt": 100, "exam:toeic": 3 } as const;

    expect(earlyBirdClosed(byId("price_jlpt_early"), claims)).toBe(true);
    expect(earlyBirdClosed(byId("price_toeic_early"), claims)).toBe(false);
    expect(byId("price_bundle").earlyBirdLimit).toBeNull();
    expect(byId("price_bundle").earlyBirdEndsAt).toBeNull();
    expect(earlyBirdClosed(byId("price_bundle"), { all: 500 })).toBe(false);
    expect(earlyBirdScopes(allPlans)).toEqual(["exam:jlpt", "exam:toeic"]);
  });

  it("closes the early-bird price at its deadline even when spots remain", () => {
    const allPlans = parseStripePrices([
      { id: "price_early", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime", early_bird_limit: "100", early_bird_ends_at: "2027-04-07T17:00:00+09:00" } },
      { id: "price_regular", active: true, unit_amount: 11900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
      { id: "price_bad_date", active: true, unit_amount: 6900, currency: "jpy", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime", early_bird_ends_at: "next spring" } },
    ]);
    const early = allPlans.find((plan) => plan.id === "price_early")!;
    const beforeDeadline = new Date("2027-04-07T07:59:59Z");
    const atDeadline = new Date("2027-04-07T08:00:00Z");

    expect(early.earlyBirdEndsAt).toBe("2027-04-07T08:00:00.000Z");
    expect(allPlans.find((plan) => plan.id === "price_bad_date")!.earlyBirdEndsAt).toBeNull();
    expect(earlyBirdClosed(early, {}, beforeDeadline)).toBe(false);
    expect(earlyBirdClosed(early, {}, atDeadline)).toBe(true);
    expect(selectPlansForLocale(allPlans, "en", {}, beforeDeadline).map((p) => p.id)).toEqual(["price_early"]);
    expect(selectPlansForLocale(allPlans, "en", {}, atDeadline).map((p) => p.id)).toEqual(["price_regular"]);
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
    expect(previewPlansForLocale("ja").map((p) => [p.currency, p.amount, p.tier])).toEqual([["jpy", 2900, "cycle"]]);
    expect(previewPlansForLocale("zh").map((p) => [p.currency, p.amount, p.tier])).toEqual([["cny", 12800, "cycle"]]);
    expect(previewPlansForLocale("vi").map((p) => [p.currency, p.amount, p.tier])).toEqual([["vnd", 349000, "cycle"]]);
    expect(previewPlansForLocale("en").every((p) => p.compareAtAmount === null && p.earlyBirdLimit === null)).toBe(true);
  });

  it("parses fixed-term one-time cycle and duration_months metadata and sorts cycle first", () => {
    const plans = parseStripePrices([
      {
        id: "price_cycle",
        active: true,
        unit_amount: 1900,
        currency: "usd",
        type: "one_time",
        metadata: { scope: "exam:jlpt", plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" },
      },
      {
        id: "price_12m",
        active: true,
        unit_amount: 2900,
        currency: "usd",
        type: "one_time",
        metadata: { scope: "exam:jlpt", plan: "annual", duration_months: "12" },
      },
      {
        id: "price_bad_months",
        active: true,
        unit_amount: 3900,
        currency: "usd",
        type: "one_time",
        metadata: { scope: "exam:jlpt", plan: "lifetime", duration_months: "999" },
      },
    ]);
    expect(plans.map((p) => [p.id, p.tier, p.expiresAt, p.durationMonths])).toEqual([
      ["price_cycle", "cycle", "2027-07-31T14:59:59.000Z", null],
      ["price_12m", "annual", null, 12],
    ]);
  });

  const oneTime = (id: string, metadata: Record<string, string>): RawStripePrice => ({
    id,
    active: true,
    unit_amount: 2900,
    currency: "usd",
    type: "one_time",
    metadata: { scope: "exam:jlpt", ...metadata },
  });
  const soldIds = (...prices: RawStripePrice[]) => parseStripePrices(prices).map((plan) => plan.id);

  it("drops one-time prices whose term metadata does not parse instead of selling them as permanent", () => {
    expect(
      soldIds(
        oneTime("price_date_only", { plan: "lifetime", expires_at: "2027-07-31" }),
        oneTime("price_empty_expiry", { plan: "lifetime", expires_at: "" }),
        oneTime("price_long_term", { plan: "lifetime", duration_months: "999" }),
        oneTime("price_word_term", { plan: "annual", duration_months: "twelve" }),
        oneTime("price_valid_term_bad_expiry", { plan: "lifetime", duration_months: "24", expires_at: "2027-07-31" }),
        oneTime("price_valid_expiry_bad_term", { plan: "cycle", duration_months: "0", expires_at: "2027-07-31T23:59:59+09:00" }),
      ),
    ).toEqual([]);
  });

  it("drops recurring prices whose charge interval is not the advertised month or year", () => {
    expect(
      soldIds(
        { ...oneTime("price_weekly", { plan: "monthly" }), type: "recurring", recurring: { interval: "week" } },
        { ...oneTime("price_quarterly", { plan: "monthly" }), type: "recurring", recurring: { interval: "month", interval_count: 3 } },
        { ...oneTime("price_daily", { plan: "annual" }), type: "recurring", recurring: { interval: "day" } },
        { ...oneTime("price_two_years", { plan: "annual" }), type: "recurring", recurring: { interval: "year", interval_count: 2 } },
      ),
    ).toEqual([]);
  });

  it("ignores recurring prices with null or missing recurring data in pricing preview", () => {
    const plans = parseStripePrices([
      { ...oneTime("price_null_recurring", { plan: "monthly" }), type: "recurring", recurring: null },
      { ...oneTime("price_missing_recurring", { plan: "annual" }), type: "recurring" },
    ]);
    expect(selectPricingView(plans, "en", "jlpt", {}, new Date("2027-01-01T00:00:00Z"))).toMatchObject({
      live: false,
      active: { plans: [{ priceId: null, tier: "cycle" }] },
    });
  });

  it("rejects recurring tiers that disagree with the billing interval", () => {
    expect(soldIds(
      { ...oneTime("price_month_as_annual", { plan: "annual" }), type: "recurring", recurring: { interval: "month" } },
      { ...oneTime("price_year_as_monthly", { plan: "monthly" }), type: "recurring", recurring: { interval: "year" } },
    )).toEqual([]);
  });

  it("drops cycle prices without a valid expiry", () => {
    expect(
      soldIds(
        oneTime("price_cycle_no_term", { plan: "cycle" }),
        oneTime("price_cycle_date_only", { plan: "cycle", expires_at: "2027-07-31" }),
        oneTime("price_cycle_months", { plan: "cycle", duration_months: "7" }),
        { ...oneTime("price_cycle_recurring", { plan: "cycle" }), type: "recurring", recurring: { interval: "month" } },
      ),
    ).toEqual([]);
  });

  it("keeps one-time prices without term metadata permanent", () => {
    const plans = parseStripePrices([oneTime("price_plain", {}), oneTime("price_lifetime", { plan: "lifetime" })]);
    expect(plans.map((plan) => [plan.id, plan.expiresAt, plan.durationMonths, planCopyKey(plan)])).toEqual([
      ["price_plain", null, null, "permanent"],
      ["price_lifetime", null, null, "permanent"],
    ]);
  });

  it("drops one-time prices whose tier copy would misstate the real term", () => {
    expect(
      soldIds(
        oneTime("price_monthly", { plan: "monthly" }),
        oneTime("price_monthly_1m", { plan: "monthly", duration_months: "1" }),
        oneTime("price_annual_6m", { plan: "annual", duration_months: "6" }),
        oneTime("price_annual_fixed", { plan: "annual", expires_at: "2027-12-31T23:59:59+09:00" }),
        oneTime("price_annual_both", { plan: "annual", duration_months: "12", expires_at: "2027-07-31T23:59:59+09:00" }),
        oneTime("price_lifetime_12m", { plan: "lifetime", duration_months: "12" }),
        oneTime("price_untiered_12m", { duration_months: "12" }),
        oneTime("price_cycle_december", { plan: "cycle", expires_at: "2027-12-31T23:59:59+09:00" }),
        oneTime("price_cycle_mid_july", { plan: "cycle", expires_at: "2027-07-15T23:59:59+09:00" }),
        oneTime("price_cycle_august_jst", { plan: "cycle", expires_at: "2027-07-31T15:00:00Z" }),
      ),
    ).toEqual([]);
    expect(
      soldIds(
        oneTime("price_cycle", { plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" }),
        oneTime("price_annual", { plan: "annual", duration_months: "12" }),
        oneTime("price_full", { plan: "lifetime", duration_months: "24" }),
      ),
    ).toEqual(["price_cycle", "price_annual", "price_full"]);
  });

  it("stops listing a fixed-expiry pass once it expires", () => {
    const plans = parseStripePrices([
      oneTime("price_cycle", { plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" }),
      oneTime("price_annual", { plan: "annual", duration_months: "12" }),
    ]);
    const listedAt = (now: string) => selectPlansForLocale(plans, "en", {}, new Date(now)).map((plan) => plan.id);
    expect(listedAt("2027-07-31T14:59:58Z")).toEqual(["price_cycle", "price_annual"]);
    expect(listedAt("2027-07-31T14:59:59Z")).toEqual(["price_annual"]);
  });

  it("does not preview an expired pass", () => {
    const preview = selectPricingView(null, "en", "jlpt", {}, new Date("2027-08-01T00:00:00Z"));
    expect(preview.active.plans).toEqual([]);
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

  it("groups plans by pass so one exam's prices never fill another exam's tiers", () => {
    const allPlans = parseStripePrices([
      { id: "price_jlpt_m", active: true, unit_amount: 799, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } },
      { id: "price_jlpt_life", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
      { id: "price_toeic_m", active: true, unit_amount: 499, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:toeic" } },
      { id: "price_itpass_m", active: true, unit_amount: 499, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:itpassport" } },
      { id: "price_bundle_y", active: true, unit_amount: 9900, currency: "usd", type: "recurring", recurring: { interval: "year" }, metadata: { scope: "all" } },
      { id: "price_level", active: true, unit_amount: 1999, currency: "usd", type: "one_time", metadata: { scope: "level:n3" } },
    ]);

    const groups = groupPlansForLocale(allPlans, "en");

    expect(groups.map((group) => [group.key, group.plans.map((plan) => plan.id)])).toEqual([
      ["jlpt", ["price_jlpt_m", "price_jlpt_life"]],
      ["toeic", ["price_toeic_m"]],
      ["all", ["price_bundle_y"]],
    ]);
  });

  it("only sells passes for live exams", () => {
    expect(scopeOnSale("exam:jlpt")).toBe(true);
    expect(scopeOnSale("exam:toeic")).toBe(true);
    expect(scopeOnSale("exam:itpassport")).toBe(false);
    expect(scopeOnSale("level:n3")).toBe(true);
    expect(scopeOnSale("all")).toBe(true);
  });

  it("maps pass keys and scopes both ways", () => {
    expect(scopeOfPassKey("eiken")).toBe("exam:eiken");
    expect(scopeOfPassKey("all")).toBe("all");
    expect(scopeOfPassKey("bogus")).toBeNull();
    expect(scopeOfPassKey(["jlpt"])).toBeNull();
    expect(passKeyOfScope("exam:itpassport")).toBe("itpassport");
    expect(passKeyOfScope("level:n3")).toBeNull();
  });
});

describe("pricing tabs", () => {
  const launchStatus = EXAMS.toeic.status;
  afterEach(() => {
    EXAMS.toeic.status = launchStatus;
  });

  const jlptPrices = [
    { id: "price_jlpt_m", active: true, unit_amount: 799, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } },
    { id: "price_jlpt_life", active: true, unit_amount: 5900, currency: "usd", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
  ] as const;
  const toeicPrices = [
    { id: "price_toeic_m", active: true, unit_amount: 999, currency: "usd", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:toeic" } },
    { id: "price_toeic_y", active: true, unit_amount: 6900, currency: "usd", type: "recurring", recurring: { interval: "year" }, metadata: { scope: "exam:toeic" } },
  ] as const;
  const tabKeys = (view: ReturnType<typeof selectPricingView>) => view.tabs.map((tab) => tab.key);

  it("shows only JLPT while TOEIC is not live, even when Stripe already has TOEIC prices", () => {
    EXAMS.toeic.status = "coming_soon";
    const view = selectPricingView(parseStripePrices([...jlptPrices, ...toeicPrices]), "en", "toeic");

    expect(tabKeys(view)).toEqual(["jlpt"]);
    expect(view.active.key).toBe("jlpt");
    expect(view.active.plans.map((plan) => plan.id)).toEqual(["price_jlpt_m", "price_jlpt_life"]);
  });

  it("adds a TOEIC tab next to JLPT once TOEIC is live and has prices", () => {
    EXAMS.toeic.status = "live";
    const plans = parseStripePrices([...jlptPrices, ...toeicPrices]);

    expect(tabKeys(selectPricingView(plans, "en", undefined))).toEqual(["jlpt", "toeic"]);
    expect(selectPricingView(plans, "en", undefined).active.key).toBe("jlpt");

    const toeic = selectPricingView(plans, "en", "toeic").active;
    expect(toeic.scope).toBe("exam:toeic");
    expect(toeic.plans.map((plan) => plan.id)).toEqual(["price_toeic_m", "price_toeic_y"]);
  });

  it("keeps TOEIC hidden while it is live but Stripe has no TOEIC price", () => {
    EXAMS.toeic.status = "live";
    const view = selectPricingView(parseStripePrices([...jlptPrices]), "en", "toeic");

    expect(tabKeys(view)).toEqual(["jlpt"]);
    expect(view.active.key).toBe("jlpt");
  });

  it("never previews a TOEIC price when Stripe is unavailable", () => {
    EXAMS.toeic.status = "live";
    const view = selectPricingView(null, "en", "toeic");

    expect(view.live).toBe(false);
    expect(tabKeys(view)).toEqual(["jlpt"]);
    expect(view.active.plans.every((plan) => plan.scope === "exam:jlpt" && plan.priceId === null)).toBe(true);
  });

  it("falls back to the first tab for unknown or unsellable pass requests", () => {
    EXAMS.toeic.status = "live";
    const plans = parseStripePrices([...jlptPrices, ...toeicPrices]);

    expect(selectPricingView(plans, "en", "eiken").active.key).toBe("jlpt");
    expect(selectPricingView(plans, "en", "bogus").active.key).toBe("jlpt");
    expect(selectPricingView(plans, "en", ["toeic"]).active.key).toBe("jlpt");
  });
});
