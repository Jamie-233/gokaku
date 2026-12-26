import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";

const locales = [
  { locale: "en", prefix: "", path: "/en", messages: en, defaultExam: "jlpt", defaultTarget: "N2", defaultTab: "JLPT N2", defaultHref: "/jlpt/n2/practice/gra?set=10" },
  { locale: "ja", prefix: "/ja", path: "/ja", messages: ja, defaultExam: "toeic", defaultTarget: "700", defaultTab: "TOEIC Part 5", defaultHref: "/ja/toeic/practice/part-5?set=10&target=700" },
  { locale: "zh", prefix: "/zh", path: "/zh", messages: zh, defaultExam: "jlpt", defaultTarget: "N2", defaultTab: "JLPT N2", defaultHref: "/zh/jlpt/n2/practice/gra?set=10" },
  { locale: "vi", prefix: "/vi", path: "/vi", messages: vi, defaultExam: "jlpt", defaultTarget: "N2", defaultTab: "JLPT N2", defaultHref: "/vi/jlpt/n2/practice/gra?set=10" },
] as const;

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function mouthWith(page: Page, messages: (typeof locales)[number]["messages"], exam: string) {
  return page.getByRole("img", { name: fill(messages.home.mouthLabel, { exam }), exact: true });
}

test.describe("root language routing", () => {
  test("vi-VN browser is routed to Vietnamese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/vi$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  });

  test("manual language choice is remembered on future root visits", async ({ page }) => {
    await page.goto("/vi");
    await page.getByRole("button", { name: vi.localeSwitcher.label }).click();
    await page.getByRole("link", { name: LANGUAGES.en.nativeName, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/");
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("zh-CN browser", () => {
  test.use({ locale: "zh-CN" });

  test("root redirects to Chinese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh");
  });
});

test.describe("ja-JP browser", () => {
  test.use({ locale: "ja-JP" });

  test("root redirects to Japanese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/ja$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  });
});

test.describe("unsupported browser language", () => {
  test.use({ locale: "fr-FR" });

  test("root stays on English", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

for (const { locale, path, messages } of locales) {
  test(`first screen at 390x664 keeps title, exam chips and start button above the bottom bar in ${locale}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);

    const heading = page.getByRole("heading", { level: 1 });
    const picker = page.getByRole("group", { name: messages.home.pickLabel });
    const startButton = page.getByRole("link", { name: messages.home.start }).first();
    const bottomNav = page.getByRole("navigation", { name: messages.nav.main });

    await expect(heading).toHaveText(messages.home.title);
    await expect(picker).toBeVisible();
    await expect(startButton).toBeVisible();
    await expect(bottomNav).toBeVisible();

    const navBox = (await bottomNav.boundingBox())!;
    for (const element of [heading, picker, startButton]) {
      const box = (await element.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(navBox.y);
    }
  });
}

for (const { locale, path, messages, defaultExam, defaultTarget, defaultTab, defaultHref } of locales) {
  test(`default exam selection matches ${locale}`, async ({ page }) => {
    await page.goto(path);
    const picker = page.getByRole("group", { name: messages.home.pickLabel });
    await expect(picker).toContainText(`${messages.play.exams[defaultExam]} ${defaultTarget}`);
    await expect(picker.getByLabel(messages.home.levelLabel)).toHaveValue(defaultTarget.toLowerCase());
    await expect(mouthWith(page, messages, `${messages.play.exams[defaultExam]} ${defaultTarget}`)).toBeVisible();
    await expect(page.locator(".monster-food")).toHaveText(defaultTarget);

    const sample = page.getByRole("region", { name: messages.home.sampleLabel });
    await expect(sample.getByRole("button", { name: defaultTab, exact: true })).toHaveAttribute("aria-pressed", "true");

    const startLinks = page.getByRole("link", { name: messages.home.start });
    await expect(startLinks).toHaveCount(2);
    for (let index = 0; index < 2; index += 1) {
      await expect(startLinks.nth(index)).toHaveAttribute("href", defaultHref);
    }
  });
}

test("picking another exam or level updates the mouth snack, sample tab, both start links, and survives reload", async ({ page }) => {
  await page.goto("/zh");
  const picker = page.getByRole("group", { name: zh.home.pickLabel });
  const snack = page.locator(".monster-food");
  const sample = page.getByRole("region", { name: zh.home.sampleLabel });
  const startLinks = page.getByRole("link", { name: zh.home.start });

  await expect(snack).toHaveText("N2");
  const jlptArt = await snack.innerHTML();

  await picker.getByLabel(zh.home.levelLabel).selectOption("n3");
  await expect(picker).toContainText("JLPT N3");
  await expect(snack).toHaveText("N3");
  await expect(mouthWith(page, zh, "JLPT N3")).toBeVisible();
  await expect(startLinks.nth(0)).toHaveAttribute("href", "/zh/jlpt/n3/practice/gra?set=10");
  await expect(startLinks.nth(1)).toHaveAttribute("href", "/zh/jlpt/n3/practice/gra?set=10");

  await picker.getByRole("button", { name: zh.play.exams.toeic, exact: true }).click();
  await expect(picker).toContainText("TOEIC 700");
  await expect(snack).toHaveText("700");
  await expect(mouthWith(page, zh, "TOEIC 700")).toBeVisible();
  expect(await snack.innerHTML()).not.toBe(jlptArt);
  await expect(sample.getByRole("button", { name: "TOEIC Part 5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(startLinks.nth(0)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=700");
  await expect(startLinks.nth(1)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=700");

  await picker.getByLabel(zh.home.levelLabel).selectOption("800");
  await expect(snack).toHaveText("800");
  await expect(startLinks.nth(0)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");
  await expect(startLinks.nth(1)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");

  await page.reload();
  await expect(picker).toContainText("TOEIC 800");
  await expect(snack).toHaveText("800");
  await expect(sample.getByRole("button", { name: "TOEIC Part 5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(startLinks.nth(0)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");
  await expect(startLinks.nth(1)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");
});

test("query parameters ?exam=toeic&level=800 open directly with TOEIC 800", async ({ page }) => {
  await page.goto("/zh?exam=toeic&level=800");
  const picker = page.getByRole("group", { name: zh.home.pickLabel });
  const sample = page.getByRole("region", { name: zh.home.sampleLabel });
  const startLinks = page.getByRole("link", { name: zh.home.start });

  await expect(picker).toContainText("TOEIC 800");
  await expect(picker.getByLabel(zh.home.levelLabel)).toHaveValue("800");
  await expect(page.locator(".monster-food")).toHaveText("800");
  await expect(sample.getByRole("button", { name: "TOEIC Part 5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(startLinks.nth(0)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");
  await expect(startLinks.nth(1)).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=800");
});

test("choosing a new target keeps the focus and exam date already saved", async ({ page }) => {
  await page.goto("/zh");
  await page.evaluate(() =>
    localStorage.setItem("gokaku:goal:v1:guest:toeic", JSON.stringify({ target: "700", focus: "rea", examDate: "2099-05-23", asked: true })),
  );
  await page.reload();
  const picker = page.getByRole("group", { name: zh.home.pickLabel });
  await picker.getByRole("button", { name: zh.play.exams.toeic, exact: true }).click();
  await picker.getByLabel(zh.home.levelLabel).selectOption("800");

  await page.goto("/zh/toeic");
  const summary = page.locator("#goal").getByRole("status");
  await expect(summary).toContainText("800");
  await expect(summary).toContainText(zh.toeic.sections.REA);
});

test("home exam picker works without errors when localStorage is unavailable", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage disabled");
      },
    });
  });

  await page.goto("/zh");
  const picker = page.getByRole("group", { name: zh.home.pickLabel });
  await picker.getByRole("button", { name: zh.play.exams.toeic, exact: true }).click();
  await expect(picker).toContainText("TOEIC 700");
  await expect(page.getByRole("link", { name: zh.home.start }).first()).toHaveAttribute("href", "/zh/toeic/practice/part-5?set=10&target=700");
  expect(errors).toEqual([]);
});

test("sample question hides the answer in HTML before answering, delays reveal on a wrong choice, and saves the mistake", async ({ page }) => {
  const response = await page.goto("/zh");
  const html = await response!.text();
  expect(html).not.toContain("动词原形＋とともに");
  expect(html).not.toContain("persuasive 为形容词");
  expect(html).not.toContain('"answer":3');

  const sample = page.getByRole("region", { name: zh.home.sampleLabel });
  await expect(sample).toContainText("エアコンの売れ行き");
  await expect(sample).toContainText(zh.home.tapHint);

  const wrongButton = sample.getByRole("button").filter({ hasText: "にしては" });
  const rightButton = sample.getByRole("button").filter({ hasText: "とともに" });

  await wrongButton.click();

  await expect(sample.getByRole("status")).toContainText(zh.home.firstWrong);
  await expect(sample.getByRole("status")).toContainText(zh.home.firstWrongNote);
  await expect(wrongButton).toContainText(zh.practice.yourAnswer);
  await expect(rightButton).not.toContainText(zh.practice.rightTag);
  await expect(rightButton).not.toContainText("动词原形＋とともに");
  await expect(sample.getByRole("link", { name: zh.home.again })).toHaveCount(0);

  await expect(rightButton).toContainText(zh.practice.rightTag, { timeout: 5000 });
  await expect(rightButton).toContainText("动词原形＋とともに");
  await expect(sample.getByRole("status")).toContainText(zh.home.answeredWrong);
  await expect(sample.getByRole("status")).toContainText(zh.home.answeredWrongNote);
  await expect(sample.getByRole("link", { name: zh.home.again })).toHaveAttribute("href", "/zh/jlpt/n2/practice/gra?set=10");
  await expect(rightButton).toBeDisabled();

  await page.goto("/zh/jlpt/mistakes");
  await expect(page.locator("main")).toContainText("エアコンの売れ行き");
});

test("sample question wrong answer explains why the chosen wrong option is wrong before revealing the answer", async ({ page }) => {
  await page.goto("/zh");
  const sample = page.getByRole("region", { name: zh.home.sampleLabel });
  const optionWith = (text: string) => sample.getByRole("button").filter({ has: page.getByText(text, { exact: true }) });
  const wrongButton = optionWith("にしては");
  const otherWrongButton = optionWith("からには");

  await wrongButton.click();
  await expect(sample.getByRole("status")).toContainText(zh.home.firstWrong);
  await expect(wrongButton).toContainText("而气温升高后空调销量上升完全合乎常理");
  await expect(otherWrongButton).not.toContainText("后句需要接决心、义务或主观判断");

  await expect(otherWrongButton).toContainText("后句需要接决心、义务或主观判断", { timeout: 5000 });
});

test("sample question right answer reveals the explanation and next link immediately", async ({ page }) => {
  await page.goto("/ja");
  const sample = page.getByRole("region", { name: ja.home.sampleLabel });
  await expect(sample).toContainText("Ms. Nakamura delivered");

  const rightButton = sample.getByRole("button").filter({ has: page.getByText("persuasive", { exact: true }) });
  await rightButton.click();

  await expect(rightButton).toContainText(ja.practice.rightTag, { timeout: 10000 });
  await expect(sample.getByRole("status")).toContainText(ja.home.answeredRight, { timeout: 500 });
  await expect(sample.getByRole("status")).toContainText(ja.home.answeredRightNote, { timeout: 500 });
  await expect(rightButton).toContainText("形容詞", { timeout: 500 });
  await expect(sample.getByRole("link", { name: ja.home.again })).toHaveAttribute("href", "/ja/toeic/practice/part-5?set=10&target=700", { timeout: 500 });
});

test("all exams section filters by category and search terms and keeps upcoming exams unlinked", async ({ page }) => {
  await page.goto("/zh");
  const hub = page.locator("#exams");
  const categories = hub.getByRole("group", { name: zh.home.categoryLabel });
  const filter = hub.getByRole("searchbox", { name: zh.home.searchLabel });

  await expect(categories.getByRole("button", { name: zh.home.allCategories, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toBeVisible();
  await expect(hub.getByRole("link", { name: zh.play.exams.toeic, exact: true })).toBeVisible();

  for (const upcomingName of [zh.play.exams.itpassport, zh.play.exams.eiken]) {
    const item = hub.locator("li").filter({ hasText: upcomingName }).first();
    await expect(item).toBeVisible();
    await expect(item).toContainText(zh.home.soon);
    await expect(item.locator("a")).toHaveCount(0);
  }

  await categories.getByRole("button", { name: zh.home.categories.it, exact: true }).click();
  await expect(categories.getByRole("button", { name: zh.home.categories.it, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(hub).toContainText(zh.play.exams.itpassport);
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toHaveCount(0);
  await expect(hub.getByRole("link", { name: zh.play.exams.toeic, exact: true })).toHaveCount(0);

  await categories.getByRole("button", { name: zh.home.categories.language, exact: true }).click();
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toBeVisible();
  await expect(hub.getByRole("link", { name: zh.play.exams.toeic, exact: true })).toBeVisible();
  await expect(hub).not.toContainText(zh.play.exams.itpassport);

  await categories.getByRole("button", { name: zh.home.allCategories, exact: true }).click();

  await filter.fill("n2");
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toBeVisible();
  await expect(hub.getByRole("link", { name: zh.play.exams.toeic, exact: true })).toHaveCount(0);

  await filter.fill("托业");
  await expect(hub.getByRole("link", { name: zh.play.exams.toeic, exact: true })).toBeVisible();
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toHaveCount(0);

  await filter.fill("ITパスポート");
  await expect(hub).toContainText(zh.play.exams.itpassport);
  await expect(hub.getByRole("link", { name: zh.play.exams.jlpt, exact: true })).toHaveCount(0);

  await filter.fill("基本情報");
  await expect(hub).toContainText(fill(zh.home.searchEmpty, { query: "基本情報" }));
});

async function standsOver(figure: Locator, step: Locator) {
  const [figureBox, stepBox] = await Promise.all([figure.boundingBox(), step.boundingBox()]);
  if (!figureBox || !stepBox) return false;
  const middle = figureBox.x + figureBox.width / 2;
  return middle > stepBox.x && middle < stepBox.x + stepBox.width;
}

test("retest track updates status text and monster when tapping steps", async ({ page }) => {
  await page.goto("/zh");
  const section = page.locator('section[aria-labelledby="retest-title"]');
  const status = section.getByRole("status");
  const monster = section.locator("svg.wasure-sticker");
  const trackSteps = [
    { label: zh.home.retestSteps.first, expected: zh.home.retestStart },
    { label: zh.home.retestSteps.second, expected: fill(zh.home.retestProgress, { done: 1, left: 3 }) },
    { label: zh.home.retestSteps.fourth, expected: fill(zh.home.retestProgress, { done: 3, left: 1 }) },
  ];

  await expect(section.getByRole("button", { name: zh.home.retestSteps.third, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(status).toHaveText(fill(zh.home.retestProgress, { done: 2, left: 2 }));
  const seenArt = new Set([await monster.innerHTML()]);

  for (const step of trackSteps) {
    const button = section.getByRole("button", { name: step.label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(status).toHaveText(step.expected);
    await expect.poll(() => standsOver(monster, button)).toBe(true);
    seenArt.add(await monster.innerHTML());
  }

  expect(seenArt.size).toBe(4);
});

for (const { locale, path } of locales) {
  test(`no sideways scrolling across widths in ${locale}`, async ({ page }) => {
    await page.goto(path);
    for (const width of [320, 360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${locale} at ${width}px`).toBeLessThanOrEqual(0);
    }
  });
}

for (const { locale, path, messages } of locales) {
  test(`exam tab scrolls to the exam list in ${locale}`, async ({ page }) => {
    await page.goto(path);
    const list = page.locator("#exams");
    await expect(list).not.toBeInViewport();
    await page.getByRole("navigation", { name: messages.nav.main }).getByRole("link", { name: messages.nav.exams, exact: true }).click();
    await expect.poll(async () => Math.abs((await list.boundingBox())?.y ?? Infinity)).toBeLessThan(100);
  });
}

test("mobile navigation shows bottom bar items, header sign-in for guests, and theme switch in footer", async ({ page }) => {
  await page.goto("/en");
  const bottomNav = page.getByRole("navigation", { name: en.nav.main });
  const navLinks = bottomNav.getByRole("link");
  await expect(navLinks).toHaveCount(5);
  await expect(navLinks.nth(0)).toHaveText(en.nav.home);
  await expect(navLinks.nth(0)).toHaveAttribute("href", "/");
  await expect(navLinks.nth(1)).toHaveText(en.nav.exams);
  await expect(navLinks.nth(1)).toHaveAttribute("href", "/#exams");
  await expect(navLinks.nth(2)).toContainText(en.nav.today);
  await expect(navLinks.nth(2)).toHaveAttribute("href", "/today");
  await expect(navLinks.nth(3)).toHaveText(en.nav.mistakesShort);
  await expect(navLinks.nth(3)).toHaveAttribute("href", "/mistakes");
  await expect(navLinks.nth(4)).toHaveText(en.nav.me);
  await expect(navLinks.nth(4)).toHaveAttribute("href", "/account");

  const header = page.locator("header").first();
  await expect(header.getByRole("link", { name: en.nav.signIn, exact: true })).toBeVisible();
  await expect(header.getByRole("link", { name: en.nav.signIn, exact: true })).toHaveAttribute("href", "/account");
  await expect(header.getByRole("button", { name: en.themeSwitcher.label })).toHaveCount(0);

  const footer = page.locator("footer");
  await expect(footer.getByRole("button", { name: en.themeSwitcher.label })).toBeVisible();
});

test("English URLs drop the locale prefix", async ({ page }) => {
  await page.goto("/en/jlpt");
  await expect(page).toHaveURL(/localhost:\d+\/jlpt$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.jlpt.title);
});

test("language menu switches to Chinese", async ({ page }) => {
  await page.goto("/vi/jlpt/n3");
  await page.getByRole("button", { name: vi.localeSwitcher.label }).click();
  await page.getByRole("link", { name: LANGUAGES.zh.nativeName, exact: true }).click();
  await expect(page).toHaveURL(/\/zh\/jlpt\/n3$/);
  await expect(page.getByRole("heading", { level: 2, name: zh.level.practiceTitle })).toBeVisible();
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
  for (const path of ["/mistakes", "/today"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  }
});
