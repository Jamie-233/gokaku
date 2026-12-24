import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { summarizeMembership } from "@/billing/membership";
import {
  earlyBirdScopes,
  previewPlansForLocale,
  selectPricingView,
  type PlanTier,
} from "@/billing/plans";
import { EXAMS, isFreeExam, parseExamId } from "@/domain/exams";
import { listStripePlans } from "@/billing/stripe";
import { PricingGrid } from "@/components/PricingGrid";
import { resolveLocale } from "@/i18n/locale";
import { examHomeHref } from "@/practice/examContext";
import { localizedPath } from "@/seo/site";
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

export default async function PricingPage({
  params,
  searchParams,
}: PageProps<"/[locale]/pricing">) {
  const locale = await resolveLocale(params);
  const { checkout, plan, exam } = await searchParams;
  const selectedPlan: PlanTier | null =
    plan === "cycle" || plan === "monthly" || plan === "annual" || plan === "lifetime" ? plan : null;
  const checkoutStatus =
    checkout === "success" ? "success" : checkout === "canceled" ? "canceled" : null;
  const requestedExam = typeof exam === "string" ? parseExamId(exam) : null;
  if (requestedExam && EXAMS[requestedExam].status === "live" && isFreeExam(requestedExam) && !checkoutStatus) {
    redirect(localizedPath(locale, examHomeHref(requestedExam)));
  }
  const [livePlans, user] = await Promise.all([listStripePlans(), getSignedInUser()]);
  const candidatePlans = livePlans ?? [];
  const claims = await countLifetimeClaims(earlyBirdScopes(candidatePlans.length > 0 ? candidatePlans : previewPlansForLocale(locale)));
  const { live, tabs, active: group } = selectPricingView(livePlans, locale, exam, claims);
  const entitlements = user ? await listUserEntitlements(user.id) : [];
  const catalogStats = group.key === "jlpt" ? await jlptCatalogStats() : undefined;

  return (
    <PricingGrid
      passKey={group.key}
      passKeys={tabs.map((tab) => tab.key)}
      plans={group.plans}
      live={live}
      signedIn={Boolean(user)}
      membership={summarizeMembership(entitlements, group.scope, group.plans, new Date())}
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
