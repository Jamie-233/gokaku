import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";
import { LANGUAGE_CHOICE_COOKIE } from "../src/i18n/visitorLanguage.ts";

test("a shared English exam link survives a foreign browser and an earlier page in another language", async ({ page }) => {
  await page.goto("/zh");
  const response = await page.goto("/jlpt/n3?utm_source=x");
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(/\/jlpt\/n3\?utm_source=x$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator('link[rel="alternate"][hreflang="zh-Hans"]')).toHaveAttribute("href", /\/zh\/jlpt\/n3$/);
  expect(response?.headers().link ?? "").not.toContain("hreflang=");
  await page.getByRole("button", { name: en.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.ja.nativeName, exact: true }).click();
  await expect(page).toHaveURL(/\/ja\/jlpt\/n3$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
});

test("opening an English exam page does not turn the site English for a Vietnamese browser", async ({ page, context }) => {
  await page.goto("/jlpt");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect((await context.cookies()).map(({ name }) => name)).not.toContain(LANGUAGE_CHOICE_COOKIE);
  await page.goto("/?utm_source=x");
  await expect(page).toHaveURL(/\/vi\?utm_source=x$/);
  await page.goto("/mistakes");
  await expect(page).toHaveURL(/\/vi\/mistakes$/);
});

test("a choice in the language menu decides the root and personal pages", async ({ page }) => {
  await page.goto("/jlpt/n3");
  await page.getByRole("button", { name: en.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.ja.nativeName, exact: true }).click();
  await expect(page).toHaveURL(/\/ja\/jlpt\/n3$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/ja$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/ja\/account$/);
  await page.goto("/jlpt/n3");
  await expect(page).toHaveURL(/localhost:\d+\/jlpt\/n3$/);
});
