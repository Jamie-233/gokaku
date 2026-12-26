"use client";

import { ArrowRight, Check, Compass, Crown, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations, type Locale } from "next-intl";
import { useState, useTransition } from "react";
import { track } from "@/analytics/client";
import { openBillingPortal, startCheckout, type CheckoutActionResult } from "@/billing/actions";
import type { CheckoutRefusal } from "@/billing/checkout";
import type { MembershipSummary } from "@/billing/membership";
import {
  annualSavingsPercent,
  formatJstDate,
  formatMoney,
  planCopyKey,
  type DisplayPlan,
  type LifetimeClaims,
  type PassKey,
  type PlanCopyKey,
  type PlanTier,
} from "@/billing/plans";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/seo/site";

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

type CheckoutError = "checkoutError" | "planUnavailable" | "earlyBirdClosed" | CheckoutRefusal;

function checkoutErrorKey(reason: Extract<CheckoutActionResult, { ok: false }>["reason"]): CheckoutError {
  if (reason === "invalidPrice") return "planUnavailable";
  return reason === "unauthenticated" || reason === "unavailable" || reason === "failed" ? "checkoutError" : reason;
}

function planCopy(
  t: ReturnType<typeof useTranslations<"pricing">>,
  passKey: PassKey,
  copyKey: PlanCopyKey,
): { tagline: string; features: string[] } {
  if (copyKey === "monthly") {
    return {
      tagline: t("plans.monthly.tagline"),
      features: [
        t(`passes.${passKey}.monthlyFeature1`),
        t(`passes.${passKey}.monthlyFeature2`),
        t("plans.monthly.feature3"),
      ],
    };
  }
  if (copyKey === "annualSubscription") {
    return {
      tagline: t(`passes.${passKey}.annualTagline`),
      features: [
        t("plans.annualSubscription.feature1"),
        t("plans.annualSubscription.feature2"),
        t(`passes.${passKey}.annualFeature3`),
      ],
    };
  }
  if (copyKey === "permanent") {
    return {
      tagline: t(`passes.${passKey}.lifetimeTagline`),
      features: [
        t(`passes.${passKey}.lifetimeFeature1`),
        t("plans.permanent.feature2"),
        t(`passes.${passKey}.lifetimeFeature3`),
      ],
    };
  }
  return {
    tagline: t(`plans.${copyKey}.tagline`),
    features: [t(`plans.${copyKey}.feature1`), t(`plans.${copyKey}.feature2`), t(`plans.${copyKey}.feature3`)],
  };
}

