import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };

const LOCALES = [
  { locale: "en", messages: en },
  { locale: "ja", messages: ja },
  { locale: "zh", messages: zh },
  { locale: "vi", messages: vi },
] as const;

test("dedicated login route renders cleanly across all four locales on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  for (const { locale, messages } of LOCALES) {
    await page.goto(`/${locale}/login`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.account.loginTitle);
    await expect(page.getByPlaceholder(messages.account.emailPlaceholder)).toBeVisible();
    await expect(page.getByRole("button", { name: messages.account.sendCode })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }

  expect(errors).toEqual([]);
});

test("signed-out account page shows only a centered login card across locales and viewports", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const viewports = [
    { width: 375, height: 812, mobile: true },
    { width: 1280, height: 800, mobile: false },
  ] as const;

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const { locale, messages } of LOCALES) {
      await page.goto(`/${locale}/account`);
      const body = page.locator("main > :not(footer)");
      const card = body.locator("section");
      await expect(card).toHaveCount(1);
      await expect(body.getByRole("heading", { level: 1 })).toHaveText(messages.account.loginTitle);
      await expect(body.getByPlaceholder(messages.account.emailPlaceholder)).toBeVisible();
      await expect(body.getByRole("button", { name: messages.account.sendCode })).toBeVisible();
      await expect(body.locator("svg").first()).toBeVisible();
      await expect(body).not.toContainText(messages.account.loginBody);
      await expect(body).not.toContainText(messages.account.examsTitle);
      await expect(body).not.toContainText(messages.account.settings);
      await expect(body).not.toContainText(messages.account.theme);
      await expect(body).not.toContainText(messages.account.furigana);
      await expect(body.getByRole("switch")).toHaveCount(0);

      const metrics = await page.evaluate((isMobile) => {
        const header = document.querySelector("header")?.getBoundingClientRect();
        const cardRect = document.querySelector("main > :not(footer) section")?.getBoundingClientRect();
        const footerRect = document.querySelector("main > footer")?.getBoundingClientRect();
        const nav = document.querySelector("body > nav");
        const navRect = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect() : null;
        const usableTop = header ? header.bottom : 0;
        const usableBottom = isMobile && navRect ? navRect.top : window.innerHeight;
        const cardCenterX = cardRect ? cardRect.left + cardRect.width / 2 : -1;
        const cardCenterY = cardRect ? cardRect.top + cardRect.height / 2 : -1;
        const usableCenterY = usableTop + (usableBottom - usableTop) / 2;
        return {
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          dx: Math.abs(cardCenterX - window.innerWidth / 2),
          dy: Math.abs(cardCenterY - usableCenterY),
          cardTop: cardRect?.top ?? -1,
          cardBottom: cardRect?.bottom ?? -1,
          usableTop,
          usableBottom,
          footerBelowCard: Boolean(cardRect && footerRect && footerRect.top >= cardRect.bottom),
        };
      }, viewport.mobile);

      expect(metrics.overflowX).toBe(false);
      expect(metrics.dx).toBeLessThanOrEqual(2);
      expect(metrics.dy).toBeLessThanOrEqual(4);
      expect(metrics.cardTop).toBeGreaterThanOrEqual(metrics.usableTop);
      expect(metrics.cardBottom).toBeLessThanOrEqual(metrics.usableBottom);
      expect(metrics.footerBelowCard).toBe(true);
    }
  }

  expect(errors).toEqual([]);
});

test("signed-out account page keeps footer theme switcher working across all themes and scrolls on short screens", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/en/account");
  const footer = page.locator("main > footer");
  const themeTrigger = footer.getByRole("button", { name: en.themeSwitcher.label });

  for (const theme of ["arcade", "pop", "zen"] as const) {
    await themeTrigger.scrollIntoViewIfNeeded();
    await themeTrigger.click();
    await page.locator("#theme-menu").getByRole("button", { name: new RegExp(en.themeSwitcher[theme].name) }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }

  await page.setViewportSize({ width: 375, height: 480 });
  await page.goto("/ja/account");
  const shortMetrics = await page.evaluate(() => {
    const wrapper = document.querySelector("main > :not(footer)");
    const card = wrapper?.querySelector("section");
    return {
      wrapperPosition: wrapper ? getComputedStyle(wrapper).position : "",
      cardPosition: card ? getComputedStyle(card).position : "",
      canScroll: document.documentElement.scrollHeight > window.innerHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(shortMetrics.wrapperPosition).not.toBe("fixed");
  expect(shortMetrics.cardPosition).not.toBe("fixed");
  expect(shortMetrics.canScroll).toBe(true);
  expect(shortMetrics.overflowX).toBe(false);

  const sendButton = page.locator("main > :not(footer)").getByRole("button", { name: ja.account.sendCode });
  await sendButton.scrollIntoViewIfNeeded();
  await expect(sendButton).toBeVisible();
  await page.locator("main > footer").scrollIntoViewIfNeeded();
  await expect(page.locator("main > footer")).toBeVisible();

  expect(errors).toEqual([]);
});

test("unauthenticated visitors cannot access admin console or admin subpages", async ({ request }) => {
  for (const adminPath of ["/admin", "/admin/import", "/admin/study"]) {
    const response = await request.get(adminPath, { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308, 401, 403, 404]).toContain(response.status());
  }
});
