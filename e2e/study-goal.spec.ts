import { expect, test } from "@playwright/test";
import ja from "../messages/ja.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };

test("a Japanese TOEIC learner chooses a focus and switches languages without a JLPT upsell", async ({ page }) => {
  await page.goto("/ja");
  await expect(page.locator("a[href*='/pricing'], footer a[href*='/jlpt']")).toHaveCount(0);
  const guide = page.locator("#exams");
  await guide.getByRole("button", { name: new RegExp(ja.play.exams.toeic) }).click();
  await guide.getByRole("button", { name: ja.home.undecided }).click();
  await expect(page).toHaveURL(/\/ja\/toeic$/);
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
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(zh.play.exams.toeic);
  await expect(guide).toContainText("750");
  await expect(
    page.locator("header a[href*='/jlpt'], footer a[href*='/jlpt'], body > nav a[href*='/jlpt'], header a[href*='/pricing'], footer a[href*='/pricing']"),
  ).toHaveCount(0);
  await guide.getByRole("button", { name: zh.home.switchExam }).click();
  await guide.getByRole("button", { name: new RegExp(zh.play.exams.jlpt) }).click();
  await guide.getByRole("button", { name: zh.home.undecided }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt$/);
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
  await guide.getByRole("button", { name: ja.home.switchExam }).click();
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(ja.home.askExam);
  await expect(page.locator("h1")).toHaveText(ja.home.title);
});

test("completing a 10-question short set asks for study focus and exam date once and does not repeat on the next round", async ({ page }) => {
  await page.goto("/ja");
  await page.locator("#exams").getByRole("button", { name: new RegExp(ja.play.exams.toeic) }).click();
  await page.locator("#exams").getByRole("button", { name: ja.studyGoal.points.replace("{n}", "700"), exact: true }).click();
  await expect(page).toHaveURL(/\/ja\/toeic$/);

  await page.locator('section[aria-labelledby="next-step-title"]').getByRole("link", { name: ja.nextStep.go }).click();
  await expect(page).toHaveURL(/\/ja\/toeic\/practice\/part-5\?set=10&target=700$/);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "10");

  for (let index = 1; index <= 10; index += 1) {
    await expect(page.getByText(`${index}/10`, { exact: true })).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("status")).toBeVisible();
    const nextLabel = index === 10 ? ja.practice.finish : ja.practice.next;
    await expect(page.getByRole("button", { name: nextLabel, exact: true }).and(page.locator(":focus"))).toBeVisible();
    await page.keyboard.press("Enter");
  }

  const followup = page.locator('[aria-labelledby="followup-title"]');
  await expect(followup.locator("#followup-title")).toHaveText(ja.studyGoal.focus);
  await followup.getByRole("button", { name: ja.toeic.sections.LIS, exact: true }).click();

  await expect(followup.locator("#followup-title")).toHaveText(ja.nextStep.askDate);
  const dateInput = followup.locator('input[name="examDate"]');
  const minDate = await dateInput.getAttribute("min");
  expect(minDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const examDate = new Date(Date.parse(minDate!) + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await dateInput.fill(examDate);
  await followup.getByRole("button", { name: ja.nextStep.saveDate }).click();

  const savedStatus = page.getByRole("status");
  await expect(savedStatus).toContainText(ja.nextStep.daysLeft.replace("{count}", "30"));
  await expect(savedStatus.getByRole("link", { name: ja.nextStep.seeNext })).toHaveAttribute("href", "/ja/toeic");

  await page.getByRole("button", { name: ja.results.restart }).click();
  for (let index = 1; index <= 10; index += 1) {
    await expect(page.getByText(`${index}/10`, { exact: true })).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("status")).toBeVisible();
    const nextLabel = index === 10 ? ja.practice.finish : ja.practice.next;
    await expect(page.getByRole("button", { name: nextLabel, exact: true }).and(page.locator(":focus"))).toBeVisible();
    await page.keyboard.press("Enter");
  }

  await expect(page.getByRole("button", { name: ja.results.restart })).toBeVisible();
  await expect(page.locator("#followup-title")).toHaveCount(0);
  await expect(page.getByText(ja.nextStep.seeNext)).toHaveCount(0);

  await page.goto("/ja/toeic");
  const updatedNext = page.locator('section[aria-labelledby="next-step-title"]');
  await expect(updatedNext.locator("#next-step-title")).toHaveText(
    ja.nextStep.setTitle.replace("{topic}", ja.toeic.parts["2"].name).replace("{count}", "10"),
  );
  await expect(updatedNext).toContainText(ja.nextStep.focusReason);
  await expect(updatedNext.getByRole("link", { name: ja.nextStep.go })).toHaveAttribute(
    "href",
    "/ja/toeic/practice/part-2?set=10&target=700&round=2",
  );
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
