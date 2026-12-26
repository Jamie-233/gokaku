import { describe, expect, it } from "vitest";
import { EXAMS } from "@/domain/exams";
import { emptyProgress, jstDay, type Progress, type ReviewItem } from "@/practice/progress";
import { summarizeCloudStudy, type CloudStudy } from "./cloudStudyModel";
import { monsterStep, studyTarget, todayView, type TodayInput } from "./todayView";

const NOW = Date.parse("2026-12-26T03:00:00Z");
const HOUR = 60 * 60 * 1000;

function review(questionId: string, dueAt: number, level = "n2"): ReviewItem {
  const snapshot = { stem: "", choices: ["1", "2", "3", "4"], answer: 1, explanation: "", passage: null };
  return { questionId, level, section: "GRA", stage: 0, dueAt, misses: 1, answeredAt: dueAt - 4 * HOUR, snapshot };
}

function progressOf(fields: Partial<Progress>): Progress {
  return { ...emptyProgress, ...fields };
}

function view(fields: Partial<TodayInput>) {
  return todayView({ exam: "jlpt", now: NOW, progress: emptyProgress, cloud: null, goal: null, resumeHref: null, diagnosed: null, counts: {}, ...fields });
}

const SOLVED_N2 = progressOf({ solved: { "N2-GRA-0001": true }, solvedAt: { "N2-GRA-0001": NOW - HOUR }, days: { [jstDay(NOW)]: 4 } });

describe("todayView", () => {
  it("asks for an exam when none is active", () => {
    expect(view({ exam: null })).toEqual({ kind: "pick" });
  });

  it("sends a newcomer straight into the first set, never the level check", () => {
    expect(view({})).toMatchObject({ kind: "first", target: "n2", today: 0, href: EXAMS.jlpt.firstSet?.("n2") });
    expect(view({ exam: "toeic" })).toMatchObject({ kind: "first", href: EXAMS.toeic.firstSet?.("700") });
    const goal = { target: "n4", stage: null, focus: null } as const;
    expect(view({ goal })).toMatchObject({ kind: "first", target: "n4", href: EXAMS.jlpt.firstSet?.("n4") });
  });

  it("keeps an exam new while another exam already has records", () => {
    const progress = progressOf({ solved: { "TOEIC-REA-0001": true }, reviews: { "TOEIC-REA-0002": review("TOEIC-REA-0002", NOW - HOUR, "all") } });
    expect(view({ progress })).toMatchObject({ kind: "first" });
    expect(view({ progress, exam: "toeic" })).toMatchObject({ kind: "review", due: 1, href: "/toeic/mistakes/review" });
  });

  it("puts due mistakes before an unfinished set and before new questions", () => {
    const progress = { ...SOLVED_N2, reviews: { "N2-GRA-0002": review("N2-GRA-0002", NOW - 1), "N2-GRA-0003": review("N2-GRA-0003", NOW + HOUR) } };
    expect(view({ progress, resumeHref: "/jlpt/n2/practice/gra?set=10" })).toMatchObject({ kind: "review", due: 1, today: 4, href: "/jlpt/mistakes/review" });
  });

  it("returns to an unfinished short set but not to a full practice list or another goal", () => {
    expect(view({ progress: SOLVED_N2, resumeHref: "/jlpt/n2/practice/gra?set=10&round=3" })).toMatchObject({ kind: "resume", href: "/jlpt/n2/practice/gra?set=10&round=3" });
    expect(view({ progress: SOLVED_N2, resumeHref: "/jlpt/n2/practice/gra" })).toMatchObject({ kind: "set" });
    const goal = { target: "n3", stage: null, focus: null } as const;
    expect(view({ progress: SOLVED_N2, goal, resumeHref: "/jlpt/n2/practice/gra?set=10" })).toMatchObject({ kind: "set", target: "n3" });
  });

  it("offers the next set for the focus and moves to a new round after ten answers", () => {
    const goal = { target: "n2", stage: null, focus: "lis" } as const;
    expect(view({ progress: SOLVED_N2, goal })).toMatchObject({ kind: "set", today: 4, href: "/jlpt/n2/practice/lis?set=10" });
    expect(view({ progress: { ...SOLVED_N2, days: { [jstDay(NOW)]: 10 } }, goal })).toMatchObject({ today: 10, href: "/jlpt/n2/practice/lis?set=10&round=1" });
  });

  it("uses account records on a device without local ones", () => {
    const cloud: CloudStudy = {
      answeredToday: 6,
      latest: { jlpt: { questionId: "N3-VOC-0001", answeredAt: NOW - HOUR } },
      mistakes: [{ questionId: "N3-VOC-0001", dueAt: NOW + 3 * HOUR }],
    };
    expect(view({ cloud })).toMatchObject({ kind: "set", target: "n3", today: 6 });
    expect(view({ cloud: { ...cloud, mistakes: [{ questionId: "N3-VOC-0002", dueAt: NOW }] } })).toMatchObject({ kind: "review", due: 1 });
  });

  it("counts only the due mistakes that the signed-in review page can open", () => {
    const progress = { ...SOLVED_N2, reviews: { "N2-GRA-0002": review("N2-GRA-0002", NOW - 1) } };
    expect(view({ progress, cloud: { answeredToday: 4, latest: {}, mistakes: [] } })).toMatchObject({ kind: "set" });
  });

  it("picks the next section set for single-level and multi-level non-JLPT exams from EXAMS", () => {
    const tempExams = {
      ...EXAMS,
      itpassport: {
        ...EXAMS.itpassport,
        firstSet: () => "/itpassport/practice/str?set=10",
      },
    };
    expect(
      todayView(
        { exam: "itpassport", now: NOW, progress: emptyProgress, cloud: null, goal: null, resumeHref: null, diagnosed: null, counts: {} },
        tempExams,
      ),
    ).toMatchObject({ kind: "first", target: null, href: "/itpassport/practice/str?set=10" });

    const itProgress = progressOf({
      solved: { "ITPASS-STR-0001": true },
      solvedAt: { "ITPASS-STR-0001": NOW - HOUR },
      reviews: {
        "ITPASS-MGT-0001": { ...review("ITPASS-MGT-0001", NOW + HOUR, "all"), section: "MGT", misses: 3 },
      },
      days: { [jstDay(NOW)]: 10 },
    });
    expect(view({ exam: "itpassport", progress: itProgress })).toMatchObject({
      kind: "set",
      target: null,
      href: "/itpassport/practice/mgt?set=10&round=1",
    });

    const eikenProgress = progressOf({
      solved: { "EIKEN-PRE2-REA-0001": true },
      solvedAt: { "EIKEN-PRE2-REA-0001": NOW - HOUR },
      reviews: {
        "EIKEN-PRE2-WRI-0001": { ...review("EIKEN-PRE2-WRI-0001", NOW + HOUR, "pre2"), section: "WRI", misses: 3 },
      },
      days: { [jstDay(NOW)]: 4 },
    });
    expect(view({ exam: "eiken", progress: eikenProgress })).toMatchObject({
      kind: "set",
      href: "/eiken/pre2/practice/wri?set=10",
    });
  });
});

