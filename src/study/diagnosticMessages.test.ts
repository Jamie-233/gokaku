import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTranslator, type Locale } from "next-intl";
import { describe, expect, it } from "vitest";
import { routing } from "@/i18n/routing";
import type studyLoopMessages from "../../messages/studyLoop/en.json";
import { N2_DIAGNOSTIC_COUNTS } from "./diagnostic";

function studyLoop(locale: Locale) {
  const file = join(process.cwd(), "messages", "studyLoop", `${locale}.json`);
  const messages = { studyLoop: JSON.parse(readFileSync(file, "utf8")) as typeof studyLoopMessages };
  return createTranslator({ locale, messages, namespace: "studyLoop" });
}

const n2Total = Object.values(N2_DIAGNOSTIC_COUNTS).reduce((sum, count) => sum + count, 0);

describe.each(routing.locales)("diagnostic length in %s", (locale) => {
  const t = studyLoop(locale);

  it("shows the N2 question count and minutes used on the diagnostic page", () => {
    const banner = t("planDiagBannerEmpty", { level: "N2" });
    const landing = t("diagN2PageDesc");
    for (const figure of [String(n2Total), "10"]) {
      expect(landing).toContain(figure);
      expect(banner).toContain(figure);
    }
    expect(banner.replaceAll("N2", "")).not.toContain("3");
  });

  it("keeps the shorter length for other levels and no fixed length in the shared title", () => {
    expect(t("diagPageTitle", { level: "" })).toContain("3");
    expect(t("planDiagBannerEmpty", { level: "N5" })).toContain("3");
    expect(t("planDiagBannerTitle")).not.toMatch(/\d/);
  });
});
