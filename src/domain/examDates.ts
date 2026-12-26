import type { ExamFaqSpec, OfficialSource } from "./examScoring.ts";
import type { ExamId } from "./exams.ts";
import { JLPT_2026_SESSIONS, JLPT_JULY_2027, JST_OFFSET_MS } from "./jlptSchedule.ts";

export type JstMoment = string;

export type DateValue = { kind: "date"; at: JstMoment } | { kind: "month"; month: string; late: boolean };

export type ScheduleValue =
  | DateValue
  | { kind: "days"; on: readonly string[] }
  | { kind: "period"; from: JstMoment; until: JstMoment }
  | { kind: "signUp"; from: JstMoment; until: JstMoment }
  | { kind: "yen"; amount: number }
  | { kind: "text"; key: string };

export type ScheduleRow = { id: string; until: JstMoment | null; cells: readonly ScheduleValue[] };

export type ScheduleSection = { key: string; year: number | null; link?: OfficialSource } & (
  | { columns: readonly string[]; rows: readonly ScheduleRow[] }
  | { dates: readonly string[] }
);

export type ScheduleLead = { key: string; values?: Readonly<Record<string, DateValue>> };

export type ScheduleFaqSpec = ExamFaqSpec & { fees?: Readonly<Record<string, number>> };

export type ExamDates = {
  lead: (now: JstMoment) => ScheduleLead;
  sections: readonly ScheduleSection[];
  faq: readonly ScheduleFaqSpec[];
  sources: readonly [OfficialSource, ...OfficialSource[]];
  checkedOn: string;
};

export type Sitting = { test: string; signUp: { from: JstMoment; until: JstMoment } | null };

export function jstMoment(now: number = Date.now()): JstMoment {
  return new Date(now + JST_OFFSET_MS).toISOString().slice(0, 16);
}

export function hasTime(moment: JstMoment): boolean {
  return moment.includes("T");
}

export function hasStarted(moment: JstMoment, now: JstMoment): boolean {
  return moment <= now.slice(0, moment.length);
}

export function isOver(moment: JstMoment, now: JstMoment): boolean {
  return hasTime(moment) ? moment <= now : moment < now.slice(0, moment.length);
}

export function sittingLead(sittings: readonly Sitting[], now: JstMoment): ScheduleLead {
  const ahead = sittings.filter(({ test }) => !isOver(test, now));
  const signUps = ahead.flatMap(({ test, signUp }) => (signUp && !isOver(signUp.until, now) ? [{ test, ...signUp }] : []));
  const signUp = signUps.find(({ from }) => hasStarted(from, now)) ?? signUps[0];
  if (signUp) {
    return {
      key: hasStarted(signUp.from, now) ? "open" : "next",
      values: { test: date(signUp.test), from: date(signUp.from), until: date(signUp.until) },
    };
  }
  const [next] = ahead;
  if (!next) return { key: "over" };
  return { key: next.signUp ? "closed" : "pending", values: { test: date(next.test) } };
}

function currentLead(leads: readonly (ScheduleLead & { until: JstMoment })[], after: ScheduleLead) {
  return (now: JstMoment): ScheduleLead => leads.find(({ until }) => !isOver(until, now)) ?? after;
}

export function visibleSections(sections: readonly ScheduleSection[], now: JstMoment): ScheduleSection[] {
  return sections.flatMap((section): ScheduleSection[] => {
    if ("dates" in section) {
      const dates = section.dates.filter((day) => !isOver(day, now));
      return dates.length > 0 ? [{ ...section, dates }] : [];
    }
    const rows = section.rows.filter(({ until }) => until === null || !isOver(until, now));
    return rows.length > 0 ? [{ ...section, rows }] : [];
  });
}

function date(at: JstMoment): DateValue {
  return { kind: "date", at };
}

function days(...on: string[]): ScheduleValue {
  return { kind: "days", on };
}

function month(iso: string): DateValue {
  return { kind: "month", month: iso, late: false };
}

