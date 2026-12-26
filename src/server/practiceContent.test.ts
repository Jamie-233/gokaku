import { afterEach, describe, expect, it, vi } from "vitest";
import { createServiceClient } from "./admin";
import { countQuestionTypes, countQuestions, gradeAnswer, loadExamFacts, loadHomeQuestion, loadPracticeSet } from "./practiceContent";

vi.mock("./admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("./admin")>()), createServiceClient: vi.fn(() => null) }));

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

describe("sample question on the home page", () => {
  type Row = { data: unknown; error: { message: string } | null };

  function databaseFinds(row: Row, activeQuestions: number) {
    const count = { count: activeQuestions, error: null };
    const query = {
      select: () => query,
      eq: () => query,
      is: () => query,
      maybeSingle: async () => row,
      then: (...handlers: Parameters<Promise<typeof count>["then"]>) => Promise.resolve(count).then(...handlers),
    };
    vi.mocked(createServiceClient).mockReturnValue({ from: () => query } as unknown as ReturnType<typeof createServiceClient>);
  }

  afterEach(() => {
    vi.mocked(createServiceClient).mockReset().mockReturnValue(null);
  });

  it("loads a free standalone question without its answer", async () => {
    const question = await loadHomeQuestion("TOEIC-REA-0004");
    expect(question).toMatchObject({ id: "TOEIC-REA-0004", choices: ["Although", "Unless", "Because", "Despite"] });
    expect(JSON.stringify(question)).not.toMatch(/answer|explanation/i);
    expect(await loadHomeQuestion("TOEIC-REA-0081")).toBeNull();
  });

  it("leaves out a question that was switched off", async () => {
    databaseFinds({ data: null, error: null }, 1720);
    expect(await loadHomeQuestion("TOEIC-REA-0004")).toBeNull();
  });

  it("fails on a database error, so that the last good page stays online", async () => {
    databaseFinds({ data: null, error: { message: "refused" } }, 1720);
    await expect(loadHomeQuestion("TOEIC-REA-0004")).rejects.toThrow("unavailable");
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

  it("adds the tested library word with examples only after grading", async () => {
    const graded = await gradeAnswer("N5-VOC-0003", 1, "vi");
    expect(graded?.terms?.focus).toEqual(["N5-WORD-0025"]);
    expect(graded?.terms?.entries[0]).toMatchObject({ title: "学校", reading: "がっこう", examples: [{ audioId: "N5-WORD-0025-EX1" }] });
    expect((await gradeAnswer("N5-VOC-0003", 1, "vi", "trial"))?.terms).toBeNull();
    const set = await loadPracticeSet({ exam: "jlpt", level: "n5", section: "VOC", questionTypes: null });
    expect(JSON.stringify(set)).not.toContain("N5-WORD-");
  });

  it("keeps older questions without details working", async () => {
    const graded = await gradeAnswer("TOEIC-REA-0001", 1, "ja");
    expect(graded).toMatchObject({ correct: true, optionNotes: null, evidence: [] });
  });
});

describe("exam facts on the home page", () => {
  type Count = { count: number | null; error: { message: string } | null };

  function databaseReturns(results: Record<"questions" | "mocks", () => Promise<Count>>) {
    const from = (table: "questions" | "mocks") => {
      const query = { select: () => query, eq: () => query, then: (...handlers: Parameters<Promise<Count>["then"]>) => results[table]().then(...handlers) };
      return query;
    };
    vi.mocked(createServiceClient).mockReturnValue({ from } as unknown as ReturnType<typeof createServiceClient>);
  }

  const counted = (count: number) => async () => ({ count, error: null });
  const refused = async () => ({ count: null, error: { message: "refused" } });
  const unreachable = async () => {
    throw new Error("unreachable");
  };

  afterEach(() => {
    vi.mocked(createServiceClient).mockReset().mockReturnValue(null);
  });

  it("counts the active questions and mock exams of one exam", async () => {
    databaseReturns({ questions: counted(1720), mocks: counted(15) });
    expect(await loadExamFacts("jlpt")).toEqual({ questions: 1720, mocks: 15 });
  });

  it.each([
    ["the question count is refused", refused, counted(15)],
    ["the mock count is refused", counted(1720), refused],
    ["the database cannot be reached", unreachable, unreachable],
  ])("fails instead of showing a wrong number when %s", async (_, questions, mocks) => {
    databaseReturns({ questions, mocks });
    await expect(loadExamFacts("jlpt")).rejects.toThrow(/unavailable|unreachable/);
  });

  it("counts the sample content without a database", async () => {
    expect((await loadExamFacts("toeic")).questions).toBeGreaterThan(0);
    expect(await loadExamFacts("eiken")).toEqual({ questions: 0, mocks: 0 });
  });
});
