import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PracticeSetView } from "./PracticeSetView";
import { SessionResults } from "./SessionResults";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string, values?: { pass?: string }) => values?.pass ?? key }));
vi.mock("@/server/access", () => ({ getSignedInUser: async () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/components/ShareCardModal", () => ({ ShareCardButton: () => null }));
vi.mock("@/components/wasure/WasureArt", () => ({ WasureArt: () => null }));
vi.mock("./PracticeSession", () => ({ ClearEmptyPractice: () => null, PracticeSession: () => null }));

describe("practice with locked questions", () => {
  it.each(["/toeic", "/jlpt/n2"])("only offers a relevant pass on %s", async (exitHref) => {
    const empty = await PracticeSetView({
      locale: "zh",
      set: { source: "database", questions: [], lockedCount: 2 },
      section: "LIS",
      exitHref,
      next: { href: exitHref, label: "next" },
      readingAudio: false,
    });
    const results = createElement(SessionResults, { exitHref, results: [], bestStreak: 0, lockedCount: 2, onRestart: vi.fn() });
    for (const view of [empty, results]) {
      const html = renderToStaticMarkup(view);
      expect(html).toContain('href="' + exitHref + '"');
      if (exitHref === "/toeic") {
        expect(html).not.toContain('href="/pricing');
        expect(html).not.toContain("unlockCta");
      } else {
        expect(html).toContain('href="/pricing?exam=jlpt"');
      }
    }
    if (exitHref === "/jlpt/n2") expect(renderToStaticMarkup(empty)).toContain("jlpt.eyebrow");
  });
});