function late(iso: string): DateValue {
  return { kind: "month", month: iso, late: true };
}

function period(from: JstMoment, until: JstMoment): ScheduleValue {
  return { kind: "period", from, until };
}

function signUp(from: JstMoment, until: JstMoment): ScheduleValue {
  return { kind: "signUp", from, until };
}

function yen(amount: number): ScheduleValue {
  return { kind: "yen", amount };
}

function text(key: string): ScheduleValue {
  return { kind: "text", key };
}

const NOT_ANNOUNCED = text("notAnnounced");

const JLPT_JAPAN_SOURCE: OfficialSource = {
  title: "JEES: 2026年第2回 日本語能力試験 実施案内",
  url: "https://info.jees-jlpt.jp/info/2026-2jisshiannnai.html",
};

const JLPT_RULE_SOURCE: OfficialSource = {
  title: "教育部教育考试院: 日本语能力测试简介",
  url: "https://jlpt-main.neea.cn/html1/folder/1507/1496-1.htm",
};

const JLPT_US_SOURCE: OfficialSource = {
  title: "AATJ: JLPT in the U.S. FAQ",
  url: "https://aatj.org/jlpt/jlpt-faq/",
};

const JLPT_GUIDE_SOURCE: OfficialSource = {
  title: "JEES: 2026年第2回 日本語能力試験 受験案内 (PDF)",
  url: "https://info.jees-jlpt.jp/wp-content/uploads/2026/08/b92865887d388bbca695d63db085a843.pdf",
};

const [JLPT_JULY_2026, JLPT_DECEMBER_2026] = JLPT_2026_SESSIONS;

const jlpt: ExamDates = {
  lead: (now) => sittingLead([{ test: JLPT_JULY_2027.examDateIso, signUp: null }], now),
  sections: [
    {
      key: "tests",
      year: 2026,
      columns: ["session", "testDate", "signUpJapan", "signUpLastYear"],
      rows: [
        {
          id: "july",
          until: JLPT_JULY_2027.examDateIso,
          cells: [
            text("session1"),
            date(JLPT_JULY_2027.examDateIso),
            NOT_ANNOUNCED,
            period(JLPT_JULY_2026.registrationStartIso, JLPT_JULY_2026.registrationEndIso),
          ],
        },
        {
          id: "december",
          until: "2027-12-31",
          cells: [
            text("session2"),
            NOT_ANNOUNCED,
            NOT_ANNOUNCED,
            period(JLPT_DECEMBER_2026.registrationStartIso, JLPT_DECEMBER_2026.registrationEndIso),
          ],
        },
      ],
      link: JLPT_JULY_2027.source,
    },
    {
      key: "results",
      year: null,
      columns: ["item", "when"],
      rows: [
        { id: "online", until: "2027-02-28", cells: [text("resultsOnline"), late("2027-01")] },
        { id: "mail", until: "2027-02-28", cells: [text("resultsMail"), late("2027-02")] },
      ],
      link: JLPT_JAPAN_SOURCE,
    },
  ],
  faq: [
    { key: "1", sources: [JLPT_RULE_SOURCE, JLPT_US_SOURCE] },
    { key: "2", sources: [JLPT_GUIDE_SOURCE] },
  ],
  sources: [JLPT_JULY_2027.source, JLPT_JAPAN_SOURCE],
  checkedOn: "2026-12-26",
};

const TOEIC_SCHEDULE_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R 年間テスト日程",
  url: "https://www.iibc-global.org/toeic/test/lr/guide01/schedule.html",
};

const TOEIC_2027_SOURCE: OfficialSource = {
  title: "IIBC: 2027年度TOEIC Program公開テスト日程について",
  url: "https://www.iibc-global.org/info/important/imp_98.html",
};

const TOEIC_FEE_SOURCE: OfficialSource = {
  title: "IIBC: 受験料・支払方法",
  url: "https://www.iibc-global.org/toeic/test/lr/flow.html",
};