describe("account schedule", () => {
  it("follows the account's due time over a different one saved in this browser", () => {
    const progress = { ...SOLVED_N2, reviews: { "N2-GRA-0002": review("N2-GRA-0002", NOW - 1) } };
    const cloud: CloudStudy = { answeredToday: 4, latest: {}, mistakes: [{ questionId: "N2-GRA-0002", dueAt: NOW + 24 * HOUR }] };
    expect(view({ progress, cloud })).toMatchObject({ kind: "set" });
  });
});

describe("studyTarget", () => {
  it("prefers the saved goal, then the latest practised level, then the starting target", () => {
    expect(studyTarget("jlpt", emptyProgress, null, null)).toBe("n2");
    const progress = progressOf({ solved: { "N5-VOC-0001": true, "N3-VOC-0001": true }, solvedAt: { "N5-VOC-0001": NOW, "N3-VOC-0001": NOW - HOUR } });
    expect(studyTarget("jlpt", progress, null, "skip")).toBe("n5");
    expect(studyTarget("jlpt", progress, null, { target: "n1", stage: null, focus: null })).toBe("n1");
  });
});

describe("monsterStep", () => {
  it("is fat before the first answer and thin once ten are done", () => {
    expect([0, 1, 4, 5, 9, 10, 25].map(monsterStep)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

describe("summarizeCloudStudy", () => {
  it("counts today in Japan time and keeps the latest answer of each exam", () => {
    const attempts = [
      { questionId: "N2-GRA-0002", answeredAt: Date.parse("2026-12-25T15:00:00Z") },
      { questionId: "N2-GRA-0001", answeredAt: Date.parse("2026-12-25T14:59:59Z") },
      { questionId: "TOEIC-REA-0001", answeredAt: Date.parse("2026-12-20T00:00:00Z") },
    ];
    expect(summarizeCloudStudy(attempts, [], NOW)).toEqual({ answeredToday: 1, latest: { jlpt: attempts[0], toeic: attempts[2] }, mistakes: [] });
  });
});
