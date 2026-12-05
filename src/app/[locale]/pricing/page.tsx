import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { previewPlansForLocale, selectPlansForLocale } from "@/billing/plans";
import { listStripePlans } from "@/billing/stripe";
import { PricingGrid, type MembershipSummary } from "@/components/PricingGrid";
import { resolveLocale } from "@/i18n/locale";
import { pageMetadata } from "@/seo/metadata";
import { countLifetimeClaims, getSignedInUser, listUserEntitlements } from "@/server/access";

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
    (row) => row.scope === "all" && (row.expiresAt === null || new Date(row.expiresAt) > now),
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
  const { checkout } = await searchParams;
  const [livePlans, user, lifetimeClaims] = await Promise.all([
    listStripePlans(),
    getSignedInUser(),
    countLifetimeClaims(),
  ]);
  const entitlements = user ? await listUserEntitlements(user.id) : [];
  const selectedLive = livePlans ? selectPlansForLocale(livePlans, locale) : [];
  const hasLivePlans = selectedLive.length > 0;
  const plans = hasLivePlans ? selectedLive : previewPlansForLocale(locale);
  const checkoutStatus =
    checkout === "success" ? "success" : checkout === "canceled" ? "canceled" : null;

  return (
    <PricingGrid
      plans={plans}
      live={hasLivePlans}
      signedIn={Boolean(user)}
      membership={summarizeMembership(entitlements, new Date())}
      lifetimeClaims={lifetimeClaims}
      checkoutStatus={checkoutStatus}
    />
  );
}
