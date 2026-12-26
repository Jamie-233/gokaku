import { describe, expect, it } from "vitest";
import { GOAL_OPTIONS, supportsGoal } from "../practice/studyGoal";
import { EXAM_CATEGORIES, EXAM_IDS, EXAMS, type ExamCategory, type ExamId } from "./exams";
import { categoriesOf, examTargets, orderedExams, searchExams, targetHref, type ExamCard, type ExamStatuses } from "./examUi";

function statusesOf(live: readonly ExamId[]): ExamStatuses {
  return Object.fromEntries(EXAM_IDS.map((exam) => [exam, live.includes(exam) ? "live" : "coming_soon"])) as ExamStatuses;
}

const JLPT_ONLY: ExamStatuses = statusesOf(["jlpt"]);
const JLPT_AND_TOEIC: ExamStatuses = statusesOf(["jlpt", "toeic"]);
const OTHER_EXAMS = EXAM_IDS.filter((exam) => exam !== "jlpt" && exam !== "toeic");

function card(id: string, name: string, fullName: string, category: ExamCategory, extra: Partial<ExamCard> = {}): ExamCard {
  return { id: id as ExamId, category, live: true, name, fullName, scale: "", rule: "", facts: null, targets: [], terms: [], ...extra };
}

const registered = (id: ExamId, name: string, fullName: string): ExamCard =>
  card(id, name, fullName, EXAMS[id].category, { live: EXAMS[id].status === "live", targets: examTargets(id), terms: EXAMS[id].searchTerms });

const TWELVE: ExamCard[] = [
  registered("jlpt", "JLPT", "日本语能力测试"),
  registered("toeic", "TOEIC", "托业听力与阅读"),
  registered("itpassport", "IT Passport", "日本信息技术基础考试"),
  registered("eiken", "英检", "实用英语技能检定"),
  card("exam5", "HSK", "汉语水平考试", "language"),
  card("exam6", "TOPIK", "韩国语能力考试", "language"),
  card("exam7", "基本情報", "基本情報技術者試験", "it"),
  card("exam8", "SG", "情報セキュリティマネジメント試験", "it"),
  card("exam9", "簿記", "日商簿記検定", "finance", { targets: [{ value: "3kyu", label: "3級", href: "/exam9/3kyu" }] }),
  card("exam10", "FP", "ファイナンシャル・プランニング技能検定", "finance"),
  card("exam11", "宅建", "宅地建物取引士", "qualification"),
  card("exam12", "証券外務員", "証券外務員資格試験", "qualification", { live: false }),
];

const found = (query: string) => searchExams(query, TWELVE).map(({ card: { name }, target }) => (target ? `${name} ${target.label}` : name));

describe("orderedExams", () => {
  it("puts TOEIC first and JLPT right after it as an equal exam for Japanese", () => {
    expect(orderedExams("ja", JLPT_AND_TOEIC)).toEqual({ live: ["toeic", "jlpt"], upcoming: OTHER_EXAMS });
  });

  it("puts JLPT first for the other languages", () => {
    for (const locale of ["en", "zh", "vi"]) {
      expect(orderedExams(locale, JLPT_AND_TOEIC)).toEqual({ live: ["jlpt", "toeic"], upcoming: OTHER_EXAMS });
    }
  });

  it("never lists an exam that is not open as live", () => {
    expect(orderedExams("ja", JLPT_ONLY)).toEqual({ live: ["jlpt"], upcoming: ["toeic", ...OTHER_EXAMS] });
  });

  it("lists every registered exam once", () => {
    for (const locale of ["ja", "zh"]) {
      const { live, upcoming } = orderedExams(locale);
      expect([...live, ...upcoming].toSorted()).toEqual([...EXAM_IDS].toSorted());
    }
  });
});

describe("categoriesOf", () => {
  it("shows only categories that contain an exam, in the registry order", () => {
    expect(categoriesOf([...TWELVE].reverse())).toEqual(["language", "it", "finance", "qualification"]);
    expect(categoriesOf([...TWELVE, card("exam13", "EJU", "日本留学試験", "admission")])).toEqual(EXAM_CATEGORIES);
    expect(categoriesOf([])).toEqual([]);
  });
});

describe("searchExams", () => {
  it("finds an exam by its name, full name or another term", () => {
    expect(found("toeic")).toEqual(["TOEIC"]);
    expect(found("ＴＯＥＩＣ")).toEqual(["TOEIC"]);
    expect(found("宅地建物")).toEqual(["宅建"]);
    expect(found("托业")).toEqual(["TOEIC"]);
    expect(found("ファイナンシャルプランニング")).toEqual(["FP"]);
    expect(found("tieng nhat")).toEqual(["JLPT"]);
  });

  it("finds a level alone or next to the exam in either order", () => {
    for (const query of ["N2", "n2", "日语 n2", "N2 日语", "JLPT N2", "jlpt-n2", "日本語能力試験Ｎ２"]) expect(found(query)).toEqual(["JLPT N2"]);
    expect(found("toeic 700")).toEqual(["TOEIC 700"]);
    expect(found("簿記3級")).toEqual(["簿記 3級"]);
  });

  it("does not match a level of another exam", () => {
    expect(found("toeic n2")).toEqual([]);
    expect(found("n6")).toEqual([]);
  });

  it("links a level to its page", () => {
    expect(searchExams("n2", TWELVE)[0].target?.href).toBe("/jlpt/n2");
  });

  it("finds upcoming exams without opening them", () => {
    const cards = [
      ...TWELVE,
      card("exam13", "情報処理安全確保支援士", "情報処理安全確保支援士試験", "it", { live: false, terms: ["sc exam", "支援士"] }),
    ];
    for (const query of ["証券", "支援士", "sc exam"]) {
      const matches = searchExams(query, cards);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({ target: null, card: { live: false } });
    }
  });

  it("returns nothing for an empty or unknown query", () => {
    for (const query of ["", "  ", "・", "zzz"]) expect(found(query)).toEqual([]);
  });
});

describe("exam targets", () => {
  it("links a level to its own page and a score to the exam page", () => {
    expect(targetHref("jlpt", "n2")).toBe("/jlpt/n2");
    expect(targetHref("toeic", "700")).toBe("/toeic");
    expect(examTargets("jlpt")[3]).toEqual({ value: "n2", label: "N2", href: "/jlpt/n2" });
    expect(examTargets("itpassport")).toEqual([]);
  });

  it.each(EXAM_IDS.filter((exam) => EXAMS[exam].status === "live"))("%s has what an open exam needs on the home page", (exam) => {
    const { targets, startingTarget, firstSet, sample } = EXAMS[exam];
    expect(sample).not.toBeNull();
    expect(firstSet).not.toBeNull();
    if (targets.length > 0) expect(targets).toContain(startingTarget);
    if (supportsGoal(exam)) expect(GOAL_OPTIONS[exam].targets).toEqual(expect.arrayContaining([...targets]));
  });
});
