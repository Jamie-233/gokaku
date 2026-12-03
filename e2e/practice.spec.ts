import { expect, test } from "@playwright/test";
import vi from "../messages/vi.json" with { type: "json" };

test("practice grades answers, celebrates, and sends misses to review", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await expect(page.getByText(vi.practice.sample)).toBeVisible();
  await expect(page.getByRole("navigation", { name: vi.nav.main })).toHaveCount(0);

  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.getByRole("button", { name: vi.practice.next }).click();

  await page.getByRole("button", { name: "Đáp án 1" }).click();
  await expect(page.getByText("Đáp án đúng là 3.")).toBeVisible();
  await page.keyboard.press("Enter");

  for (let index = 0; index < 3; index += 1) {
    await page.keyboard.press("1");
    await page.getByRole("button", { name: /Tiếp theo|Xem kết quả/ }).click();
  }

  await expect(page.getByText("Còn 1 câu dành cho hội viên.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Làm lại \d+ câu sai/ })).toBeVisible();

  await page.goto("/vi/mistakes");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.title })).toBeVisible();
  await expect(page.locator("li").filter({ hasText: "先生" })).toBeVisible();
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

test("a section without questions shows the empty state", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/lis");
  await expect(page.getByRole("heading", { level: 1, name: vi.practice.emptyTitle })).toBeVisible();
});

test("the furigana setting on the account page applies to practice", async ({ page }) => {
  await page.goto("/vi/account");
  await page.getByRole("switch", { name: vi.account.furigana }).uncheck();
  await page.goto("/vi/jlpt/n5/practice/rea");
  await expect(page.locator("rt").first()).toHaveCSS("opacity", "0");
  await expect(page.getByRole("button", { name: vi.practice.furiganaShow })).toBeVisible();
});