export function PricingGrid({
  passKey,
  passKeys,
  plans,
  live,
  signedIn,
  membership,
  checkoutStatus,
  selectedPlan = null,
  catalogStats,
}: PricingGridProps) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<CheckoutError | null>(null);
  const [voucherUrl, setVoucherUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const managesOnCard = (plan: DisplayPlan) =>
    plan.mode === "subscription" && membership.subscribed && membership.canManageSubscription;
  const showsManageAbovePlans = membership.canManageSubscription && !plans.some(managesOnCard);
  const passExpiresAt = membership.permanent ? null : membership.passExpiresAt;
  const hasAccessNow = membership.permanent || membership.subscribed || membership.passExpiresAt !== null;
  const monthlyPlan = plans.find((plan) => plan.tier === "monthly");
  const mentionsSubscriptions = membership.subscribed || plans.some((plan) => plan.mode === "subscription");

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
      setError(checkoutErrorKey(result.reason));
      setVoucherUrl(result.voucherUrl ?? null);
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
          {t(hasAccessNow ? "checkoutSuccess" : "checkoutPending")}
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
      {signedIn && plans.some((plan) => plan.tier === selectedPlan) && (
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
        <div
          role="alert"
          className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-2xl border border-danger-500/40 bg-danger-500/15 px-5 py-3 text-center text-sm font-semibold text-[var(--text-danger)]"
        >
          <p>{t(error)}</p>
          {(error === "subscriptionOpen" || error === "alreadySubscribed") && (
            <button
              type="button"
              disabled={isPending}
              onClick={launchPortal}
              className="pressable pop flex h-13 w-full items-center justify-center rounded-2xl bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)] disabled:opacity-60 sm:w-auto"
            >
              {t("ctaManage")}
            </button>
          )}
          {error === "paymentPending" && voucherUrl && (
            <a
              href={voucherUrl}
              className="pressable pop flex h-13 w-full items-center justify-center rounded-2xl bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)] sm:w-auto"
            >
              {t("ctaOpenVoucher")}
            </a>
          )}
        </div>
      )}

      <section className="card mx-auto flex w-full max-w-3xl flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight">{t("freeTitle")}</h2>
          {passKey === "jlpt" && (
            <Link
              href="/jlpt/n2/diagnostic"
              className="pressable inline-flex items-center gap-1.5 rounded-full border border-brand-500/40 bg-brand-500/10 px-3.5 py-1.5 text-xs font-extrabold text-brand-500"
            >
              <Compass className="size-3.5" aria-hidden />
              {t("tryDiagnosticCta")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>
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

      {(passExpiresAt || showsManageAbovePlans) && (
        <div className="card mx-auto flex w-full max-w-3xl flex-col items-center justify-center gap-3 p-5 text-center sm:flex-row sm:text-left">
          {passExpiresAt && (
            <p className="flex-1 text-sm text-[var(--text-secondary)]">
              <span className="block font-bold text-[var(--text-primary)]">{t("ctaActive")}</span>
              {t("validThrough", { date: formatJstDate(passExpiresAt, locale) })}
            </p>
          )}
          {showsManageAbovePlans && (
            <button
              type="button"
              disabled={isPending}
              onClick={launchPortal}
              className="pressable pop flex h-13 w-full items-center justify-center rounded-2xl bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)] disabled:opacity-60 sm:w-auto"
            >
              {t("ctaManage")}
            </button>
          )}
        </div>
      )}

      {plans.length > 0 && (
        <div
          className={
            plans.length === 1
              ? "mx-auto grid w-full max-w-xl grid-cols-1 gap-5"
              : plans.length === 2
                ? "mx-auto grid w-full max-w-3xl gap-5 md:grid-cols-2 md:items-stretch"
                : "grid gap-5 md:grid-cols-3 md:items-stretch"
          }
        >
          {plans.map((plan) => {
          const copyKey = planCopyKey(plan);
          if (!copyKey) return null;
          const isCycle = plan.tier === "cycle";
          const isAnnual = plan.tier === "annual";
          const isOneTime = plan.mode === "payment";
          const savings =
            isAnnual && plan.mode === "subscription" && monthlyPlan && monthlyPlan.currency === plan.currency
              ? annualSavingsPercent(monthlyPlan.amount, plan.amount)
              : null;
          const perMonthApprox =
            isAnnual && plan.mode === "subscription"
              ? formatMoney(Math.round(plan.amount / 12), plan.currency, locale)
              : null;
          const { tagline, features } = planCopy(t, passKey, copyKey);
          const isSelected = selectedPlan === plan.tier;
          const isPrimaryCard = isCycle || (!plans.some((item) => item.tier === "cycle") && isAnnual);

          return (
            <section
              key={plan.id}
              className={`card relative flex flex-col gap-5 p-6 ${isSelected ? "ring-2 ring-brand-500" : isPrimaryCard ? "ring-2 ring-brand-500/40" : ""}`}
            >
              <div>
                <h2 className="text-xl font-extrabold tracking-tight">{t(`plans.${copyKey}.name`)}</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{tagline}</p>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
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
                {plan.mode === "payment" && plan.expiresAt && (
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t("validThrough", { date: formatJstDate(plan.expiresAt, locale) })}
                  </p>
                )}
                {plan.mode === "payment" && !plan.expiresAt && plan.durationMonths && (
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t("validDurationMonths", { months: plan.durationMonths })}
                  </p>
                )}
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
                {managesOnCard(plan) ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={launchPortal}
                    className="pressable pop flex h-13 w-full items-center justify-center rounded-2xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] disabled:opacity-60"
                  >
                    {t("ctaManage")}
                  </button>
                ) : membership.coveredPlanIds.includes(plan.id) ? (
                  <div className="flex h-13 w-full items-center justify-center rounded-2xl border border-success-500/40 bg-success-500/15 font-bold text-success-600 dark:text-success-500">
                    {t("ctaActive")}
                  </div>
                ) : !live || !plan.priceId ? (
                  <button
                    type="button"
                    disabled
                    className="flex h-13 w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold text-[var(--text-muted)] opacity-75"
                  >
                    {isOneTime ? t("ctaOneTime") : t("ctaSubscribe")}
                  </button>
                ) : !signedIn ? (
                  <Link
                    href={`/login?next=${encodeURIComponent(`${localizedPath(locale as Locale, "/pricing")}?exam=${passKey}&plan=${plan.tier}`)}`}
                    onClick={() => track("checkout_clicked", { exam: passKey, plan: plan.tier, signed_in: false })}
                    className={`pressable pop flex h-13 w-full items-center justify-center rounded-2xl font-bold ${
                      isPrimaryCard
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
                      isPrimaryCard
                        ? "bg-brand-500 text-white"
                        : "bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--highlight-bg)]"
                    }`}
                  >
                    {pendingId === plan.priceId
                      ? "…"
                      : isOneTime
                        ? t("ctaOneTime")
                        : t("ctaSubscribe")}
                  </button>
                )}
              </div>
            </section>
          );
          })}
        </div>
      )}

      <section className="card mx-auto flex w-full max-w-3xl flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 shrink-0 text-success-600 dark:text-success-500" aria-hidden />
          <h2 className="text-base font-extrabold tracking-tight">{t("guaranteeTitle")}</h2>
        </div>
        <ul className="flex flex-col gap-2 text-sm text-[var(--text-secondary)]">
          <li className="flex items-start gap-2.5">
            <Check className="mt-1 size-4 shrink-0 text-success-600 dark:text-success-500" aria-hidden />
            <span>{t("guaranteeRefund")}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Check className="mt-1 size-4 shrink-0 text-success-600 dark:text-success-500" aria-hidden />
            <span>{t("guaranteeNoAutoRenew")}</span>
          </li>
          {mentionsSubscriptions && (
            <li className="flex items-start gap-2.5">
              <Check className="mt-1 size-4 shrink-0 text-success-600 dark:text-success-500" aria-hidden />
              <span>{t("guaranteeSubscription")}</span>
            </li>
          )}
        </ul>
      </section>

      <div className="mx-auto flex max-w-2xl flex-col items-center gap-2 text-center text-xs leading-relaxed text-[var(--text-muted)]">
        <p>{t("note")}</p>
        {mentionsSubscriptions && <p>{t("noteSubscription")}</p>}
        <Link href="/tokushoho" className="underline underline-offset-4 hover:text-[var(--text-primary)]">
          {t("tokushohoLink")}
        </Link>
      </div>
    </div>
  );
}
