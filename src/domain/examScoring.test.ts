import { describe, expect, it } from "vitest";
import { EXAM_SCORING, GUIDE_EXAMS, TOEIC_OVERVIEW_FAQ, parseGuideExam, type GuideExam, type ScoringTableKey } from "./examScoring";
import { EXAM_IDS, EXAMS } from "./exams";

const OFFICIAL_HOSTS: Partial<Record<GuideExam, readonly string[]>> = {
  toeic: ["www.iibc-global.org", "www.ets.org"],
  itpassport: ["www3.jitec.ipa.go.jp", "www.ipa.go.jp"],
  eiken: ["www.eiken.or.jp"],
};

function assertOfficialUrl(exam: GuideExam, raw: string) {
  const parsed = new URL(raw);
  expect(parsed.protocol).toBe("https:");
  expect(parsed.host).not.toBe("gokaku.me");
  const hosts = OFFICIAL_HOSTS[exam];
  if (hosts) expect(hosts).toContain(parsed.host);
}

function column(exam: keyof typeof EXAM_SCORING, key: ScoringTableKey, index: number) {
  const table = EXAM_SCORING[exam].tables.find((candidate) => candidate.key === key);
  return table?.rows.map(({ cells }) => cells[index]) ?? [];
}

function sum(cells: ReturnType<typeof column>): number {
  return cells.reduce((total, cell) => total + ("value" in cell ? cell.value : 0), 0);
}

function outcomes(exam: keyof typeof EXAM_SCORING): boolean[] {
  return [0, 1].map((person) => EXAM_SCORING[exam].example.every(({ min, scores }) => min === null || scores[person] >= min));
}

describe("exam scoring data", () => {
  it("covers every registered exam that has no page of its own", () => {
    expect([...GUIDE_EXAMS, "jlpt"].sort()).toEqual([...EXAM_IDS].sort());
    expect(parseGuideExam("jlpt")).toBeNull();
    expect(parseGuideExam("unknown")).toBeNull();
  });

  it.each(GUIDE_EXAMS)("%s cites official pages with a check date and matching columns", (exam) => {
    const { sources, checkedOn, tables, faq } = EXAM_SCORING[exam];
    for (const { url } of sources) assertOfficialUrl(exam, url);
    expect(checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const { columns, rows } of tables) {
      for (const { cells } of rows) expect(cells).toHaveLength(columns.length - 1);
    }
    expect(new Set(faq.map(({ key }) => key)).size).toBe(faq.length);
    expect(faq.filter((entry) => entry.sources.length === 0)).toHaveLength(EXAMS[exam].status === "live" ? 0 : 1);
    for (const source of faq.flatMap((entry) => entry.sources)) expect(sources).toContainEqual(source);
  });

  it("attaches official sources to every TOEIC overview FAQ item", () => {
    expect(TOEIC_OVERVIEW_FAQ.length).toBeGreaterThan(0);
    expect(new Set(TOEIC_OVERVIEW_FAQ.map(({ key }) => key)).size).toBe(TOEIC_OVERVIEW_FAQ.length);
    for (const { sources } of TOEIC_OVERVIEW_FAQ) {
      expect(sources.length).toBeGreaterThan(0);
      for (const { url } of sources) assertOfficialUrl("toeic", url);
    }
  });

  it("keeps the TOEIC totals and an example without a verdict", () => {
    expect(sum(column("toeic", "toeicSections", 0))).toBe(200);
    expect(sum(column("toeic", "toeicParts", 0))).toBe(200);
    expect(EXAM_SCORING.toeic.facts).toMatchObject({ totalMin: 10, totalMax: 990 });
    const [listening, reading, total] = EXAM_SCORING.toeic.example;
    for (const person of [0, 1]) expect(listening.scores[person] + reading.scores[person]).toBe(total.scores[person]);
    expect(EXAM_SCORING.toeic.example.every(({ min }) => min === null)).toBe(true);
  });

  it("keeps the IT Passport question counts and shows one field failing a sufficient total", () => {
    expect(sum(column("itpassport", "itpassportCurrent", 0))).toBe(100);
    expect(sum(column("itpassport", "itpassportCurrent", 1))).toBe(92);
    expect(sum(column("itpassport", "itpassportNext", 0))).toBe(100);
    const total = EXAM_SCORING.itpassport.example.find(({ label }) => label === "total");
    expect(total?.scores[0]).toBe(total?.scores[1]);
    expect(outcomes("itpassport")).toEqual([true, false]);
  });

  it("keeps the published Eiken pass marks and fails the higher first-stage score", () => {
    expect(column("eiken", "eikenPassMarks", 0).map((cell) => "mark" in cell && [cell.mark, cell.max])).toEqual([
      [2028, 2550], [1792, 2250], [1520, 1950], [1402, 1875], [1322, 1800], [1103, 1650], [622, 1000], [419, 850],
    ]);
    expect(column("eiken", "eikenPassMarks", 1).map((cell) => ("mark" in cell ? cell.mark : null))).toEqual([
      602, 512, 460, 427, 406, 353, null, null,
    ]);
    const { example } = EXAM_SCORING.eiken;
    for (const person of [0, 1]) {
      expect(example.slice(0, 3).reduce((total, { scores }) => total + scores[person], 0)).toBe(example[3].scores[person]);
    }
    expect(outcomes("eiken")).toEqual([true, false]);
  });
});
