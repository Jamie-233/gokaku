import { covers, type Scope } from "@/domain/access";
import { jstDateIso } from "@/domain/jlptSchedule";
import type { UserEntitlement } from "@/server/access";
import type { DisplayPlan } from "./plans";

type CurrentAccess = {
  permanent: boolean;
  passExpiresAt: string | null;
  subscribed: boolean;
  subscriptionExpiresAt: string | null;
};

export type MembershipSummary = {
  permanent: boolean;
  passExpiresAt: string | null;
  subscribed: boolean;
  canManageSubscription: boolean;
  coveredPlanIds: readonly string[];
};

export const NO_MEMBERSHIP: MembershipSummary = {
  permanent: false,
  passExpiresAt: null,
  subscribed: false,
  canManageSubscription: false,
  coveredPlanIds: [],
};

export type PurchaseConflict = "alreadyPermanent" | "alreadySubscribed" | "alreadyCovered";

function latestExpiry(rows: readonly UserEntitlement[]): string | null {
  return rows.reduce<string | null>(
    (latest, { expiresAt }) =>
      expiresAt !== null && (latest === null || Date.parse(expiresAt) > Date.parse(latest)) ? expiresAt : latest,
    null,
  );
}

function currentAccess(rows: readonly UserEntitlement[], scope: Scope, now: Date): CurrentAccess {
  const active = rows.filter(
    (row) => covers(row.scope, scope) && (row.expiresAt === null || Date.parse(row.expiresAt) > now.getTime()),
  );
  const subscriptions = active.filter((row) => row.stripeSubscriptionId !== null);
  const oneTime = active.filter((row) => row.stripeSubscriptionId === null);
  return {
    permanent: oneTime.some((row) => row.expiresAt === null),
    passExpiresAt: latestExpiry(oneTime),
    subscribed: subscriptions.length > 0,
    subscriptionExpiresAt: latestExpiry(subscriptions),
  };
}

function oneTimePlanEnd(plan: DisplayPlan, now: Date): string | null {
  if (plan.expiresAt !== null) return plan.expiresAt;
  if (plan.durationMonths === null) return null;
  const end = new Date(now.getTime());
  end.setUTCMonth(end.getUTCMonth() + plan.durationMonths);
  return end.toISOString();
}

function planCovered(plan: DisplayPlan, access: CurrentAccess, now: Date): boolean {
  if (access.permanent) return true;
  if (plan.mode === "subscription") return access.subscribed;
  const planEnd = oneTimePlanEnd(plan, now);
  if (planEnd === null) return false;
  const planEndDate = jstDateIso(Date.parse(planEnd));
  return [access.passExpiresAt, access.subscriptionExpiresAt].some(
    (expiresAt) => expiresAt !== null && jstDateIso(Date.parse(expiresAt)) >= planEndDate,
  );
}

export function summarizeMembership(
  rows: readonly UserEntitlement[],
  scope: Scope,
  plans: readonly DisplayPlan[],
  now: Date,
): MembershipSummary {
  const access = currentAccess(rows, scope, now);
  return {
    permanent: access.permanent,
    passExpiresAt: access.passExpiresAt,
    subscribed: access.subscribed,
    canManageSubscription: rows.some((row) => row.stripeSubscriptionId !== null && row.stripeCustomerId !== null),
    coveredPlanIds: plans.filter((plan) => planCovered(plan, access, now)).map((plan) => plan.id),
  };
}

export function purchaseConflict(
  plan: DisplayPlan,
  rows: readonly UserEntitlement[],
  now: Date,
): PurchaseConflict | null {
  const access = currentAccess(rows, plan.scope, now);
  if (access.permanent) return "alreadyPermanent";
  if (!planCovered(plan, access, now)) return null;
  return plan.mode === "subscription" ? "alreadySubscribed" : "alreadyCovered";
}
