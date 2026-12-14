"use client";

import { Check, Crown, Flame, Sparkles } from "lucide-react";
import { useLocale, useTranslations, type Locale } from "next-intl";
import { useState, useTransition } from "react";
import { track } from "@/analytics/client";
import { openBillingPortal, startCheckout } from "@/billing/actions";
import {
  annualSavingsPercent,
  formatJstDateTime,
  formatMoney,
  lifetimeClaimsFor,
  type DisplayPlan,
  type LifetimeClaims,
  type PassKey,
  type PlanTier,
} from "@/billing/plans";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/seo/site";

export type MembershipSummary =
  | { kind: "none" }
  | { kind: "lifetime"; hasCustomer: boolean }
  | { kind: "subscription"; expiresAt: string; hasCustomer: boolean };

const FREE_ITEMS = ["freeItem1", "freeItem2", "freeItem3", "freeItem4"] as const;

type PricingGridProps = {
  passKey: PassKey;
  passKeys: readonly PassKey[];
  plans: readonly DisplayPlan[];
  live: boolean;
  signedIn: boolean;
  membership: MembershipSummary;
  lifetimeClaims: LifetimeClaims;
  checkoutStatus: "success" | "canceled" | null;
  selectedPlan?: PlanTier | null;
  catalogStats?: { questions: number; vocab: number; grammar: number };
};

function planCopy(
  t: ReturnType<typeof useTranslations<"pricing">>,
  passKey: PassKey,
  tier: PlanTier,
): { tagline: string; features: string[] } {
  const pass = (
    key:
      | "monthlyFeature1"
      | "monthlyFeature2"
      | "annualTagline"
      | "annualFeature3"
      | "lifetimeTagline"
      | "lifetimeFeature1"
      | "lifetimeFeature3",
  ) =>
    t(`passes.${passKey}.${key}`);
  if (tier === "monthly") {
    return {
      tagline: t("plans.monthly.tagline"),
      features: [pass("monthlyFeature1"), pass("monthlyFeature2"), t("plans.monthly.feature3")],
    };
  }
  if (tier === "annual") {
    return {
      tagline: pass("annualTagline"),
      features: [t("plans.annual.feature1"), t("plans.annual.feature2"), pass("annualFeature3")],
    };
  }
  return {
    tagline: pass("lifetimeTagline"),
    features: [pass("lifetimeFeature1"), t("plans.lifetime.feature2"), pass("lifetimeFeature3")],
  };
}

