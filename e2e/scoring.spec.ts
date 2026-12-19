import { expect, test, type Page } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };

const cases = [
  { locale: "en", prefix: "", messages: en },
  { locale: "ja", prefix: "/ja", messages: ja },
  { locale: "zh", prefix: "/zh", messages: zh },
  { locale: "vi", prefix: "/vi", messages: vi },
];

const ACTIVE_EXAM_KEY = "gokaku:exam:v1";
const PRACTICE_LINK = '[data-scoring-practice="true"]';

function checker(page: Page) {
  const form = page.locator("form");
  return {
    level: page.getByRole("combobox", { name: en.scoring.level, exact: true }),
    inputs: form.getByRole("textbox"),
    submit: form.getByRole("button", { name: en.scoring.check }),
    verdict: page.getByRole("status"),
  };
}

function readStorage(page: Page) {
  return page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
}

async function waitForExamContext(page: Page) {
  await expect.poll(async () => (await readStorage(page)).local[ACTIVE_EXAM_KEY]).toBe("jlpt");
}

async function openChecker(page: Page) {
  await page.goto("/en/jlpt/scoring");
  await waitForExamContext(page);
}

async function fillScores(page: Page, scores: string[]) {
  const { inputs } = checker(page);
  for (const [index, score] of scores.entries()) await inputs.nth(index).fill(score);
}

for (const { locale, prefix, messages } of cases) {
  test(`${locale} scoring page answers above the fold and links straight to N2 listening`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${prefix}/jlpt/scoring`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://gokaku.me${prefix}/jlpt/scoring`);
    await expect(page.getByRole("heading", { name: messages.scoring.whyTitle })).toBeInViewport();
    await expect(page.getByText(messages.scoring.whyAnswer)).toBeInViewport();
    await expect(page.getByRole("table").getByText("40", { exact: true }).first()).toBeInViewport();
    await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(4);
    await expect(page.locator(PRACTICE_LINK)).toHaveAttribute("href", `${prefix}/jlpt/n2/practice/lis`);

    for (const theme of ["zen", "pop", "arcade"]) {
      await page.evaluate((selected) => window.localStorage.setItem("gokaku:theme:v1", selected), theme);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }

    await page.locator(PRACTICE_LINK).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/jlpt/n2/practice/lis$`));
  });
}

test("the checker judges both N2 examples from the keyboard and keeps scores out of the URL and storage", async ({ page }) => {
  await openChecker(page);
  const { inputs, verdict } = checker(page);
  const storedBefore = await readStorage(page);
  const leaks: string[] = [];
  page.on("request", (request) => {
    const carriesScore = /=(40|32|31|18|19)(&|$)/.test(new URL(request.url()).search);
    if (request.method() !== "GET" || carriesScore) leaks.push(`${request.method()} ${request.url()}`);
  });

  await inputs.first().focus();
  for (const score of ["40", "32", "18"]) {
    await page.keyboard.type(score);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(verdict).toContainText(en.scoring.outcomes.sectionShort.replace("{level}", "N2"));
  await expect(verdict).toContainText("1 point short");
  await expect(verdict).toContainText(en.scoring.exact);
  await expect(verdict.locator(PRACTICE_LINK)).toHaveCount(1);
  await expect(verdict.locator(PRACTICE_LINK)).toHaveAttribute("href", "/jlpt/n2/practice/lis");

  await inputs.nth(1).fill("31");
  await expect(verdict).toBeEmpty();
  await inputs.nth(2).fill("19");
  await inputs.nth(2).press("Enter");
  await expect(verdict).toContainText(en.scoring.outcomes.pass.replace("{level}", "N2"));

  await expect(page).toHaveURL(/\/jlpt\/scoring$/);
  expect(await readStorage(page)).toEqual(storedBefore);
  expect(leaks).toEqual([]);
});

test("the checker flags missing, decimal and out-of-range scores and accepts zero", async ({ page }) => {
  await openChecker(page);
  const { inputs, submit, verdict } = checker(page);
  await fillScores(page, ["", "19.5", "61"]);
  await submit.click();
  await expect(page.getByText(en.scoring.missing)).toBeVisible();
  await expect(page.getByText(en.scoring.notInteger)).toBeVisible();
  await expect(page.getByText(en.scoring.outOfRange.replace("{max}", "60"))).toBeVisible();
  await expect(inputs.first()).toBeFocused();
  await expect(inputs.first()).toHaveAttribute("aria-invalid", "true");
  await expect(verdict).toBeEmpty();

  await fillScores(page, ["0", "60", "60"]);
  await submit.click();
  await expect(verdict).toContainText(en.scoring.outcomes.sectionShort.replace("{level}", "N2"));
  await expect(verdict.locator(PRACTICE_LINK)).toHaveCount(2);
});

test("switching level clears the checker and N5 uses two scoring sections", async ({ page }) => {
  await openChecker(page);
  const { level, inputs, submit, verdict } = checker(page);
  await fillScores(page, ["40", "31", "19"]);
  await submit.click();
  await expect(verdict).not.toBeEmpty();

  await level.focus();
  await level.selectOption("n5");
  await expect(level).toBeFocused();
  await expect(inputs).toHaveCount(2);
  await expect(inputs.first()).toHaveValue("");
  await expect(inputs.last()).toHaveValue("");
  await expect(verdict).toBeEmpty();

  await fillScores(page, ["37", "60"]);
  await submit.click();
  await expect(verdict.locator(PRACTICE_LINK)).toHaveCount(3);
  for (const section of ["voc", "gra", "rea"]) {
    await expect(verdict.locator(`[href="/jlpt/n5/practice/${section}"]`)).toBeVisible();
  }
});

test("a level page opens the checker on its own level and a manual switch still works", async ({ page }) => {
  await page.goto("/zh/jlpt/n4");
  await page.getByRole("link", { name: zh.level.checkScores.replace("{level}", "N4") }).press("Enter");
  await expect(page).toHaveURL(/\/zh\/jlpt\/scoring#check-n4$/);
  const level = page.getByRole("combobox", { name: zh.scoring.level, exact: true });
  await expect(level).toHaveValue("n4");
  await expect(level).toBeInViewport();
  await expect(page.locator("form").getByRole("textbox")).toHaveCount(2);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://gokaku.me/zh/jlpt/scoring");

  await level.selectOption("n1");
  await expect(level).toHaveValue("n1");
  await expect(page.locator("form").getByRole("textbox")).toHaveCount(3);

  await page.goto("/jlpt/scoring#check-n3");
  await expect(page.getByRole("combobox", { name: en.scoring.level, exact: true })).toHaveValue("n3");
});
