import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";

test("a shared English exam link survives a foreign browser and previous preference", async ({ page }) => {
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
