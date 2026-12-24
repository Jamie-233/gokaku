import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type Locale } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ja from "../../../messages/ja.json";
import viMessages from "../../../messages/vi.json";
import zh from "../../../messages/zh.json";
import { emptyProgress, recordAnswer, type AnsweredQuestion, type Progress } from "@/practice/progress";
import { MistakesBoard } from "./MistakesBoard";
import { MistakeAnswer } from "./MistakeCard";
import { ReviewRunner } from "./ReviewRunner";

const learner = vi.hoisted(() => ({ progress: null as unknown, now: 0 }));

vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/server/practiceActions", () => ({}));
vi.mock("@/components/wasure/WasureArt", () => ({ WasureArt: () => null }));
vi.mock("./PracticeSession", () => ({ PracticeSession: () => "practice-session" }));
vi.mock("@/practice/useLearner", () => ({
  useProgress: () => [learner.progress, () => undefined],
  useNow: () => learner.now,
}));

const LOCALES = [
  ["en", en],
  ["ja", ja],
  ["zh", zh],
  ["vi", viMessages],
] as const;

const HOUR = 60 * 60 * 1000;
const start = Date.parse("2026-12-25T03:00:00Z");

const audioOnly: AnsweredQuestion = {
  questionId: "N2-LIS-0054",
  level: "n2",
  section: "LIS",
  questionType: "quick_response",
  correct: false,
  choice: 1,
  snapshot: {
    stem: "（なし。音声のみ）",
    choices: ["うん、開けておいてくれてありがとう。", "あ、ごめん。すぐ閉めるよ。", "じゃあ、もう少し開けようか。"],
    answer: 2,
    explanation: "謝ってすぐ閉めるのが自然です。",
    explanationLanguage: "ja",
    passage: null,
  },
};

function render(locale: Locale, messages: typeof en, children: ReactElement): string {
  const intl: ComponentProps<typeof NextIntlClientProvider> = { locale, messages, timeZone: "Asia/Tokyo", children };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
}

function setProgress(progress: Progress, now: number) {
  learner.progress = progress;
  learner.now = now;
}

describe.each(LOCALES)("mistakes display in %s", (locale, messages) => {
  beforeEach(() => setProgress(recordAnswer(emptyProgress, audioOnly, start), start));

  const board = () =>
    render(locale, messages, createElement(MistakesBoard, { exam: "jlpt", cloudItems: null, unavailable: [], userId: null, filter: null }));
  const review = () => render(locale, messages, createElement(ReviewRunner, { exam: "jlpt", cloudQuestions: null }));

  it("lists a mistake that is not due yet as an expandable card without showing the answer first", () => {
    const html = board();
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(messages.mistakes.showAnswer);
    expect(html).not.toContain("すぐ閉めるよ");
  });

  it("labels audio-only questions instead of printing the placeholder", () => {
    const html = board();
    expect(html).not.toContain("音声のみ");
    expect(html).toContain(messages.practice.audioOnlyTyped.replace("{type}", messages.practice.types.quick_response));
  });

  it("shows the saved choice, correct choice and explanation when expanded", () => {
    const html = render(
      locale,
      messages,
      createElement(MistakeAnswer, { exam: "jlpt", choices: audioOnly.snapshot.choices, snapshot: audioOnly.snapshot, learnerChoice: 1 }),
    );
    expect(html).toContain("すぐ閉めるよ");
    expect(html).toContain(messages.mistakes.correctAnswer);
    expect(html).toContain(messages.practice.yourAnswer);
    expect(html).toContain("謝ってすぐ閉めるのが自然です。");
  });

  it("admits when the answer is not saved on this device", () => {
    const html = render(
      locale,
      messages,
      createElement(MistakeAnswer, { exam: "jlpt", choices: audioOnly.snapshot.choices, snapshot: null, learnerChoice: null }),
    );
    expect(html).toContain(messages.mistakes.notSaved);
    expect(html).not.toContain(messages.mistakes.correctAnswer);
  });

  it("says when the next review opens instead of claiming everything is reviewed", () => {
    const html = review();
    expect(html).not.toContain(messages.mistakes.nothingDueTitle);
    expect(html).toContain(messages.mistakes.notDueTitle);
    expect(html).toContain(new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(4, "hour"));
    expect(html).toContain('href="/jlpt/mistakes"');
    expect(html).toContain(messages.mistakes.openList);
  });

  it("starts the review once a mistake is due", () => {
    setProgress(recordAnswer(emptyProgress, audioOnly, start), start + 4 * HOUR);
    expect(review()).toContain("practice-session");
  });

  it("keeps the finished message for an empty mistakes list", () => {
    setProgress(emptyProgress, start);
    expect(review()).toContain(messages.mistakes.nothingDueTitle);
  });
});
