import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };

test("takes sample N5 mock exam, sees estimated score, and opens share score card", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/en/jlpt/n5");
  await page.getByRole("link", { name: /N5-01/ }).click();
  await expect(page).toHaveURL(/\/jlpt\/n5\/mock\/n5-01$/);

  const lockedHeading = page.getByRole("heading", { level: 1, name: en.mock.lockedTitle });
  const chooseHeading = page.getByRole("heading", { level: 1, name: en.mock.chooseTitle });
  await expect(chooseHeading.or(lockedHeading)).toBeVisible();

  if (await chooseHeading.isVisible()) {
    await page.getByRole("button", { name: en.mock.modes.study.start }).click();
    await expect(page.getByText(/^Q1 \/ \d+ · /)).toBeVisible();
    await page.getByRole("button", { name: /^1\s/ }).click();
    await page.getByRole("button", { name: en.mock.next, exact: true }).click();
    await expect(page.getByText(/^Q2 \/ \d+ · /)).toBeVisible();

    await page.getByRole("button", { name: en.mock.submit }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: en.mock.confirmYes }).click();

    await expect(page.getByText(en.mock.result.estimatedBadge)).toBeVisible();
    await expect(page.getByText(en.mock.result.reviewTitle)).toBeVisible();
    await expect(page.getByText(`${en.mock.result.mode}: ${en.mock.modes.study.name}`)).toBeVisible();
    await expect(page.getByRole("heading", { name: en.mock.result.breakdownTitle })).toBeVisible();

    await page.getByRole("button", { name: en.shareCard.button }).click();
    await expect(page.getByRole("dialog", { name: en.shareCard.title })).toBeVisible();
    await expect(page.getByRole("button", { name: en.shareCard.downloadPng })).toBeVisible();
    await page.getByRole("button", { name: en.shareCard.close }).click();
  } else {
    await expect(page.getByRole("link", { name: en.practice.unlockCta })).toBeVisible();
  }

  expect(errors).toEqual([]);
});

for (const [locale, messages] of [["zh", zh], ["vi", vi]] as const) {
  test(`study mode keeps the full mock title and a translated section name at 375px in ${locale}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/${locale}/jlpt/n5/mock/n5-01`);
    await page.getByRole("button", { name: messages.mock.modes.study.start }).click();
    await expect(page.getByRole("timer")).toBeVisible();
    const title = page.getByText(messages.mock.title.replace("{level}", "N5").replace("{id}", "N5-01"), { exact: true });
    await expect(title).toBeVisible();
    expect(await title.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(page.getByText(new RegExp(`^Q1 / \\d+ · ${messages.sections.VOC.name}$`))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("JLPT schedule page shows JST badge and no horizontal overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/jlpt/schedule");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.schedule.title);
  await expect(page.getByText(en.schedule.timezoneBadge)).toBeVisible();
  await expect(page.getByText(en.schedule.statusPending)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/ja/jlpt/schedule");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ja.schedule.title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("drops a draft answered on an older paper and shows the result tally on a 375px screen in every theme", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/en/jlpt/n5");

  for (const theme of ["zen", "pop", "arcade"]) {
    await page.evaluate((selectedTheme) => {
      window.localStorage.setItem("gokaku:theme:v1", selectedTheme);
      window.localStorage.setItem(
        "gokaku:records:v1:guest:mock-draft:v1:n5-01",
        JSON.stringify({
          sessionId: null,
          paperKey: "0".repeat(32),
          mode: "study",
          startedAt: Date.now(),
          answers: { "N5-VOC-0001": 1 },
          flagged: {},
          index: 0,
          exam: null,
          audio: {},
        }),
      );
    }, theme);
    await page.goto("/en/jlpt/n5/mock/n5-01");
    await expect(page.getByText(en.mock.paperChanged)).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem("gokaku:records:v1:guest:mock-draft:v1:n5-01"))).toBeNull();

    await page.getByRole("button", { name: en.mock.modes.study.start }).click();
    await page.getByRole("button", { name: /^1\s/ }).click();
    await page.getByRole("button", { name: en.mock.submit }).click();
    await page.getByRole("button", { name: en.mock.confirmYes }).click();
    for (const label of [en.mock.result.tally.correct, en.mock.result.tally.wrong, en.mock.result.tally.unanswered]) {
      await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `.context/tmp/mock-result-${theme}.png`, fullPage: false });
  }

  expect(errors).toEqual([]);
});

test("keeps a recorded draft when the learner is signed out and only discards it after confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/en/jlpt/n5");
  const key = "gokaku:records:v1:guest:mock-draft:v1:n5-01";
  const draft = JSON.stringify({
    sessionId: "00000000-0000-4000-8000-000000000001",
    paperKey: "session:00000000-0000-4000-8000-000000000001",
    mode: "exam",
    startedAt: Date.now(),
    answers: { "N5-VOC-0001": 1 },
    flagged: {},
    index: 0,
    exam: { partIndex: 0, partStartedAt: Date.now() },
    audio: {},
  });
  await page.evaluate(([name, value]) => window.localStorage.setItem(name, value), [key, draft]);
  const saved = () => page.evaluate((name) => window.localStorage.getItem(name), key);

  await page.goto("/en/jlpt/n5/mock/n5-01");
  await expect(page.getByRole("heading", { name: en.mock.resume.signInTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: en.mock.resume.signIn, exact: true })).toHaveAttribute("href", /next=\/en\/jlpt\/n5\/mock\/n5-01/);
  expect(await saved()).toBe(draft);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.route("**/jlpt/n5/mock/n5-01", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.getByRole("button", { name: en.mock.resume.retry }).click();
  await expect(page.getByRole("heading", { name: en.mock.resume.unavailableTitle })).toBeVisible();
  expect(await saved()).toBe(draft);

  await page.getByRole("button", { name: en.mock.resume.discard }).click();
  expect(await saved()).toBe(draft);
  await page.getByRole("button", { name: en.mock.resume.discardConfirm }).click();
  await expect(page.getByRole("heading", { name: en.mock.chooseTitle })).toBeVisible();
  expect(await saved()).toBeNull();
});
