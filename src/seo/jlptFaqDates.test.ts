import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { JLPT_2026_SESSIONS, JLPT_JULY_2027, formatJstDate } from "@/domain/jlptSchedule";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import { levelFaq } from "./jlptFaq";

vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) =>
    createTranslator({
      locale,
      namespace,
      messages: JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8")),
    }),
}));

const [first, second] = JLPT_2026_SESSIONS;

describe.each(routing.locales)("level FAQ exam dates in %s", (locale) => {
  const show = (iso: string) => formatJstDate(iso, LANGUAGES[locale].hreflang);
  const datesItem = async (now: string) => (await levelFaq(locale, "n2", new Date(now)))[0];
  const datesAnswer = async (now: string) => (await datesItem(now)).answer;

  it("lists only sessions that are still ahead", async () => {
    const answer = await datesAnswer("2026-07-06T00:00:00Z");
    expect(answer).toContain(show(second.examDateIso));
    expect(answer).not.toContain(show(first.examDateIso));
  });

  it("still lists a session on its own test day in JST", async () => {
    const onTestDay = await datesAnswer("2026-12-06T14:59:59Z");
    expect(onTestDay).toContain(show(second.examDateIso));
    expect(onTestDay).not.toContain("info.jees-jlpt.jp");
  });

  it("moves on to the published July date and cites its publisher", async () => {
    const { answer, sources } = await datesItem("2026-12-06T15:00:00Z");
    expect(answer).toContain(show(JLPT_JULY_2027.examDateIso));
    expect(answer).toMatch(/Sydney|シドニー|悉尼/);
    expect(answer).toContain("JEES");
    expect(sources).toEqual([JLPT_JULY_2027.source]);
  });

  it("says the listed sessions have finished and names the official site", async () => {
    const answer = await datesAnswer("2027-07-04T15:00:00Z");
    expect(answer).toContain("info.jees-jlpt.jp");
    expect(answer).toContain("JEES");
  });
});
