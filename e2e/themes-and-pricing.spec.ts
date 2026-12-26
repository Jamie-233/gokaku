import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };

test("switches between all three themes from the footer and persists across reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "zen");

  await expect(page.locator("header").first().getByRole("button", { name: en.themeSwitcher.label })).toHaveCount(0);
  const themeButton = page.locator("footer").getByRole("button", { name: en.themeSwitcher.label });
  await expect(themeButton).toBeVisible();

  await themeButton.click();
  await page.getByRole("button", { name: new RegExp(en.themeSwitcher.arcade.name) }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "arcade");
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "arcade");

  await page.locator("footer").getByRole("button", { name: en.themeSwitcher.label }).click();
  await page.getByRole("button", { name: new RegExp(en.themeSwitcher.pop.name) }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "pop");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.home.title);
  await expect(page.getByRole("navigation", { name: en.nav.main }).getByRole("link", { name: en.nav.exams })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "pop");
  expect(errors).toEqual([]);
});

test("pricing page renders localized currencies without dark patterns or horizontal overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.pricing.passes.jlpt.title);
  await expect(page.getByText("$19", { exact: true })).toBeVisible();
  await expect(page.getByText(en.pricing.guaranteeTitle)).toBeVisible();
  await expect(page.locator(".line-through")).toHaveCount(0);
  await expect(page.getByText(/0\s*\/\s*100/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/ja/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ja.pricing.passes.jlpt.title);
  await expect(page.getByText(/2,900/)).toBeVisible();
  await expect(page.locator(".line-through")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/zh/pricing");
  await expect(page.getByText(/128/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/vi/pricing");
  await expect(page.getByText(/349\.000/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/ja/tokushoho");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ja.legal.tokushoho.title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
