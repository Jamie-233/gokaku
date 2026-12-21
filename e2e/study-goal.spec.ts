import { expect, test } from "@playwright/test";
import ja from "../messages/ja.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };

test("a Japanese TOEIC learner chooses a focus and switches languages without a JLPT upsell", async ({ page }) => {
  await page.goto("/ja");
  await expect(page.locator("a[href*='/pricing'], footer a[href*='/jlpt']")).toHaveCount(0);
  await expect(page.locator("#exams a")).toHaveCount(2);
  await page.locator('#exams a[href="/ja/toeic"]').click();
  const panel = page.locator("#goal");
  await panel.locator('[name="target"]').selectOption("750");
  await panel.locator("summary").click();
  await panel.locator('[name="stage"]').selectOption("first");
  await panel.locator('[name="focus"]').selectOption("rea");
  await panel.getByRole("button", { name: ja.studyGoal.save }).click();
  await expect(panel.getByRole("status")).toContainText(ja.toeic.sections.REA);
  await panel.getByRole("link").click();
  await expect(page.locator("#toeic-REA")).toBeInViewport();
  await page.goto("/zh");
  await expect(page.locator("h1")).toHaveText(zh.play.exams.toeic);
  await expect(page.locator("main")).toContainText("750");
  await expect(page.locator("header a[href*='/jlpt'], footer a[href*='/jlpt'], nav a[href*='/jlpt'], a[href*='/pricing']")).toHaveCount(0);
  await page.locator('#exams a[href="/zh/jlpt"]').click();
  await expect(panel.locator('[name="target"]')).toHaveValue("");
  await panel.getByRole("button", { name: zh.studyGoal.skip }).click();
  await page.reload();
  await expect(panel.getByRole("button", { name: zh.studyGoal.title })).toBeVisible();
  await page.goto("/ja/toeic");
  await expect(panel.getByRole("status")).toContainText("750");
  await panel.getByRole("button", { name: ja.studyGoal.edit }).click();
  await panel.getByRole("button", { name: ja.studyGoal.clear }).click();
  await expect(panel.getByRole("button", { name: ja.studyGoal.title })).toBeVisible();
  await page.goto("/ja");
  await page.getByRole("button", { name: ja.studyGoal.reset }).click();
  await expect(page.locator("#exams a")).toHaveCount(2);
  await expect(page.locator("h1")).toHaveText(ja.home.title);
});

test("a JLPT learner returns to the right position, then prioritizes a new goal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/zh/jlpt");
  const n1 = page.locator('a[href="/zh/jlpt/n1"]');
  await expect(n1).toBeInViewport({ ratio: 1 });
  await expect.poll(() => n1.evaluate(link => {
    const rect = link.getBoundingClientRect();
    return link.contains(document.elementFromPoint(rect.left + 8, rect.bottom - 8));
  })).toBe(true);
  const panel = page.locator("#goal");
  await panel.locator('[name="target"]').selectOption("n5");
  await panel.locator("summary").click();
  await panel.locator('[name="focus"]').selectOption("voc");
  await panel.getByRole("button", { name: zh.studyGoal.save }).click();
  await panel.getByRole("link").click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n5\/practice\/voc$/);
  await page.getByRole("button", { name: zh.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await page.goto("/zh");
  const resume = page.getByRole("link", { name: /继续第 2 题/ });
  await expect(resume).toHaveAttribute("href", "/zh/jlpt/n5/practice/voc");
  await resume.click();
  await expect(page.getByText(zh.practiceResume.restored)).toBeVisible();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await page.goto("/zh/jlpt");
  await panel.getByRole("button", { name: zh.studyGoal.edit }).click();
  await panel.locator('[name="focus"]').selectOption("gra");
  await panel.getByRole("button", { name: zh.studyGoal.save }).click();
  await expect(panel.getByRole("link")).toHaveAttribute("href", "/zh/jlpt/n5/practice/gra");
  await page.goto("/zh");
  await expect(page.getByRole("link", { name: zh.studyGoal.practice, exact: true })).toHaveAttribute("href", "/zh/jlpt/n5/practice/gra");
  await expect(resume).toHaveAttribute("href", "/zh/jlpt/n5/practice/voc");
});

test("direct practice and skipping remain available with storage disabled", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new Error("Storage disabled"); },
  }));
  await page.goto("/vi/toeic");
  const panel = page.locator("#goal");
  await panel.locator('[name="target"]').selectOption("750");
  await panel.getByRole("button", { name: vi.studyGoal.save }).click();
  await expect(panel.getByRole("alert")).toHaveText(vi.studyGoal.storageError);
  await panel.getByRole("button", { name: vi.studyGoal.skip }).click();
  await expect(panel.locator("form")).toHaveCount(0);
  await page.goto("/vi/jlpt/n5/practice/voc");
  await expect(page.locator("#goal")).toHaveCount(0);
  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a plan task respects its daily cap and never overwrites ordinary practice", async ({ page }) => {
  const path = "/zh/jlpt/n5/practice/voc";
  await page.goto(path);
  await page.getByRole("button", { name: zh.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await page.goto("/zh/jlpt/n5/plan");
  const task = page.locator('a[href*="/practice/voc?daily="]');
  await expect(task).toHaveAttribute("href", /\?daily=\d+$/);
  const href = (await task.getAttribute("href"))!;
  const limit = Number(href.split("=")[1]);
  await task.click();
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
  const total = Number(await page.getByRole("progressbar").getAttribute("aria-valuemax"));
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThanOrEqual(limit);
  await page.getByRole("button", { name: zh.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await page.getByRole("button", { name: zh.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText(/^3\/\d+$/)).toBeVisible();
  await page.goto("/zh");
  const daily = page.getByRole("link", { name: /学习计划.*继续第 3 题/ });
  await expect(daily).toHaveAttribute("href", href);
  await daily.click();
  await expect(page.getByText(zh.practiceResume.restored)).toBeVisible();
  await expect(page.getByText(/^3\/\d+$/)).toBeVisible();
  await page.goto(path);
  await expect(page.getByText(zh.practiceResume.restored)).toBeVisible();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
});

test("narrow exam shortcuts use the same readable wording as mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/vi/jlpt");
  for (const path of ["mistakes", "stats"]) {
    const href = `/vi/jlpt/${path}`;
    const card = page.locator(`main a[href="${href}"]`).first();
    const fixed = page.locator(`body > nav a[href="${href}"]`);
    await expect(card).toHaveText(await fixed.innerText());
    expect(await card.locator("span").last().evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  }
});
