import { examOfScope, parseScope, type Scope } from "@/domain/access";
import { EXAM_IDS, EXAMS, parseExamId } from "@/domain/exams";
import { jstDateIso } from "@/domain/jlptSchedule";

export type PlanTier = "cycle" | "monthly" | "annual" | "lifetime";

export type PlanCopyKey = PlanTier | "annualSubscription" | "permanent";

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
  expiresAt: string | null;
  durationMonths: number | null;
  earlyBirdLimit: number | null;
  earlyBirdEndsAt: string | null;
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
  cycle: 0,
  monthly: 1,
  annual: 2,
  lifetime: 3,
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

const JULY_2027_PASS_EXPIRES_AT = "2027-07-31T14:59:59.000Z";
const JULY_2027_PASS_LAST_DATE = "2027-07-31";

const FIXED_TERM_COPY_MONTHS = { annual: 12, lifetime: 24 } as const;

const PREVIEW_CATALOG: Record<
  SupportedCurrency,
  { cycle: number; annual: number; lifetime: number }
> = {
  usd: { cycle: 1900, annual: 2900, lifetime: 3900 },
  jpy: { cycle: 2900, annual: 4400, lifetime: 5900 },
  cny: { cycle: 12800, annual: 19800, lifetime: 26800 },
  vnd: { cycle: 349000, annual: 549000, lifetime: 749000 },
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
      id: `preview-${currency}-cycle`,
      priceId: null,
      tier: "cycle",
      scope: "exam:jlpt",
      mode: "payment",
      amount: amounts.cycle,
      compareAtAmount: null,
      currency,
      interval: null,
      expiresAt: JULY_2027_PASS_EXPIRES_AT,
      durationMonths: null,
      earlyBirdLimit: null,
      earlyBirdEndsAt: null,
    },
    {
      id: `preview-${currency}-annual`,
      priceId: null,
      tier: "annual",
      scope: "exam:jlpt",
      mode: "payment",
      amount: amounts.annual,
      compareAtAmount: null,
      currency,
      interval: null,
      expiresAt: null,
      durationMonths: 12,
      earlyBirdLimit: null,
      earlyBirdEndsAt: null,
    },
    {
      id: `preview-${currency}-lifetime`,
      priceId: null,
      tier: "lifetime",
      scope: "exam:jlpt",
      mode: "payment",
      amount: amounts.lifetime,
      compareAtAmount: null,
      currency,
      interval: null,
      expiresAt: null,
      durationMonths: 24,
      earlyBirdLimit: null,
      earlyBirdEndsAt: null,
    },
  ];
}

export const PREVIEW_PLANS: readonly DisplayPlan[] = previewPlansForLocale("en");

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^[1-9][0-9]*$/.test(raw.trim())) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseInstant(raw: string | undefined): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(raw.trim())) return null;
  const parsed = Date.parse(raw.trim());
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function resolveTier(price: RawStripePrice): PlanTier | null {
  const explicit = price.metadata?.plan;
  if (explicit === "cycle" || explicit === "monthly" || explicit === "annual" || explicit === "lifetime") return explicit;
  if (price.type === "one_time") return "lifetime";
  if (price.recurring?.interval === "year") return "annual";
  if (price.recurring?.interval === "month") return "monthly";
  return null;
}

export function planCopyKey(plan: Pick<DisplayPlan, "tier" | "mode" | "interval" | "expiresAt" | "durationMonths">): PlanCopyKey | null {
  if (plan.tier === "cycle") {
    return plan.expiresAt !== null && jstDateIso(Date.parse(plan.expiresAt)) === JULY_2027_PASS_LAST_DATE ? "cycle" : null;
  }
  if (plan.mode === "subscription") return plan.interval === "year" ? "annualSubscription" : "monthly";
  if (plan.tier === "monthly" || plan.expiresAt !== null) return null;
  if (plan.durationMonths === null) return "permanent";
  return plan.durationMonths === FIXED_TERM_COPY_MONTHS[plan.tier] ? plan.tier : null;
}

function parseDurationMonths(raw: string | undefined): number | null {
  const parsed = parsePositiveInt(raw);
  return parsed !== null && parsed <= 60 ? parsed : null;
}

function parseOneTimeTerm(metadata: RawStripePrice["metadata"]): Pick<DisplayPlan, "expiresAt" | "durationMonths"> | null {
  const expiresAt = parseInstant(metadata?.expires_at);
  const durationMonths = parseDurationMonths(metadata?.duration_months);
  if (metadata?.expires_at !== undefined && expiresAt === null) return null;
  if (metadata?.duration_months !== undefined && durationMonths === null) return null;
  return { expiresAt, durationMonths };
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
    const examPass = scope.startsWith("exam:");
    const interval =
      mode === "subscription"
        ? price.recurring?.interval === "year"
          ? "year"
          : "month"
        : null;
    const oneTimeTerm = mode === "payment" ? parseOneTimeTerm(price.metadata) : { expiresAt: null, durationMonths: null };
    if (!oneTimeTerm) continue;
    const plan: DisplayPlan = {
      id: price.id,
      priceId: price.id,
      tier,
      scope,
      mode,
      amount: price.unit_amount,
      compareAtAmount: parsePositiveInt(price.metadata?.compare_at_amount),
      currency: price.currency.toLowerCase(),
      interval,
      ...oneTimeTerm,
      earlyBirdLimit: examPass ? parsePositiveInt(price.metadata?.early_bird_limit) : null,
      earlyBirdEndsAt: examPass ? parseInstant(price.metadata?.early_bird_ends_at) : null,
    };
    if (planCopyKey(plan) !== null) plans.push(plan);
  }
  return plans.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.amount - b.amount);
}

