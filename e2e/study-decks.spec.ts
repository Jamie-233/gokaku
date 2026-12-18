import { expect, test } from "@playwright/test";
import zh from "../messages/zh.json" with { type: "json" };

test("studies high-frequency vocab with audio, details, frequency filters and personal stats", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/zh/jlpt/n4");
  await page.getByRole("link", { name: new RegExp(zh.level.vocabTitle) }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n4\/vocab$/);
  const entry = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name: "思う", exact: true }) });
  await expect(entry).toBeVisible();
  await expect(entry.getByText("動1・他動詞", { exact: true })).toBeVisible();
  await expect(entry.getByText(/父母惦记孩子的这种心情/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await entry.getByRole("button", { name: zh.study.masteredBadge }).click();
  await page.getByRole("button", { name: zh.study.modeFlashcard }).click();
  await expect(page.getByRole("button", { name: zh.study.revealDetails })).toBeVisible();
  await page.getByRole("button", { name: zh.study.revealDetails }).click();
  await expect(page.getByText(zh.study.usageLabel, { exact: true })).toBeVisible();

  await page.goto("/zh/jlpt/stats");
  await expect(page.getByRole("heading", { level: 2, name: zh.stats.title })).toBeVisible();
  await expect(page.getByText(zh.stats.wordsDone.replace("{count}", "1"))).toBeVisible();

  expect(errors).toEqual([]);
});

test("browses original grammar checklist and textbook companion without horizontal overflow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/zh/jlpt/n3/grammar");
  await expect(page.getByRole("heading", { level: 2, name: "〜たびに" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/zh/jlpt/textbooks");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(zh.textbooks.title);
  await page.getByRole("link", { name: /大家的日语 初级II/ }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/textbooks\/minna-2$/);
  await expect(page.getByText(zh.textbooks.disclaimer)).toBeVisible();
  await expect(page.getByText("思う", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  expect(errors).toEqual([]);
});
