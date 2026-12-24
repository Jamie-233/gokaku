import { expect, test } from "@playwright/test";
import vi from "../messages/vi.json" with { type: "json" };

test("practice grades answers, celebrates, and sends misses to review", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await expect(page.getByRole("navigation", { name: vi.nav.main })).toHaveCount(0);

  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.getByRole("button", { name: vi.practice.next }).click();

  await page.getByRole("button", { name: "Đáp án 4" }).click();
  await expect(page.getByText(/Đáp án đúng là [1-3]\./)).toBeVisible();
  await page.keyboard.press("Enter");

  const counter = page.getByText(/^3\/\d+$/);
  await expect(counter).toBeVisible();
  const total = Number((await counter.innerText()).split("/")[1]);
  for (let index = 3; index <= total; index++) {
    await expect(page.getByText(`${index}/${total}`, { exact: true })).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("status")).toBeVisible();
    const label = index === total ? vi.practice.finish : vi.practice.next;
    await expect(page.getByRole("button", { name: label, exact: true }).and(page.locator(":focus"))).toBeVisible();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("button", { name: /Làm lại \d+ câu sai/ })).toBeVisible();

  await page.goto("/vi/mistakes");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.title })).toBeVisible();
  await expect(page.locator("main li").first()).toBeVisible();
});

test("a fresh mistake opens to its answer and explanation while review stays honest about timing", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: "Đáp án 1" }).click();
  await expect(page.getByText(/Đáp án đúng là [2-4]\./)).toBeVisible();

  await page.goto("/vi/jlpt/mistakes");
  const card = page.getByRole("button", { name: vi.mistakes.showAnswer }).first();
  await expect(card).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText(vi.mistakes.correctAnswer, { exact: true })).toHaveCount(0);
  await card.click();
  const panel = page.locator("main li").first();
  await expect(panel.getByText(vi.mistakes.correctAnswer, { exact: true })).toBeVisible();
  await expect(panel.getByText(vi.practice.yourAnswer, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/vi/jlpt/mistakes/review");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.notDueTitle })).toBeVisible();
  await expect(page.getByText(vi.mistakes.nothingDueTitle)).toHaveCount(0);
  await page.getByRole("link", { name: vi.mistakes.openList }).click();
  await expect(page).toHaveURL(/\/vi\/jlpt\/mistakes$/);
});

test("practice supports left/right navigation buttons, arrow keys, and Enter next", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  const prevBtn = page.getByRole("button", { name: vi.practice.prev });
  const nextBtn = page.getByRole("button", { name: vi.practice.nextQuestion, exact: true });

  await expect(prevBtn).toBeDisabled();
  await expect(nextBtn).toBeEnabled();

  await nextBtn.click();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await expect(prevBtn).toBeEnabled();

  await prevBtn.click();
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();

  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
});

test("furigana toggle hides readings and remembers the choice", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/rea");
  const reading = page.locator("rt").first();
  await expect(reading).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: vi.practice.furiganaHide }).click();
  await expect(reading).toHaveCSS("opacity", "0");
  await page.reload();
  await expect(page.locator("rt").first()).toHaveCSS("opacity", "0");
});

test("listening practice renders audio player when populated or empty state in sample fixtures", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/lis");
  const playButton = page.getByRole("button", { name: vi.audio.play });
  const emptyHeading = page.getByRole("heading", { level: 1, name: vi.practice.emptyTitle });
  await expect(playButton.or(emptyHeading)).toBeVisible();
});

test("the furigana setting on the account page applies to practice", async ({ page }) => {
  await page.goto("/vi/account");
  await page.getByRole("switch", { name: vi.account.furigana }).uncheck();
  await page.goto("/vi/jlpt/n5/practice/rea");
  await expect(page.locator("rt").first()).toHaveCSS("opacity", "0");
  await expect(page.getByRole("button", { name: vi.practice.furiganaShow })).toBeVisible();
});

test("ordinary practice restores only position and marks and protects progress when changing filters", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  const reading = page.getByRole("button", { name: vi.practice.types.kanji_reading, exact: true });
  const all = page.getByRole("button", { name: vi.practice.allTypes, exact: true });
  const total = await page.getByRole("progressbar").getAttribute("aria-valuemax");
  await reading.click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await page.getByRole("button", { name: vi.practice.flag, exact: true }).click();
  const choice = page.getByRole("button", { name: "Đáp án 2" });
  const choiceText = await choice.innerText();
  await choice.click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await reading.click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  await expect(reading).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: vi.practice.flagged, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await expect(choice).toBeEnabled();
  expect(await choice.innerText()).toBe(choiceText);
  page.once("dialog", (dialog) => dialog.dismiss());
  await all.click();
  await expect(reading).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(`1/${total}`, { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await reading.click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await expect(page.getByRole("button", { name: vi.practice.flagged, exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("practice serves questions and choices in the initial HTML", async ({ request }) => {
  const response = await request.get("/vi/jlpt/n5/practice/voc");
  expect(response.ok()).toBe(true);
  expect(await response.text()).toContain('aria-label="Đáp án 2"');
});

test("resuming on the last question does not silently end an incomplete round", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: vi.practice.types.kanji_reading, exact: true }).click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("1/2", { exact: true })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
});

test("a first-question position survives hydration, then expires with a changed set", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  const key = "gokaku:practice-resume:v1:guest:jlpt:/jlpt/n5/practice/voc";
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.ids.pop();
    localStorage.setItem(key, JSON.stringify(saved));
  }, key);
  await page.reload();
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
  await expect(page.getByText(vi.practiceResume.restored)).toHaveCount(0);
});
