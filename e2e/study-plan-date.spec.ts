import { expect, test, type Page } from "@playwright/test";
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };

const PLAN_KEY = "gokaku:records:v1:guest:study:plan:n2";
const countdown = new RegExp(studyZh.planDaysLeft.replace("{days}", "\\d+"));

async function openPlan(page: Page, now: string, saved?: Record<string, unknown>) {
  await page.clock.install({ time: new Date(now) });
  if (saved) {
    await page.addInitScript(
      ([key, value]) => {
        if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
      },
      [PLAN_KEY, JSON.stringify(saved)] as const,
    );
  }
  await page.goto("/zh/jlpt/n2/plan");
  await expect(page.getByRole("button", { name: studyZh.dailyStartCta })).toBeVisible();
}

test("the plan has no countdown until the learner sets an exam date", async ({ page }) => {
  await openPlan(page, "2026-12-25T03:00:00Z");
  const dateInput = page.locator('input[type="date"]');
  await expect(page.getByText(studyZh.planDateUnset)).toBeVisible();
  await expect(page.getByText(countdown)).toHaveCount(0);
  await expect(dateInput).toHaveValue("");

  await page.getByRole("button", { name: studyZh.planMinutesOption.replace("{minutes}", "45") }).click();
  await page.reload();
  await expect(page.getByText(studyZh.planDateUnset)).toBeVisible();
  await expect(dateInput).toHaveValue("");

  await dateInput.fill("2027-07-10");
  await expect(page.getByText(studyZh.planDaysLeft.replace("{days}", "197"))).toBeVisible();
  await page.reload();
  await expect(dateInput).toHaveValue("2027-07-10");
});

test("a date typed key by key is saved once it is complete", async ({ page }) => {
  await openPlan(page, "2026-12-25T03:00:00Z");
  const dateInput = page.locator('input[type="date"]');
  const order = await page.evaluate(() =>
    new Intl.DateTimeFormat(navigator.language).formatToParts(new Date()).map((part) => part.type),
  );
  await dateInput.focus();
  for (const part of order) {
    if (part === "day") await page.keyboard.type("08");
    if (part === "month") await page.keyboard.type("08");
    if (part === "year") await page.keyboard.type("2027");
  }
  await dateInput.blur();
  await expect(dateInput).toHaveValue("2027-08-08");
  await expect(page.getByText(countdown)).toBeVisible();
});

test("an unmarked date from the old default is kept but needs confirmation", async ({ page }) => {
  await openPlan(page, "2026-12-25T03:00:00Z", { targetDate: "2027-03-24", dailyMinutes: 30 });
  await expect(page.getByText(countdown)).toHaveCount(0);
  await page.getByRole("button", { name: studyZh.planDateConfirmCta }).click();
  await expect(page.getByText(studyZh.planDaysLeft.replace("{days}", "89"))).toBeVisible();
  await expect(page.locator('input[type="date"]')).toHaveValue("2027-03-24");
});

test("an unconfirmed date can be cleared", async ({ page }) => {
  await openPlan(page, "2026-12-25T03:00:00Z", { targetDate: "2027-03-24", dailyMinutes: 30 });
  await page.getByRole("button", { name: studyZh.planDateClearCta }).click();
  await expect(page.getByText(studyZh.planDateUnsetHint)).toBeVisible();
  const saved = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "null"), PLAN_KEY);
  expect(saved).toEqual({ targetDate: null, targetDateConfirmed: false, dailyMinutes: 30 });
});

test("the plan page moves to the next day at midnight JST", async ({ page }) => {
  await openPlan(page, "2026-12-25T14:59:00Z", { targetDate: "2027-07-10", dailyMinutes: 20 });
  await expect(page.getByText(studyZh.dailyTaskDateBadge.replace("{date}", "2026-12-25"))).toBeVisible();
  await page.clock.runFor(90_000);
  await expect(page.getByText(studyZh.dailyTaskDateBadge.replace("{date}", "2026-12-26"))).toBeVisible();
  await expect(page.getByText(studyZh.planDaysLeft.replace("{days}", "196"))).toBeVisible();
});
