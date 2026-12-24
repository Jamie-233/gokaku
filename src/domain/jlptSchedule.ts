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
  jees: "https://info.jees-jlpt.jp/",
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

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function jstDateIso(now: number): string {
  return new Date(now + JST_OFFSET_MS).toISOString().slice(0, 10);
}

export function isPastJstDate(isoDate: string, now: Date = new Date()): boolean {
  return isoDate < jstDateIso(now.getTime());
}

export function upcomingJlptSessions(
  now: number,
  sessions: readonly JlptSessionSchedule[] = JLPT_2026_SESSIONS,
): JlptSessionSchedule[] {
  const today = jstDateIso(now);
  return sessions
    .filter((session) => session.examDateIso >= today)
    .toSorted((a, b) => a.examDateIso.localeCompare(b.examDateIso));
}

export type NextJlptExam = {
  session: JlptSessionSchedule;
  daysLeft: number;
};

export function nextJlptExam(
  now: number,
  sessions: readonly JlptSessionSchedule[] = JLPT_2026_SESSIONS,
): NextJlptExam | null {
  const session = upcomingJlptSessions(now, sessions)[0];
  if (!session) return null;
  return { session, daysLeft: (Date.parse(session.examDateIso) - Date.parse(jstDateIso(now))) / DAY_MS };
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
