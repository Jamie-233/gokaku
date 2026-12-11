import { describe, expect, it } from "vitest";
import { EXAM_BLUEPRINT, blueprintTotal } from "./examBlueprint.ts";
import type { JlptContent, JlptMockEntry, JlptQuestion } from "./model.ts";
import { assembleMocks, checkMockComposition, type Blueprint } from "./mockComposition.ts";
import { QUESTION_TYPES, type JlptQuestionType } from "./questionTypes.ts";

const blueprint: Blueprint = {
  ...EXAM_BLUEPRINT,
  n5: [
    { type: "kanji_reading", count: 2 },
    { type: "mid_passage", count: 2 },
    { type: "quick_response", count: 1 },
  ],
};

let serial = 0;

function question(type: JlptQuestionType, group: { id: string; order: number } | null = null, isActive = true): JlptQuestion {
  serial += 1;
  const section = QUESTION_TYPES[type].section;
  return {
    id: `N5-${section}-${String(serial).padStart(4, "0")}`,
    exam: "jlpt",
    level: "n5",
    section,
    questionType: type,
    group,
    stem: "",
    choices: ["a", "b", "c"],
    answer: 1,
    explanations: {},
    audioId: null,
    imageId: null,
    isFree: false,
    isActive,
    tags: [],
    source: { file: "content/jlpt/n5/test.csv", row: serial },
  };
}

function mock(mockId: string, questionIds: string[]): JlptMockEntry[] {
  return questionIds.map((questionId, index) => ({
    mockId,
    exam: "jlpt",
    level: "n5",
    position: index + 1,
    questionId,
    source: { file: "content/jlpt/n5/mocks.csv", row: index + 2 },
  }));
}

function bank() {
  const kanji = [question("kanji_reading"), question("kanji_reading"), question("kanji_reading"), question("kanji_reading")];
  const passageA = [question("mid_passage", { id: "N5-REA-G001", order: 1 }), question("mid_passage", { id: "N5-REA-G001", order: 2 })];
  const passageB = [question("mid_passage", { id: "N5-REA-G002", order: 2 }), question("mid_passage", { id: "N5-REA-G002", order: 1 })];
  const passageC = [question("mid_passage", { id: "N5-REA-G003", order: 1 }), question("mid_passage", { id: "N5-REA-G003", order: 2 }), question("mid_passage", { id: "N5-REA-G003", order: 3 })];
  const listening = [question("quick_response"), question("quick_response"), question("quick_response", null, false)];
  return { kanji, passageA, passageB, passageC, listening };
}

function content(questions: JlptQuestion[], mockEntries: JlptMockEntry[] = []): JlptContent {
  return { questions, passages: [], mockEntries };
}

describe("assembleMocks", () => {
  it("builds each set in official order from whole groups, never reusing a question", () => {
    const { kanji, passageA, passageB, passageC, listening } = bank();
    const all = [...kanji, ...passageA, ...passageB, ...passageC, ...listening];
    const { mocks, shortfall, unfit } = assembleMocks(content(all), "n5", 2, blueprint);
    expect(mocks).toEqual([
      [kanji[0].id, kanji[1].id, passageA[0].id, passageA[1].id, listening[0].id],
      [kanji[2].id, kanji[3].id, passageB[1].id, passageB[0].id, listening[1].id],
    ]);
    expect(shortfall).toEqual({});
    expect(unfit).toEqual([]);
    expect(checkMockComposition(content(all, [...mock("n5-01", mocks[0]), ...mock("n5-02", mocks[1])]), blueprint)).toEqual([]);
  });

  it("reports how many questions each type lacks and stops at the last complete set", () => {
    const { kanji, passageA, listening } = bank();
    const { mocks, shortfall } = assembleMocks(content([...kanji, ...passageA, ...listening]), "n5", 3, blueprint);
    expect(mocks).toHaveLength(1);
    expect(shortfall).toEqual({ kanji_reading: 2, mid_passage: 4, quick_response: 1 });
  });

  it("names a type whose groups cannot add up to the official count", () => {
    const { kanji, passageC, listening } = bank();
    const { mocks, shortfall, unfit } = assembleMocks(content([...kanji, ...passageC, ...listening]), "n5", 1, blueprint);
    expect(mocks).toEqual([]);
    expect(shortfall).toEqual({});
    expect(unfit).toEqual(["mid_passage"]);
  });

  it("fills a full official set for every level when the bank is large enough", () => {
    for (const level of ["n1", "n2", "n3", "n4", "n5"] as const) {
      const questions = EXAM_BLUEPRINT[level].flatMap(({ type, count }) =>
        Array.from({ length: count }, () => ({ ...question(type), level })),
      );
      const { mocks } = assembleMocks(content(questions), level, 1);
      expect(mocks[0]).toHaveLength(blueprintTotal(level));
    }
  });
});

describe("checkMockComposition", () => {
  const messages = (questions: JlptQuestion[], entries: JlptMockEntry[]) =>
    checkMockComposition(content(questions, entries), blueprint).map((error) => error.message);

  it("requires the official number of questions per type", () => {
    const { kanji, passageA, listening } = bank();
    expect(messages([...kanji, ...passageA, ...listening], mock("n5-01", [kanji[0].id, passageA[0].id, passageA[1].id, listening[0].id]))).toEqual([
      "n5-01: kanji_reading has 1 questions; the official composition has 2",
    ]);
  });

  it("rejects inactive questions, types the level does not test and the wrong order", () => {
    const { kanji, passageA, listening } = bank();
    const foreign = question("usage");
    const ids = [kanji[0].id, listening[2].id, passageA[0].id, passageA[1].id, kanji[1].id, foreign.id];
    expect(messages([...kanji, ...passageA, ...listening, foreign], mock("n5-01", ids))).toEqual(
      expect.arrayContaining([
        `n5-01: ${listening[2].id} is inactive`,
        `n5-01: ${kanji[1].id} (kanji_reading) is out of the official order`,
        `n5-01: ${foreign.id} is usage, which N5 does not test`,
      ]),
    );
  });

  it("keeps a group whole, contiguous and in group_order", () => {
    const { kanji, passageB, listening } = bank();
    const ids = [kanji[0].id, kanji[1].id, passageB[0].id, passageB[1].id, listening[0].id];
    expect(messages([...kanji, ...passageB, ...listening], mock("n5-01", ids))).toEqual([
      `n5-01: N5-REA-G002 must appear whole, contiguous and in group_order (${passageB[1].id}, ${passageB[0].id})`,
    ]);
  });

  it("does not let two mocks of a level share a question", () => {
    const { kanji, passageA, passageB, listening } = bank();
    const first = [kanji[0].id, kanji[1].id, passageA[0].id, passageA[1].id, listening[0].id];
    const second = [kanji[0].id, kanji[2].id, passageB[1].id, passageB[0].id, listening[1].id];
    expect(messages([...kanji, ...passageA, ...passageB, ...listening], [...mock("n5-01", first), ...mock("n5-02", second)])).toEqual([
      `n5-02: ${kanji[0].id} is already in n5-01`,
    ]);
  });
});
