import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { routing } from "./routing";

describe.each(routing.locales)("locked JLPT content copy in %s", (locale) => {
  const messages = JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
  const jlptPass = messages.pricing.passes.jlpt.eyebrow.toLowerCase();
  const allPass = messages.account.membership.scopeAll.toLowerCase();

  it.each([
    ["mock.lockedBody", messages.mock.lockedBody],
    ["mock.result.breakdownLockedBody", messages.mock.result.breakdownLockedBody],
    ["study.lockedBanner", messages.study.lockedBanner],
  ])("%s sells the JLPT pass", (_, copy: string) => {
    expect(copy.toLowerCase()).toContain(jlptPass);
    expect(copy.toLowerCase()).not.toContain(allPass);
  });

  it("lets shared practice copy name the pass of its exam", () => {
    expect(messages.practice.lockedBody).toContain("{pass}");
    expect(messages.practice.lockedBody.toLowerCase()).not.toContain(allPass);
  });
});
