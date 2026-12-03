import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";

const cases = [
  { locale: "vi", prefix: "", messages: vi },
  { locale: "zh", prefix: "/zh", messages: zh },
  { locale: "en", prefix: "/en", messages: en },
];

for (const { locale, prefix, messages } of cases) {
  test(`home page renders in ${locale}`, async ({ page }) => {
    await page.goto(prefix || "/");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.home.title);
    await expect(page.getByRole("link", { name: messages.home.cta })).toHaveAttribute("href", `${prefix}/jlpt`);
  });
}

test("Vietnamese URLs drop the locale prefix", async ({ page }) => {
  await page.goto("/vi/jlpt");
  await expect(page).toHaveURL(/\/jlpt$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(vi.jlpt.title);
});

test("language menu switches to Chinese", async ({ page }) => {
  await page.goto("/jlpt/n3");
  await page.getByRole("button", { name: vi.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.zh.nativeName }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n3$/);
  await expect(page.getByRole("heading", { level: 2, name: zh.level.practiceTitle })).toBeVisible();
});

test.describe("unsupported browser languages", () => {
  test.use({ locale: "ja-JP" });

  test("fall back to English", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
