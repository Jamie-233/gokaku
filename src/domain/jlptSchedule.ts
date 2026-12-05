export type JlptSessionSchedule = {
  id: "2026-1" | "2026-2";
  messageKey: "session2026_1" | "session2026_2";
  examDateIso: string;
  registrationStartIso: string;
  registrationEndIso: string;
  registrationEndTimeJst: string;
  resultsMonthIso: string;
  certificatesMonthIso: string | null;
};

export const JLPT_OFFICIAL_SOURCES = {
  jees2026: "https://info.jees-jlpt.jp/info/2026-2jisshiannnai.html",
  jlptGlobal: "https://www.jlpt.jp/",
} as const;

export const JLPT_2026_SESSIONS: readonly JlptSessionSchedule[] = [
  {
    id: "2026-1",
    messageKey: "session2026_1",
    examDateIso: "2026-07-05",
    registrationStartIso: "2026-03-17",
    registrationEndIso: "2026-04-07",
    registrationEndTimeJst: "17:00 JST",
    resultsMonthIso: "2026-08",
    certificatesMonthIso: null,
  },
  {
    id: "2026-2",
    messageKey: "session2026_2",
    examDateIso: "2026-12-06",
    registrationStartIso: "2026-08-24",
    registrationEndIso: "2026-09-07",
    registrationEndTimeJst: "17:00 JST",
    resultsMonthIso: "2027-01",
    certificatesMonthIso: "2027-02",
  },
];

export function isPastJstDate(isoDate: string, now: Date = new Date()): boolean {
  const jstToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return isoDate < jstToday;
}

export function formatJstDate(isoDate: string, locale: string): string {
  const date = new Date(`${isoDate}T12:00:00+09:00`);
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function formatJstMonth(isoMonth: string, locale: string): string {
  const date = new Date(`${isoMonth}-15T12:00:00+09:00`);
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
  }).format(date);
}
