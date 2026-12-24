import { expect, test, type Page } from "@playwright/test";
import studyEn from "../messages/studyLoop/en.json" with { type: "json" };
import studyJa from "../messages/studyLoop/ja.json" with { type: "json" };
import studyVi from "../messages/studyLoop/vi.json" with { type: "json" };
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };

test.use({ viewport: { width: 375, height: 812 } });

const LOCALES = [
  { path: "", messages: studyEn },
  { path: "/ja", messages: studyJa },
  { path: "/zh", messages: studyZh },
  { path: "/vi", messages: studyVi },
];

async function topBetweenBars(page: Page, box: { y: number; height: number } | null) {
  const bars = await page.evaluate(() => ({
    header: document.querySelector("header")!.getBoundingClientRect().bottom,
    nav: document.querySelector("nav.fixed")!.getBoundingClientRect().top,
  }));
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(bars.header);
  return { box: box!, ...bars };
}

for (const { path, messages } of LOCALES) {
  test(`N2 diagnostic start button is visible without scrolling at ${path || "/en"}`, async ({ page }) => {
    await page.goto(`${path}/jlpt/n2/diagnostic`);
    const start = page.getByRole("button", { name: messages.diagN2StartCta });
    await page.getByRole("button", { name: messages.diagPretestExp.retake }).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const { box, nav } = await topBetweenBars(page, await start.boundingBox());
    expect(box.y + box.height).toBeLessThanOrEqual(nav);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("link", { name: messages.studyPlanLink })).toHaveCount(0);
  });
}

test("every diagnostic question and the report open at their top", async ({ page }) => {
  await page.goto("/zh/jlpt/n5/diagnostic");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole("button", { name: studyZh.diagStartCta }).click();

  const next = page.getByRole("button", { name: studyZh.diagNextCta });
  const finish = page.getByRole("button", { name: studyZh.diagFinishCta });
  for (let step = 1; step < 30; step += 1) {
    const progress = page.getByText(new RegExp(`^${step}\\s*/\\s*\\d+$`));
    await expect(progress).toBeVisible();
    const { box, nav } = await topBetweenBars(page, await progress.boundingBox());
    expect(box.y).toBeLessThan(nav / 3);
    await page.getByRole("button", { name: /^1\s/ }).click();
    await expect(next.or(finish)).toBeVisible();
    if (await finish.isVisible()) break;
    await next.click();
  }
  await finish.click();

  const eyebrow = page.getByText(studyZh.diagReportEyebrow.replace("{level}", "N5"));
  await expect(eyebrow).toBeVisible();
  const { box, nav } = await topBetweenBars(page, await eyebrow.boundingBox());
  expect(box.y).toBeLessThan(nav / 3);
});

test("the daily task opens each question at its top", async ({ page }) => {
  await page.goto("/zh/jlpt/n5/plan");
  await page.getByRole("button", { name: studyZh.dailyStartCta }).click();
  for (let step = 1; step <= 3; step += 1) {
    const progress = page.getByText(new RegExp(`^${step}\\s*/\\s*\\d+$`));
    await expect(progress).toBeVisible();
    const { box, nav } = await topBetweenBars(page, await progress.boundingBox());
    expect(box.y).toBeLessThan(nav / 3);
    await page.getByRole("button", { name: /^1\s/ }).click();
    await page.getByRole("button", { name: studyZh.diagNextCta }).click();
  }
});

test("the study plan link appears for learners who came from the plan", async ({ page }) => {
  await page.goto("/zh/jlpt/n2/plan");
  await page.getByRole("link", { name: studyZh.planDiagBannerCta }).click();
  await expect(page.getByRole("button", { name: studyZh.diagN2StartCta })).toBeVisible();
  await expect(page.getByRole("link", { name: studyZh.studyPlanLink })).toBeVisible();
});
