import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ja from "../../../messages/ja.json";
import viMessages from "../../../messages/vi.json";
import zh from "../../../messages/zh.json";
import studyLoopEn from "../../../messages/studyLoop/en.json";
import studyLoopJa from "../../../messages/studyLoop/ja.json";
import studyLoopVi from "../../../messages/studyLoop/vi.json";
import studyLoopZh from "../../../messages/studyLoop/zh.json";
import type { ReviewItem } from "@/practice/progress";
import { DailyTaskRunner } from "@/components/study/DailyTaskRunner";
import type { DailyTaskQuestion } from "@/study/dailyTask";
import { AudioNotice } from "./AudioNotice";
import { PracticeSession } from "./PracticeSession";
import { localReviewQuestion } from "./localReviewQuestion";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: Record<string, unknown>) => createElement("a", props),
  usePathname: () => "/jlpt/mistakes/review",
}));
vi.mock("@/server/practiceActions", () => ({}));

const LOCALES = [
  ["en", { ...en, studyLoop: studyLoopEn }],
  ["ja", { ...ja, studyLoop: studyLoopJa }],
  ["zh", { ...zh, studyLoop: studyLoopZh }],
  ["vi", { ...viMessages, studyLoop: studyLoopVi }],
] as const;

const TRANSCRIPT = "窓、開いてるよ。";

const mistake = (audioId?: string): ReviewItem => ({
  questionId: "N2-LIS-0054",
  level: "n2",
  section: "LIS",
  questionType: "quick_response",
  stage: 0,
  dueAt: 0,
  misses: 1,
  snapshot: {
    stem: "（なし。音声のみ）",
    choices: ["一", "二", "三"],
    answer: 2,
    explanation: "e",
    passage: null,
    ...(audioId ? { audioId, transcript: TRANSCRIPT } : {}),
  },
});

describe.each(LOCALES)("listening review in %s", (locale: Locale, messages) => {
  const render = (children: ReactElement) => {
    const intl: ComponentProps<typeof NextIntlClientProvider> = { locale, messages, timeZone: "Asia/Tokyo", children };
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'");
  };
  const review = (...items: ReviewItem[]) =>
    render(
      createElement(PracticeSession, {
        questions: items.map((item) => localReviewQuestion(item, locale)),
        exitHref: "/jlpt/mistakes",
        lockedCount: 0,
        source: "mistakes",
      }),
    );

  it("plays the saved audio through the access-checked route without showing the transcript", () => {
    const html = review(mistake("N2-LIS-G054"));
    expect(html).toContain('src="/api/audio/N2-LIS-G054"');
    expect(html).not.toContain(TRANSCRIPT);
    expect(html).not.toContain(messages.practice.audioNotice.notSaved);
  });

  it("says the audio was not saved and offers a way past an older mistake", () => {
    const html = review(mistake());
    expect(html).not.toContain("/api/audio/");
    expect(html).toContain(messages.practice.audioNotice.notSaved);
    expect(html).toContain(messages.practice.audioNotice.skip);
    expect(html).not.toContain("音声のみ");
  });

  it("leads back to the mistakes list when there is nothing left to show", () => {
    const html = render(createElement(AudioNotice, { reason: "failed", skip: { href: "/jlpt/mistakes" } }));
    expect(html).toContain(messages.practice.audioNotice.failed);
    expect(html).toContain('href="/jlpt/mistakes"');
  });

  it("labels an audio-only question in the daily task", () => {
    const question: DailyTaskQuestion = {
      id: "N2-LIS-0054",
      level: "n2",
      section: "LIS",
      questionType: "quick_response",
      stem: "（なし。音声のみ）",
      choices: ["一", "二", "三"],
      passage: null,
      readingAudioId: null,
      audioId: "N2-LIS-G054",
    };
    const html = render(
      createElement(DailyTaskRunner, {
        level: "n2",
        record: {
          exam: "jlpt",
          level: "n2",
          dateIso: "2026-12-25",
          dailyMinutes: 15,
          questionIds: [question.id],
          buckets: {},
          outcomes: {},
          currentIndex: 0,
          elapsedSeconds: 0,
          startedAt: null,
          completedAt: null,
        },
        questionsById: new Map([[question.id, question]]),
        userId: null,
        initialView: "running",
        onSaveRecord: (next) => next,
        onExit: () => undefined,
      }),
    );
    expect(html).not.toContain("音声のみ");
    expect(html).toContain(messages.practice.audioOnlyTyped.replace("{type}", messages.practice.types.quick_response));
  });
});