const TOEIC_DAY_SOURCE: OfficialSource = {
  title: "IIBC: テスト当日のご案内",
  url: "https://www.iibc-global.org/toeic/test/lr/guide02.html",
};

const TOEIC_APPLICATION_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R 受験申込ガイド",
  url: "https://www.iibc-global.org/toeic/test/lr/guide01.html",
};

const TOEIC_SITTINGS = [
  { test: "2027-01-10", from: "2026-10-27T10:00", until: "2026-11-26T15:00", certificate: "2027-01-28" },
  { test: "2027-01-24", from: "2026-11-11T10:00", until: "2026-12-09T15:00", certificate: "2027-02-11" },
  { test: "2027-02-14", from: "2026-11-27T10:00", until: "2027-01-07T15:00", certificate: "2027-03-04" },
  { test: "2027-03-06", from: "2026-12-10T10:00", until: "2027-01-27T15:00", certificate: "2027-03-26" },
  { test: "2027-03-14", from: "2027-01-06T10:00", until: "2027-02-03T15:00", certificate: "2027-04-01" },
] as const;

const TOEIC_LATER_TESTS = [
  "2027-04-18",
  "2027-05-16",
  "2027-05-30",
  "2027-06-12",
  "2027-06-27",
  "2027-07-25",
  "2027-08-22",
  "2027-09-04",
  "2027-09-26",
  "2027-10-24",
  "2027-11-14",
  "2027-12-05",
  "2027-12-18",
] as const;

const toeic: ExamDates = {
  lead: (now) =>
    sittingLead(
      [
        ...TOEIC_SITTINGS.map(({ test, from, until }) => ({ test, signUp: { from, until } })),
        ...TOEIC_LATER_TESTS.map((test) => ({ test, signUp: null })),
      ],
      now,
    ),
  sections: [
    {
      key: "tests",
      year: 2027,
      columns: ["testDate", "signUp", "certificate"],
      rows: TOEIC_SITTINGS.map(({ test, from, until, certificate }) => ({
        id: test,
        until: certificate,
        cells: [date(test), signUp(from, until), date(certificate)],
      })),
      link: TOEIC_SCHEDULE_SOURCE,
    },
    { key: "later", year: 2027, dates: TOEIC_LATER_TESTS, link: TOEIC_2027_SOURCE },
  ],
  faq: [
    { key: "1", sources: [TOEIC_FEE_SOURCE], fees: { paper: 7810, digital: 7700 } },
    { key: "2", sources: [TOEIC_DAY_SOURCE] },
    { key: "3", sources: [TOEIC_APPLICATION_SOURCE] },
  ],
  sources: [TOEIC_SCHEDULE_SOURCE, TOEIC_2027_SOURCE],
  checkedOn: "2026-12-26",
};

const ITPASSPORT_RESTART_SOURCE: OfficialSource = {
  title: "IPA: 2027年1月以降の実施予定について",
  url: "https://www.ipa.go.jp/shiken/2026/cbt-202701-yotei.html",
};

const ITPASSPORT_OLD_SITE_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験専用サイト終了のお知らせ",
  url: "https://www.ipa.go.jp/news/2026/shiken_20261224.html",
};

const ITPASSPORT_2027_SOURCE: OfficialSource = {
  title: "IPA: 2027年度以降の試験制度について",
  url: "https://www.ipa.go.jp/shiken/syllabus/henkou/2026/20261222.html",
};

const ITPASSPORT_SUMMARY_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験 受験要領",
  url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/examination/exam_summary.html",
};

const ITPASSPORT_FAQ_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験 よくある質問",
  url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/reference/faq.html",
};

const ITPASSPORT_PAUSE = "2026-12-28";
const ITPASSPORT_BOOKING_REOPENS = "2027-01-12";
const ITPASSPORT_TESTS_RESUME = "2027-01-19";
const ITPASSPORT_OLD_SITE_CLOSES = "2027-01-28T19:00";

