import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { OriginChip } from "./OriginChip";

const messages = JSON.parse(readFileSync(join(process.cwd(), "messages", "en.json"), "utf8"));

function renderChip(questionId: string) {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "en",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(OriginChip, { questionId }),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

describe("OriginChip", () => {
  it("keeps JLPT and TOEIC badges unchanged", () => {
    expect(renderChip("N3-GRA-0001")).toContain("N3 · Grammar");
    expect(renderChip("TOEIC-REA-0001")).toContain("TOEIC · Reading");
  });

  it("renders badges for exams with non-JLPT sections from EXAMS", () => {
    expect(renderChip("ITPASS-STR-0001")).toContain("IT Passport · STR");
    expect(renderChip("EIKEN-PRE2-WRI-0001")).toContain("Eiken PRE2 · WRI");
    expect(renderChip("EIKEN-2-REA-0001")).toContain("Eiken 2 · Reading");
  });

  it("renders nothing for unknown ids", () => {
    expect(renderChip("UNKNOWN-XXX-0001")).toBe("");
  });
});
