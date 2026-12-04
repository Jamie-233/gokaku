import { parseScope, type Scope } from "@/domain/access";

export type PlanTier = "monthly" | "annual" | "lifetime";

export type BillingMode = "subscription" | "payment";

export type DisplayPlan = {
  id: string;
  priceId: string | null;
  tier: PlanTier;
  scope: Scope;
  mode: BillingMode;
  amount: number;
  compareAtAmount: number | null;
  currency: string;
  interval: "month" | "year" | null;
  earlyBirdLimit: number | null;
};

export type RawStripePrice = {
  id: string;
  active: boolean;
  unit_amount: number | null;
  currency: string;
  type: "recurring" | "one_time";
  recurring?: { interval?: string | null } | null;
  metadata?: Record<string, string> | null;
};

const TIER_ORDER: Record<PlanTier, number> = {
  monthly: 0,
  annual: 1,
  lifetime: 2,
};

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
]);

export const PREVIEW_PLANS: readonly DisplayPlan[] = [
  {
    id: "preview-monthly",
    priceId: null,
    tier: "monthly",
    scope: "all",
    mode: "subscription",
    amount: 799,
    compareAtAmount: null,
    currency: "usd",
    interval: "month",
    earlyBirdLimit: null,
  },
  {
    id: "preview-annual",
    priceId: null,
    tier: "annual",
    scope: "all",
    mode: "subscription",
    amount: 4900,
    compareAtAmount: null,
    currency: "usd",
    interval: "year",
    earlyBirdLimit: null,
  },
  {
    id: "preview-lifetime",
    priceId: null,
    tier: "lifetime",
    scope: "all",
    mode: "payment",
    amount: 5900,
    compareAtAmount: 11900,
    currency: "usd",
    interval: null,
    earlyBirdLimit: 100,
  },
];

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^[1-9][0-9]*$/.test(raw.trim())) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function resolveTier(price: RawStripePrice): PlanTier | null {
  const explicit = price.metadata?.plan;
  if (explicit === "monthly" || explicit === "annual" || explicit === "lifetime") return explicit;
  if (price.type === "one_time") return "lifetime";
  if (price.recurring?.interval === "year") return "annual";
  if (price.recurring?.interval === "month") return "monthly";
  return null;
}

export function parseStripePrices(rawPrices: readonly RawStripePrice[]): DisplayPlan[] {
  const plans: DisplayPlan[] = [];
  for (const price of rawPrices) {
    if (!price.active || typeof price.unit_amount !== "number" || price.unit_amount <= 0) continue;
    const scope = price.metadata?.scope ? parseScope(price.metadata.scope) : null;
    if (!scope) continue;
    const tier = resolveTier(price);
    if (!tier) continue;
    const mode: BillingMode = price.type === "recurring" ? "subscription" : "payment";
    const interval =
      mode === "subscription"
        ? price.recurring?.interval === "year"
          ? "year"
          : "month"
        : null;
    plans.push({
      id: price.id,
      priceId: price.id,
      tier,
      scope,
      mode,
      amount: price.unit_amount,
      compareAtAmount: parsePositiveInt(price.metadata?.compare_at_amount),
      currency: price.currency.toLowerCase(),
      interval,
      earlyBirdLimit: parsePositiveInt(price.metadata?.early_bird_limit),
    });
  }
  return plans.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.amount - b.amount);
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  const code = currency.toLowerCase();
  const value = ZERO_DECIMAL_CURRENCIES.has(code) ? amount : amount / 100;
  const hasCents = !ZERO_DECIMAL_CURRENCIES.has(code) && amount % 100 !== 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code.toUpperCase(),
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(value);
}

export function formatJstDate(input: string | Date, locale: string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function annualSavingsPercent(monthlyAmount: number, annualAmount: number): number | null {
  if (monthlyAmount <= 0 || annualAmount <= 0) return null;
  const fullYear = monthlyAmount * 12;
  if (annualAmount >= fullYear) return null;
  return Math.round(((fullYear - annualAmount) / fullYear) * 100);
}