const itpassport: ExamDates = {
  lead: currentLead(
    [
      {
        until: "2027-01-18",
        key: "paused",
        values: {
          pause: date(ITPASSPORT_PAUSE),
          reopen: date(ITPASSPORT_BOOKING_REOPENS),
          resume: date(ITPASSPORT_TESTS_RESUME),
        },
      },
      { until: "2027-03-31", key: "beforeChange", values: { change: month("2027-04") } },
    ],
    { key: "allYear" },
  ),
  sections: [
    {
      key: "siteChange",
      year: 2027,
      columns: ["item", "when"],
      rows: [
        ["pause", ITPASSPORT_PAUSE],
        ["newSite", "2027-01-07"],
        ["reopen", ITPASSPORT_BOOKING_REOPENS],
        ["resume", ITPASSPORT_TESTS_RESUME],
        ["oldSiteCloses", ITPASSPORT_OLD_SITE_CLOSES],
      ].map(([key, at]) => ({ id: key, until: ITPASSPORT_OLD_SITE_CLOSES, cells: [text(key), date(at)] })),
      link: ITPASSPORT_OLD_SITE_SOURCE,
    },
  ],
  faq: [
    { key: "1", sources: [ITPASSPORT_SUMMARY_SOURCE] },
    { key: "2", sources: [ITPASSPORT_SUMMARY_SOURCE], fees: { fee: 7500 } },
    { key: "3", sources: [ITPASSPORT_FAQ_SOURCE] },
  ],
  sources: [ITPASSPORT_RESTART_SOURCE, ITPASSPORT_OLD_SITE_SOURCE, ITPASSPORT_2027_SOURCE],
  checkedOn: "2026-12-26",
};

const EIKEN_2027_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 2027年度 試験日程（個人申込）",
  url: "https://www.eiken.or.jp/eiken/schedule/2027-examinee.html",
};

const EIKEN_2027_PDF_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 2027年度 試験日程のご案内 (PDF)",
  url: "https://www.eiken.or.jp/eiken/info/2026/pdf/20261106_info_eiken2027.pdf",
};

const EIKEN_FEES_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 個人申込・検定料（2026年度）",
  url: "https://www.eiken.or.jp/eiken/schedule/examinee/03/",
};

const EIKEN_SCBT_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検S-CBT 試験日程・申込締切",
  url: "https://www.eiken.or.jp/s-cbt/administration/schedule/",
};

const EIKEN_SCBT_FEBRUARY_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検S-CBT 2027年2月実施分 (PDF)",
  url: "https://www.eiken.or.jp/s-cbt/info/2026/pdf/20261127_info_scbt.pdf",
};

const EIKEN_SCBT_MARCH_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検S-CBT 2027年3月実施分 (PDF)",
  url: "https://www.eiken.or.jp/s-cbt/info/2026/pdf/20261224_info_scbt.pdf",
};

const EIKEN_SCBT_FEES_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検S-CBT 検定料（2026年度）",
  url: "https://www.eiken.or.jp/s-cbt/administration/fees/",
};

const EIKEN_SITTINGS = [
  { key: "session1", from: "2027-03-19", until: "2027-05-06", first: "2027-05-30", secondA: "2027-07-04", secondB: "2027-07-11" },
  { key: "session2", from: "2027-06-29", until: "2027-09-06", first: "2027-10-03", secondA: "2027-11-07", secondB: "2027-11-14" },
  { key: "session3", from: "2027-10-29", until: "2027-12-13", first: "2028-01-23", secondA: "2028-02-27", secondB: "2028-03-05" },
] as const;

const SCBT_FEBRUARY_OPENS = "2026-12-02T18:00";
const SCBT_MARCH_OPENS = "2027-01-05T18:00";