export function PricingGrid({
  passKey,
  passKeys,
  plans,
  live,
  signedIn,
  membership,
  lifetimeClaims,
  checkoutStatus,
  selectedPlan = null,
  catalogStats,
}: PricingGridProps) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<"checkoutError" | "earlyBirdClosed" | null>(null);
  const [isPending, startTransition] = useTransition();

  const monthlyPlan = plans.find((plan) => plan.tier === "monthly");

  const launchCheckout = (priceId: string) => {
    setError(null);
    setPendingId(priceId);
    startTransition(async () => {
      const result = await startCheckout(priceId, locale);
      if (result.ok) {
        window.location.assign(result.url);
        return;
      }
      setPendingId(null);
      setError(result.reason === "earlyBirdClosed" ? "earlyBirdClosed" : "checkoutError");
    });
  };

  const launchPortal = () => {
    setError(null);
    setPendingId("portal");
    startTransition(async () => {
      const result = await openBillingPortal(locale);
      if (result.ok) {
        window.location.assign(result.url);
        return;
      }
      setPendingId(null);
      setError("checkoutError");
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <header className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3.5 py-1 text-sm font-bold text-[var(--highlight-text)]">
          <Crown className="size-4" aria-hidden />
          {t(`passes.${passKey}.eyebrow`)}
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t(`passes.${passKey}.title`)}</h1>
        <p className="text-base text-[var(--text-secondary)] sm:text-lg">{t(`passes.${passKey}.description`)}</p>
        {catalogStats && (catalogStats.questions > 0 || catalogStats.vocab > 0 || catalogStats.grammar > 0) && (
          <p className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-1.5 text-xs font-bold tabular-nums text-[var(--text-secondary)]">
            {t("catalogSummary", catalogStats)}
          </p>
        )}
      </header>

      {passKeys.length > 1 && (
        <nav aria-label={t("passTabsLabel")} className="mx-auto flex max-w-full flex-wrap justify-center gap-2">
          {passKeys.map((key) => (
            <Link
              key={key}
              href={`/pricing?exam=${key}`}
              aria-current={key === passKey ? "page" : undefined}
              className={`pressable flex h-11 items-center rounded-full border px-4 text-sm font-bold ${
                key === passKey
                  ? "border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {t(`passes.${key}.tab`)}
            </Link>
          ))}
        </nav>
      )}

      {checkoutStatus === "success" && (
        <p
          role="status"
          className="mx-auto max-w-xl rounded-2xl border border-success-500/40 bg-success-500/15 px-5 py-3 text-center text-sm font-bold text-success-600 dark:text-success-500"
        >
          {t("checkoutSuccess")}
        </p>
      )}
      {checkoutStatus === "canceled" && (
        <p
          role="status"
          className="mx-auto max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-3 text-center text-sm font-semibold text-[var(--text-secondary)]"
        >
          {t("checkoutCanceled")}
        </p>
      )}
      {signedIn && selectedPlan && (
        <p
          role="status"
          className="mx-auto max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-5 py-3 text-center text-sm font-bold text-[var(--highlight-text)]"
        >
          {t("selectedPlanHint")}
        </p>
      )}
      {!live && (
        <p className="mx-auto max-w-xl rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-3 text-center text-sm font-semibold text-[var(--text-secondary)]">
          {t("previewNotice")}
        </p>
      )}
      {error && (
        <p role="alert" className="mx-auto max-w-xl rounded-2xl border border-danger-500/40 bg-danger-500/15 px-5 py-3 text-center text-sm font-semibold text-[var(--text-danger)]">
          {t(error)}
        </p>
      )}

      <section className="card mx-auto flex w-full max-w-3xl flex-col gap-3 p-5">
        <h2 className="text-lg font-extrabold tracking-tight">{t("freeTitle")}</h2>
        <ul className="grid gap-2.5 text-sm text-[var(--text-secondary)] sm:grid-cols-2">
          {FREE_ITEMS.map((key) => (
            <li key={key} className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-500/15 text-success-600 dark:text-success-500">
                <Check className="size-3.5" strokeWidth={3} aria-hidden />
              </span>
              <span>{t(`passes.${passKey}.${key}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-5 md:grid-cols-3 md:items-stretch">
        {plans.map((plan) => {
          const isAnnual = plan.tier === "annual";
          const isLifetime = plan.tier === "lifetime";
          const savings =
            isAnnual && monthlyPlan && monthlyPlan.currency === plan.currency
              ? annualSavingsPercent(monthlyPlan.amount, plan.amount)
              : null;
          const perMonthApprox = isAnnual
            ? formatMoney(Math.round(plan.amount / 12), plan.currency, locale)
            : null;
          const { tagline, features } = planCopy(t, passKey, plan.tier);
          const isCurrentLifetime = membership.kind === "lifetime";
          const isCurrentSubscription = membership.kind === "subscription" && plan.mode === "subscription";
          const isSelected = selectedPlan === plan.tier;

          return (
            <section
              key={plan.id}
              className={`card relative flex flex-col gap-5 p-6 ${isSelected ? "ring-2 ring-brand-500" : isAnnual ? "ring-2 ring-brand-500/40" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight">{t(`plans.${plan.tier}.name`)}</h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">{tagline}</p>
                </div>
                {isAnnual && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-2.5 py-1 text-xs font-extrabold text-[var(--highlight-text)]">
                    <Flame className="size-3.5" aria-hidden />
                    {t("badgePopular")}
                  </span>
                )}
                {isLifetime && plan.compareAtAmount && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-2.5 py-1 text-xs font-extrabold text-white">
                    <Sparkles className="size-3.5" aria-hidden />
                    {t("badgeEarlyBird")}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  {plan.compareAtAmount && plan.compareAtAmount > plan.amount && (
                    <span className="text-lg font-bold text-[var(--text-muted)] line-through tabular-nums">
                      {formatMoney(plan.compareAtAmount, plan.currency, locale)}
                    </span>
                  )}
                  <span className="font-[family-name:var(--font-heading)] text-3xl font-extrabold tabular-nums sm:text-4xl">
                    {formatMoney(plan.amount, plan.currency, locale)}
                  </span>
                  <span className="text-sm font-semibold text-[var(--text-muted)]">
                    {plan.interval === "month"
                      ? t("perMonth")
                      : plan.interval === "year"
                        ? t("perYear")
                        : t("oneTime")}
                  </span>
                </div>
                {perMonthApprox && (
                  <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                    <span>{t("approxPerMonth", { price: perMonthApprox })}</span>
                    {savings && (
                      <span className="rounded-md border border-[var(--border-strong)] bg-success-500/15 px-1.5 py-0.5 font-bold text-success-600 dark:text-success-500">
                        {t("savePercent", { percent: savings })}
                      </span>
                    )}
                  </p>
                )}
                {isLifetime && plan.earlyBirdLimit && (
                  <p className="text-xs font-bold text-brand-500">
                    {t("earlyBirdRemaining", {
                      claimed: Math.min(lifetimeClaimsFor(plan, lifetimeClaims), plan.earlyBirdLimit),
                      limit: plan.earlyBirdLimit,
                    })}
                  </p>
                )}
                {isLifetime && plan.earlyBirdEndsAt && (
                  <p className="text-xs font-bold text-brand-500">
                    {t("earlyBirdEndsAt", { deadline: formatJstDateTime(plan.earlyBirdEndsAt, locale) })}
                  </p>
                )}
              </div>

              <ul className="flex flex-1 flex-col gap-2.5 text-sm text-[var(--text-secondary)]">
                {features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-500/15 text-success-600 dark:text-success-500">
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-2">
                {isCurrentLifetime ? (
                  <div className="flex h-13 w-full items-center justify-center rounded-2xl border border-success-500/40 bg-success-500/15 font-bold text-success-600 dark:text-success-500">
                    {t("ctaActive")}
                  </div>
                ) : isCurrentSubscription && membership.hasCustomer ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={launchPortal}
                    className="pressable pop flex h-13 w-full items-center justify-center rounded-2xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] disabled:opacity-60"
                  >
                    {t("ctaManage")}
                  </button>
                ) : !live || !plan.priceId ? (
                  <button
                    type="button"
                    disabled
                    className="flex h-13 w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold text-[var(--text-muted)] opacity-75"
                  >
                    {isLifetime ? t("ctaLifetime") : t("ctaSubscribe")}
                  </button>
                ) : !signedIn ? (
                  <Link
                    href={`/login?next=${encodeURIComponent(`${localizedPath(locale as Locale, "/pricing")}?exam=${passKey}&plan=${plan.tier}`)}`}
                    onClick={() => track("checkout_clicked", { exam: passKey, plan: plan.tier, signed_in: false })}
                    className={`pressable pop flex h-13 w-full items-center justify-center rounded-2xl font-bold ${
                      isAnnual || isLifetime
                        ? "bg-brand-500 text-white"
                        : "bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--highlight-bg)]"
                    }`}
                  >
                    {t("ctaSignIn")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      track("checkout_clicked", { exam: passKey, plan: plan.tier, signed_in: true });
                      launchCheckout(plan.priceId!);
                    }}
                    className={`pressable pop flex h-13 w-full items-center justify-center rounded-2xl font-bold disabled:opacity-60 ${
                      isAnnual || isLifetime
                        ? "bg-brand-500 text-white"
                        : "bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--highlight-bg)]"
                    }`}
                  >
                    {pendingId === plan.priceId
                      ? "…"
                      : isLifetime
                        ? t("ctaLifetime")
                        : t("ctaSubscribe")}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <p className="mx-auto max-w-2xl text-center text-xs leading-relaxed text-[var(--text-muted)]">
        {t("note")}
      </p>
    </div>
  );
}
