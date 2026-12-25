import { expect, test, type Page } from "@playwright/test";
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };

async function answerEveryQuestion(page: Page) {
  const finishBtn = page.getByRole("button", { name: studyZh.dailyFinishCta });
  const nextBtn = page.getByRole("button", { name: studyZh.diagNextCta });
  for (let step = 0; step < 40; step += 1) {
    await page.getByRole("button", { name: /^1\s/ }).click();
    await expect(nextBtn.or(finishBtn)).toBeVisible();
    if (await finishBtn.isVisible()) return;
    await nextBtn.click();
  }
}

test("pausing after the last answer still completes the daily task", async ({ page }) => {
  await page.goto("/zh/jlpt/n5/plan");
  await page.getByRole("button", { name: studyZh.dailyStartCta }).click();
  await answerEveryQuestion(page);
  await page.getByRole("button", { name: studyZh.dailyPauseCta }).click();

  await expect(page.getByText(studyZh.dailyCardDoneTitle.replace("{level}", "N5"))).toBeVisible();
  const completedAt = await page.evaluate(() => {
    const key = Object.keys(window.localStorage).find((name) => name.startsWith("gokaku:study:daily:v1:guest:n5:"));
    return key ? (JSON.parse(window.localStorage.getItem(key) ?? "null") as { completedAt: number | null }).completedAt : null;
  });
  expect(completedAt).not.toBeNull();
  await page.getByRole("button", { name: studyZh.dailyViewCompleteCta }).click();
  await expect(page.getByText(studyZh.dailyDoneTitle)).toBeVisible();
});

test("daily task stays fixed for the JST day, syncs exam date, resumes after reload, and shows completion state", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/zh/jlpt/n5/plan");

  await expect(page.getByText(studyZh.dailyCardTitle.replace("{level}", "N5"))).toBeVisible();
  await expect(page.getByText(/日本时间每天 0:00 刷新/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const dateInput = page.locator('input[type="date"]');
  await dateInput.fill("2027-07-04");
  const syncedPlanDate = await page.evaluate(() => {
    const raw = window.localStorage.getItem("gokaku:records:v1:guest:progress:v1");
    return raw ? (JSON.parse(raw) as { plan?: { examDate?: string } }).plan?.examDate : null;
  });
  expect(syncedPlanDate).toBe("2027-07-04");

  await page.getByRole("button", { name: studyZh.dailyStartCta }).click();
  await expect(page.getByText(/^1\s*\/\s*\d+$/)).toBeVisible();
  await page.getByRole("button", { name: /^1\s/ }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`${studyZh.diagNextCta}|${studyZh.dailyFinishCta}`) }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: studyZh.dailyResumeCta })).toBeVisible();

  await page.getByRole("button", { name: studyZh.planMinutesOption.replace("{minutes}", "45") }).click();
  await expect(page.getByText(studyZh.dailyMinutesNextDayNote.replace("{minutes}", "45"))).toBeVisible();

  await page.getByRole("button", { name: studyZh.dailyResumeCta }).click();

  await answerEveryQuestion(page);
  await page.getByRole("button", { name: studyZh.dailyFinishCta }).click();

  await expect(page.getByText(studyZh.dailyDoneTitle)).toBeVisible();
  await expect(page.getByText(studyZh.dailyNextRefreshNote)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("button", { name: studyZh.dailyBackToPlan }).click();
  await expect(page.getByText(studyZh.dailyCardDoneTitle.replace("{level}", "N5"))).toBeVisible();
  await expect(page.getByRole("button", { name: studyZh.dailyViewCompleteCta })).toBeVisible();

  expect(errors).toEqual([]);
});
