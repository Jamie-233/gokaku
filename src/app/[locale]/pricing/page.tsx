import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { previewPlansForLocale, selectPlansForLocale, type PlanTier } from "@/billing/plans";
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
  now: Date,
): MembershipSummary {
  const hasCustomer = rows.some((row) => Boolean(row.stripeCustomerId));
  const activeAll = rows.filter(
    (row) => (row.scope === "all" || row.scope === "exam:jlpt") && (row.expiresAt === null || new Date(row.expiresAt) > now),
  );
  if (activeAll.some((row) => row.expiresAt === null)) {
    return { kind: "lifetime", hasCustomer };
  }
  const latestSubscription = activeAll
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
  const { checkout, plan } = await searchParams;
  const selectedPlan: PlanTier | null =
    plan === "monthly" || plan === "annual" || plan === "lifetime" ? plan : null;
  const [livePlans, user, lifetimeClaims, questionTotals, studyTotals] = await Promise.all([
    listStripePlans(),
    getSignedInUser(),
    countLifetimeClaims(),
    countAllQuestions(),
    countAllStudyItems(),
  ]);
  const entitlements = user ? await listUserEntitlements(user.id) : [];
  const selectedLive = livePlans ? selectPlansForLocale(livePlans, locale) : [];
  const hasLivePlans = selectedLive.length > 0;
  const plans = hasLivePlans ? selectedLive : previewPlansForLocale(locale);
  const checkoutStatus =
    checkout === "success" ? "success" : checkout === "canceled" ? "canceled" : null;
  const catalogStats = {
    questions: Object.values(questionTotals).reduce((sum, count) => sum + count, 0),
    vocab: studyTotals.vocab,
    grammar: studyTotals.grammar,
  };

  return (
    <PricingGrid
      plans={plans}
      live={hasLivePlans}
      signedIn={Boolean(user)}
      membership={summarizeMembership(entitlements, new Date())}
      lifetimeClaims={lifetimeClaims}
      checkoutStatus={checkoutStatus}
      selectedPlan={selectedPlan}
      catalogStats={catalogStats}
    />
  );
}
