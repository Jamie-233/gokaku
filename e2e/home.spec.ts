import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";

const cases = [
  { locale: "en", prefix: "", messages: en },
  { locale: "ja", prefix: "/ja", messages: ja },
  { locale: "zh", prefix: "/zh", messages: zh },
  { locale: "vi", prefix: "/vi", messages: vi },
];

for (const { locale, prefix, messages } of cases) {
  test(`home page renders in ${locale}`, async ({ page }) => {
    await page.goto(prefix || "/en");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.home.title);
    await expect(page.getByText(messages.home.description)).toBeVisible();

    const guide = page.getByRole("region", { name: messages.home.askExam });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.toeic) })).toBeEnabled();
    await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.itpassport) })).toHaveCount(0);
    await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.eiken) })).toHaveCount(0);
    await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.toeic) })).toContainText(messages.home.freeBadge);
    await expect(page.locator("#pricing")).toContainText(messages.play.exams.itpassport);
    for (const chip of [messages.home.chip1, messages.home.chip2, messages.home.chip3]) await expect(page.getByRole("listitem").filter({ hasText: chip }).first()).toBeVisible();

    if (locale === "ja") {
      await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.jlpt) })).toHaveCount(0);
      await expect(guide.getByRole("link", { name: messages.home.asideJlpt })).toHaveAttribute("href", "/ja/jlpt");
      await expect(page.locator("a[href*='/pricing']")).toHaveCount(0);
      await expect(page.getByText(messages.home.jlptPass)).toHaveCount(0);
    } else {
      await expect(guide.getByRole("button", { name: new RegExp(messages.play.exams.jlpt) })).toBeEnabled();
      await expect(guide.getByRole("link", { name: messages.home.asideJlpt })).toHaveCount(0);
      await expect(page.locator("#pricing").getByRole("link", { name: messages.home.seePricing })).toHaveAttribute(
        "href",
        `${prefix}/pricing?exam=jlpt`,
      );
    }
  });
}

for (const { locale, prefix, messages, stem, wrong, right, tag } of [
  { locale: "ja", prefix: "/ja", messages: ja, stem: "brief power outage", wrong: "Although", right: "Despite", tag: "TOEIC · Part 5" },
  { locale: "zh", prefix: "/zh", messages: zh, stem: "エアコンの売れ行き", wrong: "にしては", right: "とともに", tag: "JLPT N2" },
]) {
  test(`the ${locale} home page lets a visitor answer a free question below the first screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(prefix);
    const trial = page.locator("#features").getByText(messages.home.trialTag).locator("xpath=ancestor::div[contains(@class,'guide-panel')]");
    await expect(trial).toContainText(tag);
    await expect(trial).toContainText(stem);
    const heroBottom = await page.getByRole("heading", { level: 1 }).evaluate((heading) => heading.closest("section")!.getBoundingClientRect().bottom);
    expect((await trial.boundingBox())!.y).toBeGreaterThanOrEqual(heroBottom);
    await trial.getByRole("button").filter({ hasText: wrong }).click();
    await expect(trial.getByRole("button").filter({ hasText: wrong })).toContainText(messages.practice.yourAnswer);
    await expect(trial.getByRole("button").filter({ hasText: right })).toContainText(messages.practice.rightTag);
    await expect(trial.getByRole("status")).toContainText(messages.home.trialMore);
    await expect(trial.getByRole("button").filter({ hasText: right })).toBeDisabled();
    for (const href of ["practice", "mock"]) await expect(page.locator(`#features a[href*="/${href}"]`).first()).toBeVisible();
  });
}

test("Japanese first-time visitor picks TOEIC 700, lands on /ja/toeic and sees the recommended short set", async ({ page }) => {
  await page.goto("/ja");
  const guide = page.locator("#exams");
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(ja.home.askExam);
  await guide.getByRole("button", { name: new RegExp(ja.play.exams.toeic) }).click();

  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(ja.studyGoal.score);
  await guide.getByRole("button", { name: ja.studyGoal.points.replace("{n}", "700"), exact: true }).click();

  await expect(page).toHaveURL(/\/ja\/toeic$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ja.toeic.title);
  await expect(page.locator("#goal").getByRole("status")).toContainText("700点");

  const nextCard = page.locator('section[aria-labelledby="next-step-title"]');
  await expect(nextCard).toBeVisible();
  await expect(nextCard.locator("#next-step-title")).toHaveText(
    ja.nextStep.setTitle.replace("{topic}", ja.toeic.parts["5"].name).replace("{count}", "10"),
  );
  await expect(nextCard).toContainText(ja.nextStep.targetReason.replace("{target}", "700点"));
  await expect(nextCard.getByRole("link", { name: ja.nextStep.go })).toHaveAttribute(
    "href",
    "/ja/toeic/practice/part-5?set=10&target=700",
  );
});

