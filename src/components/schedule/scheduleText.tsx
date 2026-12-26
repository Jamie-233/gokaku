import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import type { FaqItem } from "@/components/Faq";
import {
  EXAM_DATES,
  hasStarted,
  hasTime,
  isOver,
  type DateValue,
  type JstMoment,
  type ScheduleLead,
  type ScheduleValue,
} from "@/domain/examDates";
import type { ExamId } from "@/domain/exams";
import { LANGUAGES } from "@/i18n/languages";

type Texts = Record<string, string>;

type Translate = {
  (key: string, values?: Texts): string;
  rich: (key: string, values: Record<string, string | ((chunks: ReactNode) => ReactNode)>) => ReactNode;
  has: (key: string) => boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function dateFormat(locale: Locale, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(LANGUAGES[locale].hreflang, { timeZone: "UTC", month: "long", ...options });
}

function asUtc(moment: JstMoment): Date {
  return new Date(hasTime(moment) ? `${moment}Z` : moment);
}

function yearUnless(year: number | null, iso: string): Intl.DateTimeFormatOptions {
  return iso.startsWith(`${year}-`) ? {} : { year: "numeric" };
}

function dayRuns(days: readonly string[]): [string, string][] {
  return days.reduce<[string, string][]>((runs, day) => {
    const last = runs.at(-1);
    if (last && Date.parse(day) - Date.parse(last[1]) === DAY_MS) last[1] = day;
    else runs.push([day, day]);
    return runs;
  }, []);
}

function mapValues<V>(values: Readonly<Record<string, V>> = {}, toText: (value: V) => string): Texts {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, toText(value)]));
}

function unbroken(chunks: ReactNode) {
  return (
    <>
      <wbr />
      <span className="whitespace-nowrap">{chunks}</span>
    </>
  );
}

export async function scheduleText(locale: Locale, exam: ExamId, now: JstMoment) {
  const t = (await getTranslations({ locale, namespace: "examSchedule" })) as unknown as Translate;

  function own(key: string): string {
    return t.has(`${exam}.${key}`) ? `${exam}.${key}` : key;
  }

  function withDates(key: string, dates: Texts): ReactNode {
    return t.rich(key, { ...dates, date: unbroken });
  }

  function moment(at: JstMoment, year: number | null): string {
    const time = hasTime(at) ? ({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const) : {};
    return dateFormat(locale, { ...yearUnless(year, at), day: "numeric", weekday: "short", ...time })
      .formatToParts(asUtc(at))
      .map((part) => (part.type === "weekday" ? t("weekday", { weekday: part.value }) : part.value))
      .join("")
      .replace("） ", "）");
  }

  function dateText(item: DateValue, year: number | null = null): string {
    if (item.kind === "date") return moment(item.at, year);
    const month = dateFormat(locale, yearUnless(year, item.month)).format(asUtc(item.month));
    return item.late ? t("late", { month }) : month;
  }

  function dayList(on: readonly string[], year: number | null): string {
    const list = dayRuns(on)
      .map((run) => {
        const [from, until] = run.map((day) => String(Number(day.slice(-2))));
        return from === until ? from : t("dayRange", { from, until });
      })
      .join(t("daySeparator"));
    return dateFormat(locale, { ...yearUnless(year, on[0]), day: "numeric" })
      .formatToParts(asUtc(on[0]))
      .map((part) => (part.type === "day" ? list : part.value))
      .join("");
  }

  function yen(amount: number): string {
    return new Intl.NumberFormat(LANGUAGES[locale].hreflang, {
      style: "currency",
      currency: "JPY",
      currencyDisplay: "name",
    }).format(amount);
  }

  function cell(item: ScheduleValue, year: number | null): ReactNode {
    switch (item.kind) {
      case "date":
      case "month":
        return dateText(item, year);
      case "days":
        return dayList(item.on, year);
      case "period":
        return withDates("period", { from: moment(item.from, year), until: moment(item.until, year) });
      case "signUp":
        if (isOver(item.until, now)) return t("signUpClosed");
        if (hasStarted(item.from, now)) return withDates("signUpOpen", { until: moment(item.until, year) });
        return cell({ ...item, kind: "period" }, year);
      case "yen":
        return yen(item.amount);
      case "text":
        return t(own(`labels.${item.key}`));
    }
  }

  return {
    cell,
    text: (key: string): string => t(own(key)),
    optional: (key: string): string | null => (t.has(own(key)) ? t(own(key)) : null),
    lead: ({ key, values }: ScheduleLead, part: "title" | "detail"): ReactNode =>
      withDates(
        own(`leads.${key}.${part}`),
        mapValues(values, (value) => dateText(value)),
      ),
    faq: (): FaqItem[] =>
      EXAM_DATES[exam].faq.map(({ key, sources, fees }) => ({
        question: t(own(`faq.q${key}`)),
        answer: t(own(`faq.a${key}`), mapValues(fees, yen)),
        sources,
      })),
  };
}

export type ScheduleText = Awaited<ReturnType<typeof scheduleText>>;