const EIKEN_SCBT_ROUNDS = [
  { from: SCBT_FEBRUARY_OPENS, until: "2027-01-06T10:00", tests: ["2027-02-11", "2027-02-12", "2027-02-13", "2027-02-14"] },
  { from: SCBT_FEBRUARY_OPENS, until: "2027-01-13T10:00", tests: ["2027-02-15", "2027-02-17", "2027-02-18", "2027-02-19", "2027-02-20", "2027-02-21"] },
  { from: SCBT_FEBRUARY_OPENS, until: "2027-01-20T10:00", tests: ["2027-02-22", "2027-02-23", "2027-02-24", "2027-02-25", "2027-02-26", "2027-02-27", "2027-02-28"] },
  { from: SCBT_MARCH_OPENS, until: "2027-01-26T10:00", tests: ["2027-03-05", "2027-03-06", "2027-03-07"] },
  { from: SCBT_MARCH_OPENS, until: "2027-02-02T10:00", tests: ["2027-03-12", "2027-03-13", "2027-03-14"] },
  { from: SCBT_MARCH_OPENS, until: "2027-02-09T10:00", tests: ["2027-03-15", "2027-03-17", "2027-03-18", "2027-03-19", "2027-03-20", "2027-03-21"] },
  { from: SCBT_MARCH_OPENS, until: "2027-02-17T10:00", tests: ["2027-03-22", "2027-03-24", "2027-03-25", "2027-03-26", "2027-03-27", "2027-03-28"] },
  { from: SCBT_MARCH_OPENS, until: "2027-02-24T10:00", tests: ["2027-03-29", "2027-03-31"] },
] as const;

const EIKEN_FEES = [
  { grade: "grade1", venue: 12400, scbt: null },
  { grade: "gradePre1", venue: 10400, scbt: 10500 },
  { grade: "grade2", venue: 9000, scbt: 9600 },
  { grade: "gradePre2Plus", venue: 8600, scbt: 9200 },
  { grade: "gradePre2", venue: 8400, scbt: 9000 },
  { grade: "grade3", venue: 6800, scbt: 7700 },
  { grade: "grade4", venue: 4600, scbt: null },
  { grade: "grade5", venue: 4000, scbt: null },
] as const;

const eiken: ExamDates = {
  lead: (now) => sittingLead(EIKEN_SITTINGS.map(({ first, from, until }) => ({ test: first, signUp: { from, until } })), now),
  sections: [
    {
      key: "tests",
      year: 2027,
      columns: ["session", "signUp", "firstStage", "secondStageA", "secondStageB"],
      rows: EIKEN_SITTINGS.map(({ key, from, until, first, secondA, secondB }) => ({
        id: key,
        until: secondB,
        cells: [text(key), signUp(from, until), date(first), date(secondA), date(secondB)],
      })),
      link: EIKEN_2027_SOURCE,
    },
    {
      key: "scbt",
      year: 2027,
      columns: ["testDays", "signUp"],
      rows: EIKEN_SCBT_ROUNDS.map(({ from, until, tests }) => ({
        id: until,
        until,
        cells: [days(...tests), signUp(from, until)],
      })),
      link: EIKEN_SCBT_SOURCE,
    },
    {
      key: "fees",
      year: null,
      columns: ["grade", "venueFee", "scbtFee"],
      rows: EIKEN_FEES.map(({ grade, venue, scbt }) => ({
        id: grade,
        until: null,
        cells: [text(grade), yen(venue), scbt === null ? text("notOffered") : yen(scbt)],
      })),
      link: EIKEN_FEES_SOURCE,
    },
  ],
  faq: [
    { key: "1", sources: [EIKEN_2027_SOURCE] },
    { key: "2", sources: [EIKEN_2027_PDF_SOURCE] },
    { key: "3", sources: [EIKEN_SCBT_FEBRUARY_SOURCE] },
  ],
  sources: [
    EIKEN_2027_SOURCE,
    EIKEN_SCBT_SOURCE,
    EIKEN_SCBT_FEBRUARY_SOURCE,
    EIKEN_SCBT_MARCH_SOURCE,
    EIKEN_FEES_SOURCE,
    EIKEN_SCBT_FEES_SOURCE,
  ],
  checkedOn: "2026-12-26",
};

export const EXAM_DATES: { [E in ExamId]: ExamDates } = { jlpt, toeic, itpassport, eiken };
