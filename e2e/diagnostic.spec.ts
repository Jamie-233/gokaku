import { expect, test } from "@playwright/test";
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };

test("N2 diagnostic SEO indexing, draft resume, mistake saving, and credible 100% report", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/zh/jlpt/n2");
  await expect(page.getByRole("link", { name: new RegExp(studyZh.diagN2EntryTitle) })).toBeVisible();

  await page.goto("/zh/jlpt/n2/diagnostic");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index,\s*follow/i);
  await expect(page.getByText(studyZh.diagExamCycleNote)).toBeVisible();
  await expect(page.getByText(studyZh.diagSampleBadge)).toBeVisible();
  await expect(page.getByText(studyZh.diagN2Faq1Q)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("button", { name: studyZh.diagPretestExp.retake }).click();
  await page.getByRole("button", { name: studyZh.diagN2StartCta }).click();

  await expect(page.getByText(/^1\s*\/\s*\d+$/)).toBeVisible();
  await page.getByRole("button", { name: /^1\s/ }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`${studyZh.diagNextCta}|${studyZh.diagFinishCta}`) }),
  ).toBeVisible();

  const savedReviews = await page.evaluate(() => {
    const raw = window.localStorage.getItem("gokaku:records:v1:guest:progress:v1");
    return raw ? Object.keys((JSON.parse(raw) as { reviews?: Record<string, unknown> }).reviews ?? {}).length : 0;
  });
  expect(savedReviews).toBe(1);

  await page.reload();
  await expect(page.getByRole("button", { name: studyZh.diagResumeCta })).toBeVisible();
  await page.getByRole("button", { name: studyZh.diagResumeCta }).click();

  for (let step = 0; step < 30; step += 1) {
    const finishBtn = page.getByRole("button", { name: studyZh.diagFinishCta });
    const nextBtn = page.getByRole("button", { name: studyZh.diagNextCta });
    await page.getByRole("button", { name: /^1\s/ }).click();
    await expect(nextBtn.or(finishBtn)).toBeVisible();
    if (await finishBtn.isVisible().catch(() => false)) {
      await finishBtn.click();
      break;
    }
    await nextBtn.click();
  }

  await expect(page.getByText(studyZh.diagReportEyebrow.replace("{level}", "N2"))).toBeVisible();
  await expect(page.getByText(studyZh.diagSampleDisclaimer)).toBeVisible();
  await expect(page.getByText(studyZh.diagMissedTypesTitle)).toBeVisible();
  await expect(page.getByRole("link", { name: studyZh.diagOpenMistakesCta })).toBeVisible();
  await expect(page.getByRole("link", { name: studyZh.diagSignInCta })).toHaveAttribute("href", /\/zh\/login\?next=%2Fzh%2Fjlpt%2Fmistakes$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("button", { name: studyZh.diagRetakeCta }).click();
  await page.getByRole("button", { name: /とともに/ }).click();
  await page.getByRole("button", { name: studyZh.diagFinishCta }).click();
  await expect(page.getByText(studyZh.diagPerfectLabel)).toBeVisible();
  await expect(page.getByText(studyZh.diagPerfectAdvice)).toBeVisible();

  await page.goto("/vi/jlpt/n2/diagnostic");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index,\s*follow/i);

  await page.goto("/jlpt/n2/diagnostic");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);

  await page.goto("/ja/jlpt/n2/diagnostic");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);

  expect(errors).toEqual([]);
});
