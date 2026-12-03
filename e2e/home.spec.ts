import { expect, test } from "@playwright/test";
import en from "../messages/en.json";
import vi from "../messages/vi.json";
import zh from "../messages/zh.json";

const messagesByLocale = { vi, zh, en };

for (const [locale, messages] of Object.entries(messagesByLocale)) {
  test(`home page renders in ${locale}`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.home.title);
    await expect(page.getByRole("link", { name: messages.home.cta })).toHaveAttribute("href", `/${locale}/jlpt`);
  });
}