export type LifetimeClaims = Readonly<Partial<Record<Scope, number>>>;

export function lifetimeClaimsFor(plan: DisplayPlan, claims: LifetimeClaims): number {
  return claims[plan.scope] ?? 0;
}

export function earlyBirdScopes(plans: readonly DisplayPlan[]): Scope[] {
  return [...new Set(plans.filter(isEarlyBirdPlan).map((plan) => plan.scope))];
}

export function isEarlyBirdPlan(plan: DisplayPlan): boolean {
  return plan.earlyBirdLimit !== null || plan.earlyBirdEndsAt !== null;
}

export function earlyBirdClosed(plan: DisplayPlan, claims: LifetimeClaims, now: Date = new Date()): boolean {
  if (plan.earlyBirdLimit !== null && lifetimeClaimsFor(plan, claims) >= plan.earlyBirdLimit) return true;
  return plan.earlyBirdEndsAt !== null && now.getTime() >= Date.parse(plan.earlyBirdEndsAt);
}

export function planExpired(plan: Pick<DisplayPlan, "expiresAt">, now: Date = new Date()): boolean {
  return plan.expiresAt !== null && now.getTime() >= Date.parse(plan.expiresAt);
}

export function selectPlansForLocale(
  allPlans: readonly DisplayPlan[],
  locale: string,
  claims: LifetimeClaims = {},
  now: Date = new Date(),
): DisplayPlan[] {
  const plans = allPlans.filter((plan) => !planExpired(plan, now) && !earlyBirdClosed(plan, claims, now));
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

export type PassKey = (typeof EXAM_IDS)[number] | "all";

export type PlanGroup = { scope: Scope; key: PassKey; plans: DisplayPlan[] };

export function passKeyOfScope(scope: Scope): PassKey | null {
  if (scope === "all") return "all";
  return scope.startsWith("exam:") ? examOfScope(scope) : null;
}

export function scopeOfPassKey(raw: unknown): Scope | null {
  if (raw === "all") return "all";
  return typeof raw === "string" && parseExamId(raw) ? (`exam:${raw}` as Scope) : null;
}

export function scopeOnSale(scope: Scope): boolean {
  const exam = examOfScope(scope);
  return exam === null ? scope === "all" : EXAMS[exam].status === "live";
}

const PASS_ORDER: readonly PassKey[] = [...EXAM_IDS, "all"];

export function groupPlansForLocale(
  allPlans: readonly DisplayPlan[],
  locale: string,
  claims: LifetimeClaims = {},
  now: Date = new Date(),
): PlanGroup[] {
  const groups: PlanGroup[] = [];
  for (const key of PASS_ORDER) {
    const scope = scopeOfPassKey(key);
    if (!scope || !scopeOnSale(scope)) continue;
    const plans = selectPlansForLocale(
      allPlans.filter((plan) => plan.scope === scope),
      locale,
      claims,
      now,
    );
    if (plans.length > 0) groups.push({ scope, key, plans });
  }
  return groups;
}

export type PricingView = { live: boolean; tabs: PlanGroup[]; active: PlanGroup };

export function selectPricingView(
  stripePlans: readonly DisplayPlan[] | null,
  locale: string,
  requestedPass: unknown,
  claims: LifetimeClaims = {},
  now: Date = new Date(),
): PricingView {
  const liveTabs = groupPlansForLocale(stripePlans ?? [], locale, claims, now);
  const live = liveTabs.length > 0;
  const tabs: PlanGroup[] = live
    ? liveTabs
    : [{ scope: "exam:jlpt", key: "jlpt", plans: previewPlansForLocale(locale).filter((plan) => !planExpired(plan, now)) }];
  const requestedScope = scopeOfPassKey(requestedPass);
  return { live, tabs, active: tabs.find((tab) => tab.scope === requestedScope) ?? tabs[0] };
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

export function formatJstDateTime(input: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(input));
}

export function annualSavingsPercent(monthlyAmount: number, annualAmount: number): number | null {
  if (monthlyAmount <= 0 || annualAmount <= 0) return null;
  const fullYear = monthlyAmount * 12;
  if (annualAmount >= fullYear) return null;
  return Math.round(((fullYear - annualAmount) / fullYear) * 100);
}
