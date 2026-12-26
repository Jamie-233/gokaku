import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import type { ExamCard } from "@/domain/examUi";
import { EXAM_IDS, type ExamId } from "@/domain/exams";
import { ExamHub } from "./ExamHub";
import { HomeExamProvider } from "./HomeExam";

const messages = JSON.parse(readFileSync(join(process.cwd(), "messages", "ja.json"), "utf8"));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

vi.mock("@/practice/localRecords", () => ({
  useLocalOwner: () => null,
}));

vi.mock("@/practice/useActiveExam", () => ({
  useActiveExam: () => null,
}));

vi.mock("@/practice/useStudyGoal", () => ({
  useStudyGoal: () => null,
}));

vi.mock("@/practice/useLearner", () => ({
  useProgress: () => [{ solved: {}, solvedAt: {}, reviews: {}, days: {} }, () => {}],
}));

function makeCard(id: ExamId, overrides: Partial<ExamCard> = {}): ExamCard {
  return {
    id,
    category: "language",
    live: true,
    name: id.toUpperCase(),
    fullName: id.toUpperCase(),
    scale: "scale",
    rule: "600点以上",
    facts: { questions: 100, mocks: 1 },
    targets: [],
    terms: [],
    ...overrides,
  };
}

function renderHub(cards: ExamCard[]) {
  const provider: ComponentProps<typeof HomeExamProvider> = {
    cards,
    children: createElement(ExamHub),
  };
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "ja",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(HomeExamProvider, provider),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

describe("ExamHub", () => {
  it("counts only open exams in See all N and keeps soon count unit unbroken", () => {
    const openCards: ExamCard[] = Array.from({ length: 8 }, (_, index) =>
      makeCard(EXAM_IDS[index % EXAM_IDS.length], { name: `Open ${index + 1}`, live: true }),
    );
    const soonCards: ExamCard[] = Array.from({ length: 5 }, (_, index) =>
      makeCard(EXAM_IDS[index % EXAM_IDS.length], { name: `Soon ${index + 1}`, live: false }),
    );
    const html = renderHub([...openCards, ...soonCards]);
    expect(html).toContain("全8件を見る");
    expect(html).not.toContain("全13件を見る");
    expect(html).toContain('<span class="whitespace-nowrap">準備中の試験 5件</span>');
  });

  it("does not push two level targets to opposite edges and keeps numeric facts unbroken", () => {
    const twoTarget = makeCard("jlpt", {
      targets: [
        { value: "3", label: "3級", href: "/jlpt/3" },
        { value: "2", label: "2級", href: "/jlpt/2" },
      ],
      facts: { questions: 100, mocks: 1 },
    });
    const oneFact = makeCard("toeic", {
      facts: { questions: 100, mocks: 0 },
    });
    const html = renderHub([twoTarget, oneFact]);
    expect(html).toContain("flex justify-start gap-2.5");
    expect(html).not.toContain("flex justify-between gap-0.5");
    expect(html).toContain("shrink-0 whitespace-nowrap");
    expect(html).toContain("tabular-nums whitespace-nowrap");
    expect(html).toContain("grid-cols-[auto_minmax(0,1fr)]");
  });
});