test("Chinese visitor picks JLPT N2, lands on /zh/jlpt/n2 and sees welcome-back on return", async ({ page }) => {
  await page.goto("/zh");
  const guide = page.locator("#exams");
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(zh.home.askExam);
  await guide.getByRole("button", { name: new RegExp(zh.play.exams.jlpt) }).click();

  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(zh.studyGoal.level);
  await guide.getByRole("button", { name: "N2", exact: true }).click();

  await expect(page).toHaveURL(/\/zh\/jlpt\/n2$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(zh.jlpt.level.replace("{level}", "N2"));

  await page.goto("/zh");
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText(zh.play.exams.jlpt);
  await expect(guide).toContainText(zh.studyGoal.targetValue.replace("{target}", "N2"));
  await expect(guide.getByRole("link", { name: zh.studyGoal.practice })).toHaveAttribute("href", "/zh/jlpt/n2");
  await expect(guide.getByRole("button", { name: zh.home.switchExam })).toBeVisible();
});

test("home exam guide still navigates to the chosen exam when localStorage is unavailable", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage disabled");
      },
    });
  });

  await page.goto("/ja");
  await page.locator("#exams").getByRole("button", { name: new RegExp(ja.play.exams.toeic) }).click();
  await page.locator("#exams").getByRole("button", { name: ja.studyGoal.points.replace("{n}", "700"), exact: true }).click();
  await expect(page).toHaveURL(/\/ja\/toeic$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ja.toeic.title);
  await expect(page.locator('section[aria-labelledby="next-step-title"]')).toBeVisible();

  await page.goto("/zh");
  await page.locator("#exams").getByRole("button", { name: new RegExp(zh.play.exams.jlpt) }).click();
  await page.locator("#exams").getByRole("button", { name: "N2", exact: true }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n2$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(zh.jlpt.level.replace("{level}", "N2"));

  expect(errors).toEqual([]);
});

test("choosing a new target keeps the focus and exam date already saved", async ({ page }) => {
  await page.goto("/zh");
  await page.evaluate(() =>
    localStorage.setItem("gokaku:goal:v1:guest:toeic", JSON.stringify({ target: "700", focus: "rea", examDate: "2099-05-23", asked: true })),
  );
  await page.reload();
  const guide = page.locator("#exams");
  await guide.getByRole("button", { name: new RegExp(zh.play.exams.toeic) }).click();
  await guide.getByRole("button", { name: zh.studyGoal.points.replace("{n}", "800"), exact: true }).click();
  await expect(page).toHaveURL(/\/zh\/toeic$/);
  const summary = page.locator("#goal").getByRole("status");
  await expect(summary).toContainText("800");
  await expect(summary).toContainText(zh.toeic.sections.REA);
});

test("English URLs drop the locale prefix", async ({ page }) => {
  await page.goto("/en/jlpt");
  await expect(page).toHaveURL(/localhost:\d+\/jlpt$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.jlpt.title);
});

test("language menu switches to Chinese", async ({ page }) => {
  await page.goto("/vi/jlpt/n3");
  await page.getByRole("button", { name: vi.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.zh.nativeName }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n3$/);
  await expect(page.getByRole("heading", { level: 2, name: zh.level.practiceTitle })).toBeVisible();
});

test("the browser language picks the first page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vi$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
});

test("a manual language choice outlasts the browser language", async ({ page }) => {
  await page.goto("/vi");
  await page.getByRole("button", { name: vi.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.en.nativeName }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test.describe("unsupported browser languages", () => {
  test.use({ locale: "fr-FR" });

  test("get English at the root", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test("public pages carry canonical, language alternates and a share image", async ({ page }) => {
  await page.goto("/zh/jlpt/n3");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/zh\/jlpt\/n3$/);
  await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveAttribute("href", /\/vi\/jlpt\/n3$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /gokaku\.me\/jlpt\/n3$/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/.+\.jpg$/);
  const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(schemas.map((schema) => JSON.parse(schema)["@type"])).toContain("Course");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("personal pages are kept out of search", async ({ page }) => {
  await page.goto("/mistakes");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});
