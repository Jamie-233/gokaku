import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TodayPanel } from "@/components/today/TodayPanel";
import { loadCloudStudy } from "@/components/today/cloudStudy";
import { orderedExams } from "@/domain/examUi";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { getSignedInUser } from "@/server/access";
import { countToeicTargets } from "@/server/practiceContent";

export async function generateMetadata({ params }: PageProps<"/[locale]/today">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "today" });
  return { ...PRIVATE_PAGE, title: t("title") };
}

export default async function TodayPage({ params }: PageProps<"/[locale]/today">) {
  const locale = await resolveLocale(params);
  const [user, counts] = await Promise.all([getSignedInUser(), countToeicTargets().catch(() => ({}))]);
  const cloud = user ? await loadCloudStudy(user.id) : null;
  return <TodayPanel exams={orderedExams(locale).live} userId={user?.id ?? null} cloud={cloud} counts={counts} />;
}
