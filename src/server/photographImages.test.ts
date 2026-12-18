import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { validateContent } from "@/content/validate";
import type { Content, Passage, Question } from "@/content/model";
import { LOCAL_IMAGE_IDS } from "@/content/localImages";
import { gradeAndSaveMockExam, loadMockExam } from "./mockContent";
import { revealScene } from "./practiceActions";
import { gradeAnswer, loadPracticeSet, loadQuestionScene } from "./practiceContent";

async function paperKeyOf(mockId: string): Promise<string> {
  const loaded = await loadMockExam(mockId);
  if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
  return loaded.paper.key;
}

function gradedOf<T extends { kind: string } | null>(submission: T): Extract<T, { kind: "graded" }> {
  if (submission?.kind !== "graded") throw new Error(`expected a graded submission, got ${submission?.kind ?? "null"}`);
  return submission as Extract<T, { kind: "graded" }>;
}

let sample: Content;
let photographs: Question[];
let scenes: Map<string, Passage>;

beforeAll(async () => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  expect(errors).toEqual([]);
  sample = content;
  photographs = content.questions.filter((question) => question.questionType === "toeic_photographs" && question.isActive);
  scenes = new Map(content.passages.map((passage) => [passage.id, passage]));
});

function sceneOf(question: Question): string {
  const body = question.group ? scenes.get(question.group.id)?.body : null;
  if (!body) throw new Error(`${question.id} has no written scene`);
  return body;
}

function spokenTextOf(question: Question): string[] {
  const transcript = question.group ? scenes.get(question.group.id)?.transcript : null;
  return [...question.choices, ...(transcript ? [transcript] : [])];
}

function expectWithheld(payload: unknown, questions: readonly Question[]) {
  const serialized = JSON.stringify(payload);
  for (const question of questions) {
    expect(serialized).not.toContain(sceneOf(question).slice("Photograph Scene: ".length, 60));
    for (const spoken of spokenTextOf(question)) expect(serialized).not.toContain(spoken);
    expect(serialized).not.toContain(question.explanations.en ?? "never");
  }
}

describe("TOEIC Part 1 picture content", () => {
  it("links each of the six free Part 1 questions to its own picture", () => {
    expect(photographs.map((question) => question.id)).toEqual(LOCAL_IMAGE_IDS);
    for (const question of photographs) {
      expect(question.imageId).toBe(question.id);
      expect(question.isFree).toBe(true);
      expect(question.group?.id).toMatch(/^TOEIC-LIS-G0(49|5[0-4])$/);
    }
    const imageRows = [...sample.questions, ...sample.passages].filter((record) => record.imageId !== null);
    expect(imageRows.map((record) => record.id)).toEqual(LOCAL_IMAGE_IDS);
  });
});

describe("TOEIC Part 1 practice before answering", () => {
  it("sends the picture without the written scene, the spoken statements or the answer", async () => {
    const set = await loadPracticeSet({ exam: "toeic", level: "all", section: "LIS", questionTypes: ["toeic_photographs"] });
    expect(set.questions.map((question) => question.id)).toEqual(LOCAL_IMAGE_IDS);
    for (const question of set.questions) {
      expect(question.imageId).toBe(question.id);
      expect(question.passage).toEqual({ id: expect.stringMatching(/^TOEIC-LIS-G/), body: null });
      expect(question.choices).toEqual(["", "", "", ""]);
      expect(question.audioId).toBe(question.passage?.id);
      expect(question.stem).toBe("Look at the photograph scene and select the statement that best describes it.");
    }
    expectWithheld(set, photographs);
  });

  it("keeps other listening parts unchanged", async () => {
    const set = await loadPracticeSet({ exam: "toeic", level: "all", section: "LIS", questionTypes: ["toeic_question_response"] });
    expect(set.questions.length).toBeGreaterThan(0);
    expect(set.questions.every((question) => question.imageId === null)).toBe(true);
    expect(set.questions.every((question) => question.choices.every((choice) => choice.length > 0))).toBe(true);
  });
});

describe("TOEIC Part 1 written scene on request", () => {
  it("returns the written scene of a picture question when the learner asks for it", async () => {
    for (const question of photographs) {
      expect(await loadQuestionScene(question.id)).toBe(sceneOf(question));
    }
  });

  it("returns nothing for questions without a bundled picture", async () => {
    expect(await loadQuestionScene("TOEIC-LIS-0001")).toBeNull();
    expect(await loadQuestionScene("TOEIC-REA-0081")).toBeNull();
    expect(await loadQuestionScene("TOEIC-LIS-9999")).toBeNull();
  });

  it("validates question ids in revealScene and returns nothing for passages or malformed input", async () => {
    expect(await revealScene("TOEIC-LIS-0085")).toBe(sceneOf(photographs[0]));
    expect(await revealScene("TOEIC-LIS-G049")).toBeNull();
    expect(await revealScene("../TOEIC-LIS-0085")).toBeNull();
    expect(await revealScene(null)).toBeNull();
  });
});

describe("TOEIC Part 1 practice after answering", () => {
  it("returns the statements, the written scene and the script with the explanation", async () => {
    const question = photographs[0];
    const graded = await gradeAnswer(question.id, question.answer === 1 ? 2 : 1, "zh");
    expect(graded).toMatchObject({
      correct: false,
      answer: question.answer,
      choices: question.choices,
      scene: sceneOf(question),
      explanation: question.explanations.zh,
      explanationLanguage: "zh",
    });
    expect(graded?.transcript).toContain(question.choices[question.answer - 1]);
  });

  it("adds no scene for questions whose passage is already on screen", async () => {
    const graded = await gradeAnswer("TOEIC-REA-0081", 1, "en");
    expect(graded?.scene).toBeNull();
    expect(graded?.choices.length).toBeGreaterThan(0);
  });
});

describe("TOEIC Part 1 in the mock exam", () => {
  it("shows the picture in both modes without the written scene or the spoken statements", async () => {
    const loaded = await loadMockExam("toeic-01");
    if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
    const questions = loaded.paper.parts.flatMap((part) => part.questions);
    const part1 = questions.filter((question) => question.questionType === "toeic_photographs");
    expect(part1.map((question) => [question.position, question.id])).toEqual(LOCAL_IMAGE_IDS.map((id, index) => [index + 1, id]));
    for (const question of part1) {
      expect(question).toMatchObject({ imageId: question.id, passage: null, choices: ["", "", "", ""] });
    }
    expect(questions.filter((question) => question.imageId !== null)).toHaveLength(6);
    expectWithheld(loaded, photographs);
  });

  it("puts the picture, the written scene and the statements in the review after submitting", async () => {
    const answers = Object.fromEntries(photographs.map((question) => [question.id, question.answer]));
    const graded = gradedOf(
      await gradeAndSaveMockExam({ mockId: "toeic-01", answers, mode: "exam", locale: "vi", sessionId: null, paperKey: await paperKeyOf("toeic-01") }),
    );
    const review = graded.review.filter((item) => LOCAL_IMAGE_IDS.includes(item.questionId)) ?? [];
    expect(review).toHaveLength(6);
    for (const item of review) {
      const question = photographs.find((candidate) => candidate.id === item.questionId)!;
      expect(item).toMatchObject({
        imageId: question.id,
        passage: sceneOf(question),
        choices: question.choices,
        correct: true,
        explanationLanguage: "vi",
      });
    }
  });
});
