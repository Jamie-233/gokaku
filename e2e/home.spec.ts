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
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.home.title.replace(/<\/?mark>/g, ""));
    const exams = page.getByRole("list", { name: messages.home.examsLabel }).getByRole("link");
    await expect(exams).toHaveCount(2);
    await expect(exams.filter({ hasText: messages.play.exams.jlpt })).toHaveAttribute("href", `${prefix}/jlpt`);
    await expect(exams.filter({ hasText: messages.play.exams.toeic })).toHaveAttribute("href", `${prefix}/toeic`);
  });
}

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
