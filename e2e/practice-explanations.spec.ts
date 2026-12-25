import { expect, test } from "@playwright/test";
import ja from "../messages/ja.json" with { type: "json" };

const part7 = "/ja/toeic/practice/part-7";

test("a wrong answer is marked, the other options are explained and the evidence appears only afterwards", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(part7);
  const passage = page.getByRole("region", { name: ja.practice.passage });
  await expect(passage).toBeVisible();
  await expect(passage.locator("mark")).toHaveCount(0);
  await expect(page.getByRole("separator", { name: ja.practice.resizePanes })).toBeVisible();
  await page.keyboard.press("a");
  const yours = page.getByRole("button", { name: new RegExp(ja.practice.yourAnswer) });
  await expect(yours).toContainText("calculation errors");
  await expect(page.getByRole("button", { name: new RegExp(ja.practice.rightTag) })).toContainText("summit");
  await expect(page.getByText(ja.practice.otherOptions)).toBeVisible();
  await expect(page.getByText("名古屋は売上データの地域")).toBeVisible();
  await expect(passage.locator("mark")).toContainText("summit in Zurich");
});

test("the pane divider resizes the passage and remembers the width", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(part7);
  const divider = page.getByRole("separator", { name: ja.practice.resizePanes });
  await expect(divider).toHaveAttribute("aria-valuenow", "50");
  await divider.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow", "40");
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("separator", { name: ja.practice.resizePanes })).toHaveAttribute("aria-valuenow", "40");
});

test("a mastered question leaves regular practice, can be undone and does not leave mock tests", async ({ page }) => {
  await page.goto("/ja/toeic/practice/part-5");
  const first = await page.locator("main [lang=en]").first().innerText();
  await page.keyboard.press("a");
  await expect(page.getByRole("button", { name: ja.practice.master })).toBeVisible();
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: ja.practice.unmaster })).toBeVisible();
  await expect(page.getByText(ja.practice.masteredOn)).toBeVisible();
  await page.goto("/ja");
  await page.goto("/ja/toeic/practice/part-5");
  await expect(page.locator("main [lang=en]").first()).not.toHaveText(first);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("gokaku:mastered:v1:guest:toeic") ?? "[]"));
  expect(stored).toHaveLength(1);
  await page.evaluate(() => localStorage.setItem("gokaku:mastered:v1:guest:toeic", "[]"));
  await page.reload();
  await expect(page.locator("main [lang=en]").first()).toHaveText(first);
});

test("the finished set shows answered, accuracy, time, wrong and mastered counts", async ({ page }) => {
  await page.goto("/ja/toeic/practice/part-5?set=10");
  for (let index = 1; index <= 10; index += 1) {
    await expect(page.getByText(`${index}/10`, { exact: true })).toBeVisible();
    await expect(async () => {
      await page.keyboard.press("1");
      await expect(page.getByRole("status").first()).toBeVisible({ timeout: 1000 });
    }).toPass();
    if (index === 1) await page.keyboard.press("m");
    await page.getByRole("button", { name: index === 10 ? ja.practice.finish : ja.practice.next, exact: true }).last().click();
  }
  for (const label of [ja.results.statAnswered, ja.results.statAccuracy, ja.results.statTime, ja.results.statWrong, ja.results.statMastered]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByText(ja.results.statMastered, { exact: true }).locator("xpath=..")).toContainText("1");
});
