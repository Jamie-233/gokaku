import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ExamPracticeCard } from "@/components/exams/ExamPracticeCard";
import { Faq } from "@/components/Faq";
import { OfficialSources } from "@/components/OfficialSources";
import { EXAM_DATES, jstMoment, visibleSections } from "@/domain/examDates";
import { EXAMS, type ExamId } from "@/domain/exams";
import { examHomeHref, examScheduleHref } from "@/practice/examContext";
import { breadcrumbList } from "@/seo/breadcrumbs";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { ScheduleSectionView } from "./ScheduleSectionView";
import { scheduleText } from "./scheduleText";

export async function examScheduleMetadata(locale: Locale, exam: ExamId): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "seo.examSchedule" });
  return pageMetadata({
    locale,
    path: examScheduleHref(exam),
    title: t(`${exam}.title`),
    description: t(`${exam}.description`),
  });
}

export async function ExamSchedule({ locale, exam, children }: { locale: Locale; exam: ExamId; children?: ReactNode }) {
  const now = jstMoment();
  const { sections, sources, checkedOn, ...dates } = EXAM_DATES[exam];
  const lead = dates.lead(now);
  const [schedule, names, nav, faq] = await Promise.all([
    scheduleText(locale, exam, now),
    getTranslations({ locale, namespace: "play.exams" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "faq" }),
  ]);
  const title = schedule.text("title");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <JsonLd
        data={breadcrumbList(locale, [
          { name: nav("home"), path: "/" },
          ...(EXAMS[exam].status === "live" ? [{ name: names(exam), path: examHomeHref(exam) }] : []),
          { name: title, path: examScheduleHref(exam) },
        ])}
      />

      <header className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-balance wrap-anywhere sm:text-3xl [&:lang(ja)]:break-keep">
          {title}
        </h1>
        <section aria-labelledby="next-title" className="card flex items-start gap-3.5 p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)] max-sm:hidden">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 id="next-title" className="text-lg leading-snug font-extrabold text-balance break-keep wrap-anywhere sm:text-xl">
              {schedule.lead(lead, "title")}
            </h2>
            <p className="text-sm leading-relaxed text-pretty text-[var(--text-secondary)]">
              {schedule.lead(lead, "detail")}
            </p>
          </div>
        </section>
        <p className="text-xs text-[var(--text-muted)]">{schedule.text("basis")}</p>
      </header>

      {visibleSections(sections, now).map((section) => (
        <ScheduleSectionView key={section.key} section={section} now={now} schedule={schedule} />
      ))}

      {children}
      <ExamPracticeCard exam={exam} />
      <Faq title={faq("title")} items={schedule.faq()} />
      <OfficialSources sources={sources} checkedOn={checkedOn} />
    </div>
  );
}
