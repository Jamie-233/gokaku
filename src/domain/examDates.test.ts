import { describe, expect, it } from "vitest";
import {
  EXAM_DATES,
  hasTime,
  isOver,
  jstMoment,
  visibleSections,
  type ExamDates,
  type JstMoment,
  type ScheduleValue,
} from "./examDates";
import { EXAM_IDS, type ExamId } from "./exams";

const OFFICIAL_HOSTS: Record<ExamId, readonly string[]> = {
  jlpt: ["sydney.jpf.go.jp", "info.jees-jlpt.jp", "jlpt-main.neea.cn", "aatj.org"],
  toeic: ["www.iibc-global.org"],
  itpassport: ["www.ipa.go.jp", "www3.jitec.ipa.go.jp"],
  eiken: ["www.eiken.or.jp"],
};

function rowsOf({ sections }: ExamDates) {
  return sections.flatMap((section) => ("rows" in section ? section.rows : []));
}

function momentsOf(value: ScheduleValue): JstMoment[] {
  switch (value.kind) {
    case "date":
      return [value.at];
    case "days":
      return [...value.on];
    case "period":
    case "signUp":
      return [value.from, value.until];
    default:
      return [];
  }
}

function isRealMoment(moment: JstMoment): boolean {
  const time = Date.parse(hasTime(moment) ? `${moment}Z` : `${moment}T00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(moment);
}

function isAscending(moments: readonly JstMoment[]): boolean {
  return moments.every((moment, index) => index === 0 || moments[index - 1] < moment);
}

function leadAt(exam: ExamId, now: JstMoment) {
  const { key, values = {} } = EXAM_DATES[exam].lead(now);
  const dates = Object.entries(values).map(([name, value]) => [name, value.kind === "date" ? value.at : value.month]);
  return { key, ...Object.fromEntries(dates) };
}

describe.each(EXAM_IDS)("%s dates", (exam) => {
  const dates = EXAM_DATES[exam];

  it("cites only official sites over https and says when they were checked", () => {
    const sources = [
      ...dates.sources,
      ...dates.faq.flatMap((item) => item.sources),
      ...dates.sections.flatMap(({ link }) => (link ? [link] : [])),
    ];
    for (const { title, url } of sources) {
      expect(title.length).toBeGreaterThan(0);
      expect(new URL(url).protocol).toBe("https:");
      expect(OFFICIAL_HOSTS[exam]).toContain(new URL(url).host);
    }
    expect(dates.faq.every((item) => item.sources.length > 0)).toBe(true);
    expect(isRealMoment(dates.checkedOn)).toBe(true);
  });

  it("holds real dates in calendar order", () => {
    for (const section of dates.sections) {
      if ("dates" in section) {
        expect(section.dates.every(isRealMoment)).toBe(true);
        expect(isAscending(section.dates)).toBe(true);
        continue;
      }
      expect(new Set(section.rows.map(({ id }) => id)).size).toBe(section.rows.length);
      for (const { cells } of section.rows) {
        expect(cells).toHaveLength(section.columns.length);
        const moments = cells.map(momentsOf);
        expect(moments.flat().every(isRealMoment)).toBe(true);
        for (const list of moments) expect(isAscending(list)).toBe(true);
      }
      const firstDates = section.rows.flatMap(({ cells }) => momentsOf(cells[0]).slice(0, 1));
      expect(isAscending(firstDates)).toBe(true);
    }
  });

  it("closes every sign-up before the test it belongs to", () => {
    for (const { cells } of rowsOf(dates)) {
      const signUp = cells.find((cell) => cell.kind === "signUp");
      if (!signUp) continue;
      const tests = cells.filter((cell) => cell.kind === "date" || cell.kind === "days").flatMap(momentsOf);
      expect(tests.length).toBeGreaterThan(0);
      for (const day of tests) expect(signUp.until < day).toBe(true);
    }
  });
});

describe("time in Japan", () => {
  it("turns an instant into Japanese wall-clock time", () => {
    expect(jstMoment(Date.parse("2026-12-31T15:00:00Z"))).toBe("2027-01-01T00:00");
    expect(jstMoment(Date.parse("2027-01-07T05:59:59Z"))).toBe("2027-01-07T14:59");
  });

  it("ends a timed deadline on the minute and a dated one after the day", () => {
    expect(isOver("2027-01-07T15:00", "2027-01-07T14:59")).toBe(false);
    expect(isOver("2027-01-07T15:00", "2027-01-07T15:00")).toBe(true);
    expect(isOver("2027-05-06", "2027-05-06T23:59")).toBe(false);
    expect(isOver("2027-05-06", "2027-05-07T00:00")).toBe(true);
  });
});

describe("the answer at the top of each page", () => {
  it.each<[ExamId, JstMoment, Record<string, string>]>([
    ["jlpt", "2026-12-26T09:00", { key: "pending", test: "2027-07-04" }],
    ["jlpt", "2027-07-04T23:59", { key: "pending", test: "2027-07-04" }],
    ["jlpt", "2027-07-05T00:00", { key: "over" }],
    ["toeic", "2027-01-07T14:59", { key: "open", test: "2027-02-14", from: "2026-11-27T10:00", until: "2027-01-07T15:00" }],
    ["toeic", "2027-01-07T15:00", { key: "open", test: "2027-03-06", from: "2026-12-10T10:00", until: "2027-01-27T15:00" }],
    ["toeic", "2027-02-10T09:00", { key: "closed", test: "2027-02-14" }],
    ["toeic", "2027-03-15T00:00", { key: "pending", test: "2027-04-18" }],
    ["toeic", "2027-12-19T00:00", { key: "over" }],
    ["itpassport", "2027-01-18T23:59", { key: "paused", pause: "2026-12-28", reopen: "2027-01-12", resume: "2027-01-19" }],
    ["itpassport", "2027-01-19T00:00", { key: "beforeChange", change: "2027-04" }],
    ["itpassport", "2027-04-01T00:00", { key: "allYear" }],
    ["eiken", "2027-03-18T23:59", { key: "next", test: "2027-05-30", from: "2027-03-19", until: "2027-05-06" }],
    ["eiken", "2027-05-06T23:59", { key: "open", test: "2027-05-30", from: "2027-03-19", until: "2027-05-06" }],
    ["eiken", "2027-05-07T00:00", { key: "next", test: "2027-10-03", from: "2027-06-29", until: "2027-09-06" }],
    ["eiken", "2027-12-14T00:00", { key: "closed", test: "2028-01-23" }],
    ["eiken", "2028-01-24T00:00", { key: "over" }],
  ])("%s at %s", (exam, now, lead) => {
    expect(leadAt(exam, now)).toEqual(lead);
  });
});

describe("visible sections", () => {
  const keysAt = (exam: ExamId, now: JstMoment) => visibleSections(EXAM_DATES[exam].sections, now).map(({ key }) => key);

  it("shows everything today", () => {
    for (const exam of EXAM_IDS) expect(visibleSections(EXAM_DATES[exam].sections, "2026-12-26T09:00")).toEqual(EXAM_DATES[exam].sections);
  });

  it("drops rows and dates once they are over", () => {
    const [tests, later] = visibleSections(EXAM_DATES.toeic.sections, "2027-05-17T00:00");
    expect(later).toBeUndefined();
    expect(tests).toMatchObject({ key: "later", dates: expect.not.arrayContaining(["2027-04-18", "2027-05-16"]) });
    expect(keysAt("jlpt", "2027-03-01T00:00")).toEqual(["tests"]);
    expect(keysAt("itpassport", "2027-01-28T18:59")).toEqual(["siteChange"]);
    expect(keysAt("itpassport", "2027-01-28T19:00")).toEqual([]);
    expect(keysAt("eiken", "2027-02-24T09:59")).toEqual(["tests", "scbt", "fees"]);
    expect(keysAt("eiken", "2027-02-24T10:00")).toEqual(["tests", "fees"]);
  });
});
