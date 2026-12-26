import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamSchedule, examScheduleMetadata } from "@/components/schedule/ExamSchedule";
import { EXAM_IDS, parseExamId, type ExamId } from "@/domain/exams";
import { resolveLocale } from "@/i18n/locale";

export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return EXAM_IDS.filter((exam) => exam !== "jlpt").map((exam) => ({ exam }));
}

async function resolveExam(params: Promise<{ exam: string }>): Promise<ExamId> {
  return parseExamId((await params).exam) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/[locale]/[exam]/schedule">): Promise<Metadata> {
  return examScheduleMetadata(await resolveLocale(params), await resolveExam(params));
}

export default async function ExamSchedulePage({ params }: PageProps<"/[locale]/[exam]/schedule">) {
  return <ExamSchedule locale={await resolveLocale(params)} exam={await resolveExam(params)} />;
}
