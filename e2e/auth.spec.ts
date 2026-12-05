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

test("account page renders login card, theme switcher, and furigana toggle", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/en/account");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.account.loginTitle);

  const furiganaSwitch = page.getByRole("switch", { name: en.account.furigana });
  await expect(furiganaSwitch).toBeVisible();
  const initialChecked = await furiganaSwitch.isChecked();
  await furiganaSwitch.click();
  await expect(furiganaSwitch).toHaveAttribute("aria-checked", initialChecked ? "false" : "true").catch(async () => {
    expect(await furiganaSwitch.isChecked()).toBe(!initialChecked);
  });

  await page.getByRole("button", { name: new RegExp(en.themeSwitcher.arcade.name) }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "arcade");
  expect(errors).toEqual([]);
});

test("unauthenticated visitors cannot access admin console or admin subpages", async ({ request }) => {
  for (const adminPath of ["/admin", "/admin/import", "/admin/study"]) {
    const response = await request.get(adminPath, { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308, 401, 403, 404]).toContain(response.status());
  }
});
