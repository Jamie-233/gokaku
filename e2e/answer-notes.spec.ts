import { expect, test, type Page } from "@playwright/test";
import vi from "../messages/vi.json" with { type: "json" };

async function answerSchoolQuestion(page: Page) {
  await page.goto("/vi/jlpt/n5/practice/voc");
  for (const current of [1, 2]) {
    await expect(page.getByText(new RegExp(`^${current}/\\d+$`))).toBeVisible();
    await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  }
  await page.getByRole("button", { name: "Đáp án 1" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
}

test("the answer shows example sentences and opens the library entry of the tested word", async ({ page }) => {
  await answerSchoolQuestion(page);
  const examples = page.getByRole("region", { name: `${vi.study.examplesLabel} 学校` });
  await expect(examples.getByRole("button", { name: vi.study.listenExample }).first()).toBeVisible();
  await examples.getByRole("button", { name: vi.study.termDetails }).click();
  const dialog = page.getByRole("dialog", { name: "学校" });
  await expect(dialog.getByText(vi.study.usageLabel)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^3\/\d+$/)).toBeVisible();
  await dialog.getByRole("button", { name: vi.study.closeTerm }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
});

test("the explanation can be closed to see the question and opened again on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await answerSchoolQuestion(page);
  await page.getByRole("button", { name: vi.practice.hideNotes }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeHidden();
  const lastChoice = page.getByRole("button", { name: "Đáp án 4" });
  await lastChoice.scrollIntoViewIfNeeded();
  await expect(lastChoice).toBeInViewport();
  await page.getByRole("button", { name: vi.practice.showNotes, exact: true }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.getByRole("button", { name: vi.practice.hideNotes }).click();
  await page.getByRole("button", { name: vi.practice.next, exact: true }).click();
  await expect(page.getByText(/^4\/\d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Đáp án 1" }).click();
  await expect(page.getByRole("button", { name: vi.practice.hideNotes })).toBeVisible();
});
