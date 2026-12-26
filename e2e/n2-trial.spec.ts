import { expect, test } from "@playwright/test";
import studyZh from "../messages/studyLoop/zh.json" with { type: "json" };
import studyVi from "../messages/studyLoop/vi.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };

test.use({ viewport: { width: 375, height: 812 } });

const cases = [
  { locale: "zh", source: "x", content: "zh_study_order", study: studyZh, loginTitle: zh.account.loginTitle },
  { locale: "vi", source: "reddit", content: "vi_review_notes", study: studyVi, loginTitle: vi.account.loginTitle },
];
const campaign = "n2_trial_01";

for (const { locale, source, content, study, loginTitle } of cases) {
  test(`${locale} mobile N2 trial reaches the report and keeps the login destination and saved report`, async ({ page, context }) => {
    test.setTimeout(60_000);
    const now = Date.now();
    const path = `/${locale}/jlpt/n2/diagnostic`;
    const params = new URLSearchParams({ utm_source: source, utm_medium: "social", utm_campaign: campaign, utm_content: content });
    const finishRequests: unknown[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/diagnostic/finish") finishRequests.push(request.postDataJSON());
    });

    await page.clock.setFixedTime(now);
    await page.goto(`${path}?${params}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const firstTouch = (await context.cookies()).find(({ name }) => name === "gk_ft");
    expect(firstTouch?.httpOnly).toBe(true);
    expect(JSON.parse(decodeURIComponent(firstTouch?.value ?? "null"))).toMatchObject({ source, content, campaign, landing: path });

    await page.getByRole("button", { name: study.diagPretestExp.retake }).click();
    await page.getByRole("button", { name: study.diagN2StartCta }).click();
    await expect(page.getByText(/^1\s*\/\s*\d+$/)).toBeVisible();
    const firstChoice = page.getByRole("button", { name: /^1\s/ });
    const next = page.getByRole("button", { name: study.diagNextCta });
    const finish = page.getByRole("button", { name: study.diagFinishCta });
    await firstChoice.click();
    await expect(next.or(finish)).toBeVisible();
    expect(finishRequests).toEqual([]);

    for (let question = 1; question < 30 && await next.isVisible(); question += 1) {
      await next.click();
      await firstChoice.click();
      await expect(next.or(finish)).toBeVisible();
    }

    const finishResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/diagnostic/finish");
    await finish.click();
    expect((await finishResponse).status()).toBe(204);
    expect(finishRequests).toEqual([{ locale, campaign }]);
    const report = page.getByText(study.diagReportEyebrow.replace("{level}", "N2"));
    await expect(report).toBeVisible();
    await expect(page.getByText(study.diagSampleDisclaimer)).toBeVisible();

    const destination = `/${locale}/jlpt/mistakes`;
    await page.getByRole("link", { name: study.diagSignInCta }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(loginTitle);
    expect(new URL(page.url()).searchParams.get("next")).toBe(destination);
    await page.goto(`/api/auth/callback?next=${encodeURIComponent(destination)}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(loginTitle);
    expect(new URL(page.url()).searchParams.get("login")).toBe("failed");
    expect(new URL(page.url()).searchParams.get("next")).toBe(destination);

    for (const day of [1, 7]) {
      await page.clock.setFixedTime(now + day * 86400000);
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: study.diagViewLast }).click();
      await expect(report).toBeVisible();
    }
    expect(finishRequests).toEqual([{ locale, campaign }]);
  });
}
