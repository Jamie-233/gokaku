import type { Metadata } from "next";
import { ExamCountdown } from "@/components/ExamCountdown";
import { ExamSchedule, examScheduleMetadata } from "@/components/schedule/ExamSchedule";
import { resolveLocale } from "@/i18n/locale";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[locale]/jlpt/schedule">): Promise<Metadata> {
  return examScheduleMetadata(await resolveLocale(params), "jlpt");
}

export default async function JlptSchedulePage({ params }: PageProps<"/[locale]/jlpt/schedule">) {
  return (
    <ExamSchedule locale={await resolveLocale(params)} exam="jlpt">
      <ExamCountdown linksToSchedule={false} />
    </ExamSchedule>
  );
}
