import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { ACTIVE_EXAM_KEY } from "../src/practice/examContext.ts";

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

test("newcomer without an active exam chooses one on /today and gets the first ten", async ({ page }) => {
  await page.goto("/zh/today");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(zh.today.pickTitle);
  await expect(page.getByText(zh.today.pickBody)).toBeVisible();

  await page.getByRole("button", { name: new RegExp(zh.play.exams.jlpt) }).click();
  await expect(page.getByText("JLPT N2", { exact: true })).toBeVisible();
  await expect(page.getByText(fill(zh.today.progress, { done: 0, goal: 10 }))).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(zh.today.firstTitle, { goal: 10 }));
  await expect(page.getByText(zh.today.firstBody)).toBeVisible();
  await expect(page.getByRole("link", { name: fill(zh.today.firstCta, { goal: 10 }) })).toHaveAttribute(
    "href",
    "/zh/jlpt/n2/practice/gra?set=10",
  );
  await expect(page.getByRole("link", { name: fill(zh.today.examHome, { exam: zh.play.exams.jlpt }) })).toHaveAttribute(
    "href",
    "/zh/jlpt",
  );

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(zh.today.firstTitle, { goal: 10 }));
});

test("learner with an active exam opens the first 10-question set and respects a saved target", async ({ page }) => {
  await page.goto("/ja/today");
  await page.getByRole("button", { name: new RegExp(ja.play.exams.toeic) }).click();

  await expect(page.locator("main").getByRole("paragraph").filter({ hasText: /^TOEIC$/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(ja.today.firstTitle, { goal: 10 }));
  const cta = page.getByRole("link", { name: fill(ja.today.firstCta, { goal: 10 }) });
  await expect(cta).toHaveAttribute("href", "/ja/toeic/practice/part-5?set=10&target=700");

  await cta.click();
  await expect(page).toHaveURL(/\/ja\/toeic\/practice\/part-5\?set=10&target=700$/);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "10");

  await page.goto("/en");
  await page.evaluate((key) => {
    localStorage.setItem(key, "jlpt");
    localStorage.setItem("gokaku:goal:v1:guest:jlpt", JSON.stringify({ target: "n4" }));
  }, ACTIVE_EXAM_KEY);

  await page.goto("/today");
  await expect(page.getByText("JLPT N4", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: fill(en.today.firstCta, { goal: 10 }) })).toHaveAttribute(
    "href",
    "/jlpt/n4/practice/gra?set=10",
  );
});

test("due mistake takes priority on /today while remaining isolated per exam", async ({ page }) => {
  await page.goto("/zh");
  const sample = page.getByRole("region", { name: zh.home.sampleLabel });
  await sample.getByRole("button").filter({ hasText: "にしては" }).click();
  await expect(sample.getByRole("status")).toContainText(zh.home.firstWrong, { timeout: 10000 });
  await expect(sample.getByRole("status")).toContainText(zh.home.answeredWrong, { timeout: 5000 });

  await page.goto("/zh/today");
  await expect(page.getByText(fill(zh.today.progress, { done: 1, goal: 10 }))).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(zh.today.left, { left: 9 }));
  await expect(page.getByRole("link", { name: zh.today.continueCta })).toBeVisible();

  await page.evaluate(() => {
    const key = "gokaku:records:v1:guest:progress:v1";
    const progress = JSON.parse(localStorage.getItem(key) ?? "{}");
    const review = progress.reviews["N2-GRA-0001"];
    review.dueAt = Date.now() - 60_000;
    localStorage.setItem(key, JSON.stringify(progress));
  });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(zh.today.reviewTitle, { count: 1 }));
  await expect(page.getByText(zh.today.reviewBody)).toBeVisible();
  const reviewCta = page.getByRole("link", { name: zh.today.reviewCta });
  await expect(reviewCta).toHaveAttribute("href", "/zh/jlpt/mistakes/review");

  await reviewCta.click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/mistakes\/review$/);
  await expect(page.locator("main")).toContainText("エアコンの売れ行き");

  await page.evaluate((key) => localStorage.setItem(key, "toeic"), ACTIVE_EXAM_KEY);
  await page.goto("/zh/today");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(zh.today.firstTitle, { goal: 10 }));
  await expect(page.getByRole("link", { name: fill(zh.today.firstCta, { goal: 10 }) })).toHaveAttribute(
    "href",
    "/zh/toeic/practice/part-5?set=10&target=700",
  );
});

test("unfinished short set resumes on /today when no mistakes are due", async ({ page }) => {
  await page.goto("/ja/toeic/practice/part-5?set=10&target=700");
  await expect(page.getByText("1/10", { exact: true })).toBeVisible();
  await page.keyboard.press("1");
  const nextButton = page.getByRole("button", { name: ja.practice.next, exact: true });
  await expect(nextButton).toBeVisible({ timeout: 10000 });
  await nextButton.click();
  await expect(page.getByText("2/10", { exact: true })).toBeVisible();

  await page.goto("/ja/today");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fill(ja.today.left, { left: 9 }));
  const cta = page.getByRole("link", { name: ja.today.continueCta });
  await expect(cta).toHaveAttribute("href", "/ja/toeic/practice/part-5?set=10&target=700");

  await cta.click();
  await expect(page.getByText(ja.practiceResume.restored)).toBeVisible();
  await expect(page.getByText("2/10", { exact: true })).toBeVisible();
});
