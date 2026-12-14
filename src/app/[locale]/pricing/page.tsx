import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  earlyBirdScopes,
  groupPlansForLocale,
  previewPlansForLocale,
  scopeOfPassKey,
  type PlanGroup,
  type PlanTier,
} from "@/billing/plans";
import { covers, type Scope } from "@/domain/access";
import { listStripePlans } from "@/billing/stripe";
import { PricingGrid, type MembershipSummary } from "@/components/PricingGrid";
import { resolveLocale } from "@/i18n/locale";
import { pageMetadata } from "@/seo/metadata";
import { countLifetimeClaims, getSignedInUser, listUserEntitlements } from "@/server/access";
import { countAllQuestions } from "@/server/practiceContent";
import { countAllStudyItems } from "@/server/studyContent";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/pricing">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.pricing" });
  return pageMetadata({
    locale,
    path: "/pricing",
    title: t("title"),
    description: t("description"),
  });
}

function summarizeMembership(
  rows: Awaited<ReturnType<typeof listUserEntitlements>>,
  scope: Scope,
  now: Date,
): MembershipSummary {
  const hasCustomer = rows.some((row) => Boolean(row.stripeCustomerId));
  const active = rows.filter(
    (row) => covers(row.scope, scope) && (row.expiresAt === null || new Date(row.expiresAt) > now),
  );
  if (active.some((row) => row.expiresAt === null)) {
    return { kind: "lifetime", hasCustomer };
  }
  const latestSubscription = active
    .filter((row): row is typeof row & { expiresAt: string } => row.expiresAt !== null)
    .sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt))[0];
  if (latestSubscription) {
    return { kind: "subscription", expiresAt: latestSubscription.expiresAt, hasCustomer };
  }
  return { kind: "none" };
}

export default async function PricingPage({
  params,
  searchParams,
}: PageProps<"/[locale]/pricing">) {
  const locale = await resolveLocale(params);
  const { checkout, plan, exam } = await searchParams;
  const selectedPlan: PlanTier | null =
    plan === "monthly" || plan === "annual" || plan === "lifetime" ? plan : null;
  const [livePlans, user] = await Promise.all([listStripePlans(), getSignedInUser()]);
  const candidatePlans = livePlans ?? [];
  const claims = await countLifetimeClaims(earlyBirdScopes(candidatePlans.length > 0 ? candidatePlans : previewPlansForLocale(locale)));
  const liveGroups = groupPlansForLocale(candidatePlans, locale, claims);
  const live = liveGroups.length > 0;
  const groups: PlanGroup[] = live
    ? liveGroups
    : [{ scope: "exam:jlpt", key: "jlpt", plans: previewPlansForLocale(locale) }];
  const requestedScope = scopeOfPassKey(exam);
  const group = groups.find((candidate) => candidate.scope === requestedScope) ?? groups[0];
  const entitlements = user ? await listUserEntitlements(user.id) : [];
  const checkoutStatus =
    checkout === "success" ? "success" : checkout === "canceled" ? "canceled" : null;
  const catalogStats = group.key === "jlpt" ? await jlptCatalogStats() : undefined;

  return (
    <PricingGrid
      passKey={group.key}
      passKeys={groups.map((candidate) => candidate.key)}
      plans={group.plans}
      live={live}
      signedIn={Boolean(user)}
      membership={summarizeMembership(entitlements, group.scope, new Date())}
      lifetimeClaims={claims}
      checkoutStatus={checkoutStatus}
      selectedPlan={selectedPlan}
      catalogStats={catalogStats}
    />
  );
}

async function jlptCatalogStats() {
  const [questionTotals, studyTotals] = await Promise.all([countAllQuestions(), countAllStudyItems()]);
  return {
    questions: Object.values(questionTotals).reduce((sum, count) => sum + count, 0),
    vocab: studyTotals.vocab,
    grammar: studyTotals.grammar,
  };
}
