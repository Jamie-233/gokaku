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

  const counterText = (await page.getByText(/^\d+\/\d+$/).first().textContent()) ?? "3/5";
  const total = Number(counterText.split("/")[1] ?? "5");

  if (total <= 12) {
    while (true) {
      await page.keyboard.press("1");
      const nextButton = page.getByRole("button", { name: new RegExp(`${vi.practice.next}|${vi.practice.finish}`) });
      const label = (await nextButton.textContent()) ?? "";
      await nextButton.click();
      if (label.includes(vi.practice.finish)) break;
    }
    await expect(page.getByRole("button", { name: /Làm lại \d+ câu sai/ })).toBeVisible();
  }

  await page.goto("/vi/mistakes");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.title })).toBeVisible();
  await expect(page.locator("main li").first()).toBeVisible();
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
