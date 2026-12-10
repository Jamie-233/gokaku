import { parseScope, type Scope } from "@/domain/access";

export type PlanTier = "monthly" | "annual" | "lifetime";

export type BillingMode = "subscription" | "payment";

export type SupportedCurrency = "usd" | "jpy" | "cny" | "vnd";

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

const LOCALE_CURRENCY: Record<string, SupportedCurrency> = {
  en: "usd",
  ja: "jpy",
  zh: "cny",
  vi: "vnd",
};

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
]);

const PREVIEW_CATALOG: Record<
  SupportedCurrency,
  { monthly: number; annual: number; lifetime: number; lifetimeCompareAt: number }
> = {
  usd: { monthly: 799, annual: 4900, lifetime: 5900, lifetimeCompareAt: 11900 },
  jpy: { monthly: 1200, annual: 7400, lifetime: 8800, lifetimeCompareAt: 17800 },
  cny: { monthly: 5800, annual: 34800, lifetime: 42800, lifetimeCompareAt: 85800 },
  vnd: { monthly: 199000, annual: 1199000, lifetime: 1490000, lifetimeCompareAt: 2990000 },
};

export function currencyForLocale(locale: string): SupportedCurrency {
  const base = locale.toLowerCase().split("-")[0] ?? "en";
  return LOCALE_CURRENCY[base] ?? "usd";
}

export function previewPlansForLocale(locale: string): DisplayPlan[] {
  const currency = currencyForLocale(locale);
  const amounts = PREVIEW_CATALOG[currency];
  return [
    {
      id: `preview-${currency}-monthly`,
      priceId: null,
      tier: "monthly",
      scope: "exam:jlpt",
      mode: "subscription",
      amount: amounts.monthly,
      compareAtAmount: null,
      currency,
      interval: "month",
      earlyBirdLimit: null,
    },
    {
      id: `preview-${currency}-annual`,
      priceId: null,
      tier: "annual",
      scope: "exam:jlpt",
      mode: "subscription",
      amount: amounts.annual,
      compareAtAmount: null,
      currency,
      interval: "year",
      earlyBirdLimit: null,
    },
    {
      id: `preview-${currency}-lifetime`,
      priceId: null,
      tier: "lifetime",
      scope: "exam:jlpt",
      mode: "payment",
      amount: amounts.lifetime,
      compareAtAmount: amounts.lifetimeCompareAt,
      currency,
      interval: null,
      earlyBirdLimit: 100,
    },
  ];
}

export const PREVIEW_PLANS: readonly DisplayPlan[] = previewPlansForLocale("en");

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

export function selectPlansForLocale(plans: readonly DisplayPlan[], locale: string): DisplayPlan[] {
  const preferred = currencyForLocale(locale);
  const byCurrency = (currency: string) => plans.filter((plan) => plan.currency === currency);
  const candidates = byCurrency(preferred).length > 0
    ? byCurrency(preferred)
    : byCurrency("usd").length > 0
      ? byCurrency("usd")
      : plans.length > 0
        ? byCurrency(plans[0].currency)
        : [];
  const seen = new Set<PlanTier>();
  const picked: DisplayPlan[] = [];
  for (const plan of candidates) {
    if (seen.has(plan.tier)) continue;
    seen.add(plan.tier);
    picked.push(plan);
  }
  return picked.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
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
