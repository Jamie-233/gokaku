import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { EXAM_IDS } from "../src/domain/exams.ts";

for (const [locale, messages] of Object.entries({ en, ja, vi, zh })) {
  for (const exam of EXAM_IDS) {
    test(`${exam} dates name the time zone and fit a small phone in ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(`/${locale}/${exam}/schedule`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.examSchedule[exam].title);
      await expect(page.getByText(messages.examSchedule.basis)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
}
