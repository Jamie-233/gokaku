import { describe, expect, it } from "vitest";
import { countQuestionTypes, countQuestions, gradeAnswer, loadHomeQuestion, loadPracticeSet } from "./practiceContent";

describe("countQuestions", () => {
  it("counts the active sample questions of each section", async () => {
    const counts = await countQuestions("n5");
    expect(counts.VOC).toBeGreaterThan(0);
    expect(counts.GRA).toBeGreaterThan(0);
    expect(counts.LIS).toBe(0);
  });

  it("reports zero for a level without questions", async () => {
    expect(await countQuestions("n3")).toEqual({ VOC: 0, GRA: 0, REA: 0, LIS: 0 });
  });
});

describe("TOEIC practice by part", () => {
  it("loads only the question types of the requested part", async () => {
    const set = await loadPracticeSet({ exam: "toeic", level: "all", section: "REA", questionTypes: ["toeic_incomplete_sentences"] });
    expect(set.questions.length).toBeGreaterThan(0);
    expect(set.questions.every((question) => question.questionType === "toeic_incomplete_sentences")).toBe(true);
    expect(set.questions.every((question) => question.id.startsWith("TOEIC-REA-"))).toBe(true);
  });

  it("attaches the passage to Part 7 questions", async () => {
    const set = await loadPracticeSet({
      exam: "toeic",
      level: "all",
      section: "REA",
      questionTypes: ["toeic_single_passages", "toeic_multiple_passages"],
    });
    expect(set.questions.length).toBeGreaterThan(0);
    expect(set.questions.every((question) => Boolean(question.passage?.body))).toBe(true);
  });

  it("keeps TOEIC questions out of JLPT sets", async () => {
    const set = await loadPracticeSet({ exam: "jlpt", level: "n5", section: "REA", questionTypes: null });
    expect(set.questions.some((question) => question.id.startsWith("TOEIC-"))).toBe(false);
  });

  it("counts questions per type for one exam", async () => {
    const counts = await countQuestionTypes("toeic", "all");
    expect(counts.toeic_question_response).toBeGreaterThan(0);
    expect(Object.keys(counts).every((type) => type.startsWith("toeic_"))).toBe(true);
  });

  it("grades a free TOEIC question with an explanation in the reader's language", async () => {
    const graded = await gradeAnswer("TOEIC-REA-0001", 1, "ja");
    expect(graded).toMatchObject({ correct: true, answer: 1, explanationLanguage: "ja" });
  });
});

describe("homepage trial question", () => {
  it("loads a free standalone question without its answer", async () => {
    const question = await loadHomeQuestion("TOEIC-REA-0004");
    expect(question).toMatchObject({ id: "TOEIC-REA-0004", choices: ["Although", "Unless", "Because", "Despite"] });
    expect(JSON.stringify(question)).not.toMatch(/answer|explanation/i);
    expect(await loadHomeQuestion("TOEIC-REA-0081")).toBeNull();
  });
});

describe("explanation details", () => {
  it("returns the notes for the wrong options and the passage evidence only after grading", async () => {
    const graded = await gradeAnswer("TOEIC-REA-0081", 1, "ja");
    expect(graded?.optionNotes).toMatchObject({ 1: expect.any(String), 2: expect.any(String), 4: expect.any(String) });
    expect(graded?.evidence[0]).toContain("summit in Zurich");
    const set = await loadPracticeSet({ exam: "toeic", level: "all", section: "REA", questionTypes: ["toeic_single_passages"] });
    const before = set.questions.find((question) => question.id === "TOEIC-REA-0081");
    expect(before).toBeDefined();
    expect(Object.keys(before!)).not.toEqual(expect.arrayContaining(["optionNotes"]));
    expect(Object.keys(before!)).not.toEqual(expect.arrayContaining(["evidence"]));
  });

  it("keeps older questions without details working", async () => {
    const graded = await gradeAnswer("TOEIC-REA-0001", 1, "ja");
    expect(graded).toMatchObject({ correct: true, optionNotes: null, evidence: [] });
  });
});
