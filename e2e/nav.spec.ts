import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import { LANGUAGES } from "../src/i18n/languages.ts";
import { LANGUAGE_CHOICE_COOKIE } from "../src/i18n/visitorLanguage.ts";

const LOCALES = [
  { locale: "en", prefix: "", messages: en, flag: "US" },
  { locale: "ja", prefix: "/ja", messages: ja, flag: "JP" },
  { locale: "zh", prefix: "/zh", messages: zh, flag: "CN" },
  { locale: "vi", prefix: "/vi", messages: vi, flag: "VN" },
] as const;

test.describe("streamlined desktop navigation", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("Japanese TOEIC header is streamlined and exam menu handles keyboard, dismiss, stats and switch anchor", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/ja/toeic");
    const header = page.locator("header").first();
    const topNav = header.getByRole("navigation", { name: ja.nav.main });
    const examTrigger = header.getByRole("button", { name: ja.play.exams.toeic, exact: true });
    const localeTrigger = header.getByRole("button", { name: `${ja.localeSwitcher.label}: ${LANGUAGES.ja.nativeName}`, exact: true });

    await expect(examTrigger).toBeVisible();
    await expect(topNav.getByRole("link")).toHaveCount(2);
    await expect(topNav.getByRole("link", { name: ja.nav.todayTen, exact: true })).toHaveAttribute("href", "/ja/today");
    await expect(topNav.getByRole("link", { name: ja.nav.mistakes, exact: true })).toHaveAttribute("href", "/ja/toeic/mistakes");
    await expect(header.getByRole("link", { name: ja.nav.signIn, exact: true })).toBeVisible();

    await expect(localeTrigger).toBeVisible();
    await expect(localeTrigger).toHaveText("");
    await expect(localeTrigger.locator('svg[data-flag="JP"]')).toBeVisible();
    await expect(localeTrigger.locator("svg")).toHaveCount(2);

    const examBox = (await examTrigger.boundingBox())!;
    const localeBox = (await localeTrigger.boundingBox())!;
    expect(examBox.height).toBeGreaterThanOrEqual(44);
    expect(localeBox.height).toBeGreaterThanOrEqual(44);
    expect(localeBox.width).toBeGreaterThanOrEqual(44);

    const examMenu = page.locator("#exam-menu");
    await expect(examMenu).toBeHidden();

    await examTrigger.click();
    await expect(examMenu).toBeVisible();
    await expect(examTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(examMenu.getByRole("link", { name: ja.play.exams.toeic, exact: true })).toHaveAttribute("href", "/ja/toeic");
    await expect(examMenu.getByRole("link", { name: ja.nav.stats, exact: true })).toHaveAttribute("href", "/ja/toeic/stats");
    await expect(examMenu.getByRole("link", { name: ja.examNavigation.switch, exact: true })).toHaveAttribute("href", "/ja#exams");
    await expect(examMenu.getByRole("link", { name: ja.nav.pricing, exact: true })).toHaveCount(0);

    await page.keyboard.press("ArrowDown");
    await expect(examMenu.getByRole("link", { name: ja.play.exams.toeic, exact: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(examMenu.getByRole("link", { name: ja.nav.stats, exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(examMenu).toBeHidden();
    await expect(examTrigger).toHaveAttribute("aria-expanded", "false");

    await examTrigger.click();
    await expect(examMenu).toBeVisible();
    await page.locator("main").click({ position: { x: 20, y: 20 } });
    await expect(examMenu).toBeHidden();

    await examTrigger.click();
    await examMenu.getByRole("link", { name: ja.nav.stats, exact: true }).click();
    await expect(page).toHaveURL(/\/ja\/toeic\/stats$/);
    await expect(examMenu).toBeHidden();
    await expect(examTrigger).toHaveAttribute("data-active", "true");

    await examTrigger.click();
    await expect(examMenu.getByRole("link", { name: ja.nav.stats, exact: true })).toHaveAttribute("aria-current", "page");
    await examMenu.getByRole("link", { name: ja.examNavigation.switch, exact: true }).click();
    await expect(page).toHaveURL(/\/ja#exams$/);
    await expect(examMenu).toBeHidden();
    await expect.poll(async () => Math.abs((await page.locator("#exams").boundingBox())?.y ?? Infinity)).toBeLessThan(120);
    expect(errors).toEqual([]);
  });

  for (const { locale, prefix, messages, flag } of LOCALES) {
    test(`JLPT exam menu includes localized pricing and TOEIC omits it in ${locale}`, async ({ page }) => {
      await page.goto(`${prefix}/jlpt/n2`);
      const header = page.locator("header").first();
      const examTrigger = header.getByRole("button", { name: messages.play.exams.jlpt, exact: true });
      const localeTrigger = header.getByRole("button", { name: `${messages.localeSwitcher.label}: ${LANGUAGES[locale].nativeName}`, exact: true });

      await expect(localeTrigger.locator(`svg[data-flag="${flag}"]`)).toBeVisible();
      await examTrigger.click();

      const examMenu = page.locator("#exam-menu");
      await expect(examMenu).toBeVisible();
      await expect(examMenu.getByRole("link", { name: messages.play.exams.jlpt, exact: true })).toHaveAttribute("href", `${prefix}/jlpt`);
      await expect(examMenu.getByRole("link", { name: messages.nav.stats, exact: true })).toHaveAttribute("href", `${prefix}/jlpt/stats`);
      await expect(examMenu.getByRole("link", { name: messages.nav.pricing, exact: true })).toHaveAttribute("href", `${prefix}/pricing?exam=jlpt`);
      await expect(examMenu.getByRole("link", { name: messages.examNavigation.switch, exact: true })).toHaveAttribute("href", `${prefix || "/"}#exams`);

      await page.goto(`${prefix}/toeic`);
      await header.getByRole("button", { name: messages.play.exams.toeic, exact: true }).click();
      await expect(examMenu.getByRole("link", { name: messages.nav.pricing, exact: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("home and non-exam routes keep concise exam selection without inferring an exam", async ({ page }) => {
    await page.goto("/ja");
    const header = page.locator("header").first();
    await expect(page.locator("#exam-menu")).toHaveCount(0);
    const homeNav = header.getByRole("navigation", { name: ja.nav.main });
    await expect(homeNav.getByRole("link", { name: ja.nav.exams, exact: true })).toHaveAttribute("href", "/ja#exams");
    await expect(homeNav.getByRole("link", { name: ja.nav.todayTen, exact: true })).toHaveAttribute("href", "/ja/today");
    await expect(homeNav.getByRole("link", { name: ja.nav.mistakes, exact: true })).toHaveAttribute("href", "/ja/mistakes");

    await page.goto("/ja/toeic");
    await page.goto("/ja/itpassport/scoring");
    await expect(page.locator("#exam-menu")).toHaveCount(0);
    await expect(homeNav.getByRole("link", { name: ja.examNavigation.choose, exact: true })).toHaveAttribute("href", "/ja#exams");
    await expect(homeNav.getByRole("link", { name: ja.nav.mistakes, exact: true })).toHaveAttribute("href", "/ja/mistakes");
  });

  test("language flag dropdown lists all four local flags, switches route, writes cookie and closes", async ({ page, context }) => {
    await page.goto("/ja/toeic");
    const header = page.locator("header").first();
    const trigger = header.getByRole("button", { name: `${ja.localeSwitcher.label}: ${LANGUAGES.ja.nativeName}`, exact: true });
    await trigger.click();

    const menu = page.locator("#locale-menu");
    await expect(menu).toBeVisible();
    for (const { locale, flag } of LOCALES) {
      const link = menu.getByRole("link", { name: LANGUAGES[locale].nativeName, exact: true });
      await expect(link).toBeVisible();
      await expect(link.locator(`svg[data-flag="${flag}"]`)).toBeVisible();
    }
    await expect(menu.getByRole("link", { name: LANGUAGES.ja.nativeName, exact: true })).toHaveAttribute("aria-current", "true");

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    await trigger.click();
    await menu.getByRole("link", { name: LANGUAGES.vi.nativeName, exact: true }).click();
    await expect(page).toHaveURL(/\/vi\/toeic$/);
    await expect(menu).toBeHidden();
    await expect(header.getByRole("button", { name: `${vi.localeSwitcher.label}: ${LANGUAGES.vi.nativeName}`, exact: true }).locator('svg[data-flag="VN"]')).toBeVisible();

    const cookies = await context.cookies();
    expect(cookies.find(({ name }) => name === LANGUAGE_CHOICE_COOKIE)?.value).toBe("vi");
  });
});

test.describe("mobile 375px navigation and theme integrity", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("375px exam routes show compact exam menu and flag button without duplicating bottom nav", async ({ page }) => {
    await page.goto("/ja/toeic");
    const header = page.locator("header").first();
    const examTrigger = header.getByRole("button", { name: ja.play.exams.toeic, exact: true });
    const localeTrigger = header.getByRole("button", { name: `${ja.localeSwitcher.label}: ${LANGUAGES.ja.nativeName}`, exact: true });
    const bottomNav = page.getByRole("navigation", { name: ja.nav.main });

    await expect(examTrigger).toBeVisible();
    await expect(localeTrigger).toBeVisible();
    await expect(localeTrigger.locator('svg[data-flag="JP"]')).toBeVisible();
    await expect(localeTrigger.locator("svg").nth(1)).toBeVisible();
    await expect(header.getByRole("link", { name: ja.nav.todayTen })).toHaveCount(0);
    await expect(header.getByRole("link", { name: ja.nav.mistakes })).toHaveCount(0);
    await expect(bottomNav.getByRole("link")).toHaveCount(5);

    for (const button of [examTrigger, localeTrigger]) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }

    await examTrigger.click();
    const examMenu = page.locator("#exam-menu");
    await expect(examMenu).toBeVisible();
    const menuBox = (await examMenu.boundingBox())!;
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(375);

    await page.goto("/ja");
    const homeLocaleTrigger = header.getByRole("button", { name: `${ja.localeSwitcher.label}: ${LANGUAGES.ja.nativeName}`, exact: true });
    await expect(homeLocaleTrigger.locator('svg[data-flag="JP"]')).toBeVisible();
    await expect(homeLocaleTrigger.locator("svg").nth(1)).toBeVisible();
    await expect(page.locator("#exam-menu")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  for (const theme of ["zen", "pop", "arcade"] as const) {
    test(`exam and locale popovers render cleanly in ${theme} theme at 375px and 1280px`, async ({ page }) => {
      await page.addInitScript((selectedTheme) => {
        localStorage.setItem("gokaku:theme:v1", selectedTheme);
      }, theme);

      for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
        await page.setViewportSize(viewport);
        await page.goto("/zh/jlpt/n2");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

        const header = page.locator("header").first();
        await header.getByRole("button", { name: zh.play.exams.jlpt, exact: true }).click();
        const examMenu = page.locator("#exam-menu");
        await expect(examMenu).toBeVisible();
        const examBox = (await examMenu.boundingBox())!;
        expect(examBox.x).toBeGreaterThanOrEqual(0);
        expect(examBox.x + examBox.width).toBeLessThanOrEqual(viewport.width);

        await header.getByRole("button", { name: `${zh.localeSwitcher.label}: ${LANGUAGES.zh.nativeName}`, exact: true }).click();
        await expect(examMenu).toBeHidden();
        const localeMenu = page.locator("#locale-menu");
        await expect(localeMenu).toBeVisible();
        const localeBox = (await localeMenu.boundingBox())!;
        expect(localeBox.x).toBeGreaterThanOrEqual(0);
        expect(localeBox.x + localeBox.width).toBeLessThanOrEqual(viewport.width);

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    });
  }
});
