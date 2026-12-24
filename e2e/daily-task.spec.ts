import { expect, test } from "@playwright/test";
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };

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
    const raw = window.localStorage.getItem("gokaku:progress:v1");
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

  for (let step = 0; step < 40; step += 1) {
    const finishBtn = page.getByRole("button", { name: studyZh.dailyFinishCta });
    const nextBtn = page.getByRole("button", { name: studyZh.diagNextCta });
    await page.getByRole("button", { name: /^1\s/ }).click();
    await expect(nextBtn.or(finishBtn)).toBeVisible();
    if (await finishBtn.isVisible().catch(() => false)) {
      await finishBtn.click();
      break;
    }
    await nextBtn.click();
  }

  await expect(page.getByText(studyZh.dailyDoneTitle)).toBeVisible();
  await expect(page.getByText(studyZh.dailyNextRefreshNote)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("button", { name: studyZh.dailyBackToPlan }).click();
  await expect(page.getByText(studyZh.dailyCardDoneTitle.replace("{level}", "N5"))).toBeVisible();
  await expect(page.getByRole("button", { name: studyZh.dailyViewCompleteCta })).toBeVisible();

  expect(errors).toEqual([]);
});
