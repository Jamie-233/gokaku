import { describe, expect, it } from "vitest";
import { answeredQuestion } from "./answeredQuestion";
import type { AnswerResult } from "./session";

const result: AnswerResult = {
  questionId: "N2-LIS-0054",
  choice: 3,
  correct: false,
  answer: 2,
  explanation: "謝ってすぐ閉めるのが自然です。",
  explanationLanguage: "ja",
  transcript: "女：窓、開いてるよ。",
  choices: ["一", "二", "三"],
  scene: null,
};

const listening = {
  id: "N2-LIS-0054",
  level: "n2",
  section: "LIS",
  questionType: "quick_response",
  stem: "（なし。音声のみ）",
  choices: ["一", "二", "三"],
  passage: null,
  audioId: "N2-LIS-G054",
};

describe("answeredQuestion", () => {
  it("saves the choice and the audio of a listening question without a picture", () => {
    const answered = answeredQuestion(listening, result);
    expect(answered).toMatchObject({
      questionId: "N2-LIS-0054",
      questionType: "quick_response",
      correct: false,
      choice: 3,
      snapshot: { answer: 2, audioId: "N2-LIS-G054", transcript: "女：窓、開いてるよ。" },
    });
    expect(answered.snapshot).not.toHaveProperty("imageId");
  });

  it("keeps the picture and the scene text of a picture question", () => {
    const answered = answeredQuestion(
      { ...listening, id: "TOEIC-LIS-0085", questionType: "toeic_photographs", choices: ["", "", ""], audioId: "TOEIC-LIS-G049", imageId: "TOEIC-LIS-0085" },
      { ...result, scene: "A woman examines a floor plan." },
    );
    expect(answered.snapshot).toMatchObject({
      choices: ["一", "二", "三"],
      passage: "A woman examines a floor plan.",
      audioId: "TOEIC-LIS-G049",
      imageId: "TOEIC-LIS-0085",
    });
  });

  it("keeps the saved transcript when a local review is answered again", () => {
    const answered = answeredQuestion(
      { ...listening, known: { transcript: "保存済み" } },
      { ...result, transcript: null },
    );
    expect(answered.snapshot).toMatchObject({ audioId: "N2-LIS-G054", transcript: "保存済み" });
  });

  it("adds no audio fields to a text question", () => {
    const { snapshot } = answeredQuestion({ ...listening, section: "VOC", audioId: null }, { ...result, transcript: null });
    expect(snapshot).not.toHaveProperty("audioId");
    expect(snapshot).not.toHaveProperty("transcript");
  });
});
