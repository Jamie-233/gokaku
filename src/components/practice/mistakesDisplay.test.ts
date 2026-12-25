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
import type { CloudMistakeItem, UnavailableMistake } from "@/server/attempts";
import { ReviewRunner, type CloudReview } from "./ReviewRunner";

const learner = vi.hoisted(() => ({ progress: null as unknown, now: 0 as number | null }));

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

const cloudItem: CloudMistakeItem = {
  questionId: "N2-LIS-0054",
  exam: "jlpt",
  level: "n2",
  section: "LIS",
  questionType: "quick_response",
  stem: "（なし。音声のみ）",
  choices: ["", "", ""],
  passage: null,
  audioId: null,
  imageId: null,
  misses: 1,
  stage: 2,
  dueAt: start + 4 * HOUR,
  lastAnsweredAt: "2026-12-22T07:00:00Z",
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
    render(locale, messages, createElement(MistakesBoard, { exam: "jlpt", cloudItems: null, unavailable: [], userId: null, filter: null, loadedAt: start }));
  const review = () => render(locale, messages, createElement(ReviewRunner, { exam: "jlpt", cloudReview: null }));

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

  const cloudBoard = (cloudItems: CloudMistakeItem[], unavailable: UnavailableMistake[] = []) =>
    render(locale, messages, createElement(MistakesBoard, { exam: "jlpt", cloudItems, unavailable, userId: "learner", filter: null, loadedAt: start }));

  it("shows the account's schedule the way the browser list does", () => {
    const guest = board();
    setProgress(emptyProgress, start);
    const account = cloudBoard([cloudItem]);
    for (const text of [messages.mistakes.description, new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(4, "hour")]) {
      expect(guest).toContain(text);
      expect(account).toContain(text);
    }
    expect(account.match(/bg-success-500/g)).toHaveLength(2);
    expect(account).toContain(messages.mistakes.cloudNote);
    expect(account).not.toContain(messages.mistakes.localNote);
    expect(account).not.toContain('href="/jlpt/mistakes/review"');
  });

  it("renders the account list from the server time before the browser clock is known", () => {
    learner.now = null;
    expect(cloudBoard([{ ...cloudItem, dueAt: start }])).toContain('href="/jlpt/mistakes/review"');
    expect(board()).toBe("");
  });

  it("keeps questions that cannot be reviewed on the account list, even when nothing else is left", () => {
    const gone: UnavailableMistake = { questionId: "N2-GRA-0009", reason: "retired", misses: 1, lastAnsweredAt: "2026-12-20T00:00:00Z" };
    for (const items of [[], [cloudItem]]) {
      const html = cloudBoard(items, [gone]);
      expect(html).toContain("N2-GRA-0009");
      expect(html).toContain(messages.mistakes.unavailableReason.retired);
    }
  });

  it("tells a signed-in learner when the next review opens, and starts once one is due", () => {
    setProgress(emptyProgress, start);
    const accountReview = (cloudReview: CloudReview) => render(locale, messages, createElement(ReviewRunner, { exam: "jlpt", cloudReview }));
    const waiting = accountReview({ due: [], outlook: { kind: "scheduled", count: 1, nextDueAt: start + 4 * HOUR } });
    expect(waiting).toContain(messages.mistakes.notDueTitle);
    expect(waiting).toContain(new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(4, "hour"));
    expect(accountReview({ due: [], outlook: { kind: "otherTypes" } })).toContain(messages.mistakes.filterEmpty);
    expect(accountReview({ due: [], outlook: { kind: "finished" } })).toContain(messages.mistakes.nothingDueTitle);
    const question = { id: "N2-LIS-0054", level: "n2", section: "LIS", stem: "", choices: ["", ""], passage: null, audioId: null, known: null };
    expect(accountReview({ due: [question], outlook: { kind: "scheduled", count: 1, nextDueAt: start } })).toContain("practice-session");
  });
});
