import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };

const SCENE_SNIPPETS = [
  "Photograph Scene:",
  "rolled-out floor plan",
  "yellow safety line",
  "forklift is parked unoccupied",
  "trays of croissants",
  "blue cushioned chairs",
  "trimming a row of low hedges",
];

const SPOKEN_SNIPPETS = [
  "She is looking over a blueprint on a table.",
  "Commuters are waiting behind a marked line on the platform.",
  "Cartons are stacked along rows of warehouse shelves.",
  "An employee is arranging baked goods inside a display case.",
  "Rows of seats are arranged facing a lit stage.",
  "Someone is tending shrubs near a paved path.",
];

const FIRST_QUESTION_SPOKEN_CHOICES = [
  "She is typing on a laptop computer.",
  SPOKEN_SNIPPETS[0],
  "She is hanging framed drawings on a wall.",
  "She is rolling up papers to pack into a box.",
];

test("TOEIC Part 1 practice protects pre-answer privacy, retries failures, deduplicates queries, clears text on switch, and restores blind local review", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const html = await (await request.get("/en/toeic/practice/part-1")).text();
  for (const snippet of [...SCENE_SNIPPETS, ...SPOKEN_SNIPPETS]) {
    expect(html).not.toContain(snippet);
  }

  await page.goto("/en/toeic/practice/part-1");
  const img = page.locator("figure img").first();
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("alt", en.practice.scene.alt);
  await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);

  const toggle = page.getByRole("button", { name: en.practice.scene.show });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const panelId = await toggle.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();
  await expect(page.locator(`#${panelId}`)).toBeHidden();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");
  await expect(page.getByText(en.practice.scene.loading)).toHaveCount(0);
  await expect(page.getByText(en.practice.blindHint)).toBeVisible();
  await expect(page.getByText("She is typing on a laptop computer.")).toHaveCount(0);

  let blockScene = true;
  let scenePostCount = 0;
  await page.route("**/toeic/practice/part-1", async (route) => {
    if (route.request().method() === "POST") {
      scenePostCount += 1;
      if (blockScene) {
        blockScene = false;
        await route.abort("failed");
        return;
      }
    }
    await route.continue();
  });

  await toggle.click();
  await expect(page.locator(`#${panelId}`).getByRole("alert")).toContainText(en.practice.scene.error);
  const retryButton = page.locator(`#${panelId}`).getByRole("button", { name: en.practice.scene.retry });
  await expect(retryButton).toBeVisible();

  await retryButton.click();
  await expect(page.locator(`#${panelId}`)).toContainText("rolled-out floor plan");
  await expect(img).toHaveAttribute("aria-describedby", panelId as string);
  expect(scenePostCount).toBe(2);
  const practiceSceneHtml = await page.locator("main").innerHTML();
  for (const spoken of FIRST_QUESTION_SPOKEN_CHOICES) {
    expect(practiceSceneHtml).not.toContain(spoken);
  }

  let blockSecondImage = true;
  await page.route("**/*TOEIC-LIS-0086*", async (route) => {
    if (blockSecondImage) {
      blockSecondImage = false;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: en.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText("2/6")).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");
  await expect(page.getByRole("button", { name: en.practice.scene.show })).toHaveAttribute("aria-expanded", "false");

  await expect(page.getByText(en.practice.scene.failed)).toBeVisible();
  await page.getByRole("button", { name: en.practice.scene.show }).click();
  await expect(page.getByText(/yellow safety line/)).toBeVisible();

  await page.getByRole("button", { name: en.practice.scene.retry }).click();
  const secondImg = page.locator("figure img").first();
  await expect(secondImg).toBeVisible();
  await expect.poll(() => secondImg.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await page.unroute("**/*TOEIC-LIS-0086*");

  await page.getByRole("button", { name: en.practice.prev }).click();
  await expect(page.getByText("1/6")).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("yellow safety line");
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");

  const postsBeforeCachedOpen = scenePostCount;
  await page.getByRole("button", { name: en.practice.scene.show }).click();
  await expect(page.getByText(/rolled-out floor plan/)).toBeVisible();
  expect(scenePostCount).toBe(postsBeforeCachedOpen);
  await page.getByRole("button", { name: en.practice.scene.hide }).click();
  await page.unroute("**/toeic/practice/part-1");

  await page.getByRole("button", { name: "Answer A" }).click();
  await expect(page.getByRole("button", { name: "Answer B" })).toContainText("She is looking over a blueprint on a table.");
  await expect(page.getByText(en.practice.transcript)).toBeVisible();

  const postAnswerToggle = page.getByRole("button", { name: en.practice.scene.show });
  await postAnswerToggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("1/6")).toBeVisible();
  await expect(page.getByText(/rolled-out floor plan/)).toBeVisible();

  await page.evaluate(() => {
    const raw = window.localStorage.getItem("gokaku:records:v1:guest:progress:v1");
    if (!raw) return;
    const parsed = JSON.parse(raw) as { reviews?: Record<string, { dueAt: number }> };
    if (parsed.reviews?.["TOEIC-LIS-0085"]) {
      parsed.reviews["TOEIC-LIS-0085"].dueAt = Date.now() - 120_000;
      window.localStorage.setItem("gokaku:records:v1:guest:progress:v1", JSON.stringify(parsed));
    }
  });

  await page.goto("/en/toeic/mistakes");
  await expect(page.getByText("Look at the photograph scene and select the statement that best describes it.")).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");

  let reviewPosts = 0;
  await page.route("**/toeic/mistakes/review**", async (route) => {
    if (route.request().method() === "POST") reviewPosts += 1;
    await route.continue();
  });

  await page.goto("/en/toeic/mistakes/review");
  await expect(page.locator("figure img").first()).toBeVisible();
  const reviewToggle = page.getByRole("button", { name: en.practice.scene.show });
  await expect(reviewToggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText(en.practice.blindHint)).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");
  expect(await page.locator("main").innerHTML()).not.toContain("She is looking over a blueprint on a table.");

  await reviewToggle.click();
  await expect(page.getByText(/rolled-out floor plan/)).toBeVisible();
  expect(reviewPosts).toBe(0);
  const reviewSceneHtml = await page.locator("main").innerHTML();
  for (const spoken of FIRST_QUESTION_SPOKEN_CHOICES) {
    expect(reviewSceneHtml).not.toContain(spoken);
  }

  await page.getByRole("button", { name: "Answer A" }).click();
  await expect(page.getByRole("button", { name: "Answer B" })).toContainText("She is looking over a blueprint on a table.");
  await expect(page.getByText(en.practice.transcript)).toBeVisible();

  const savedAfterReanswer = await page.evaluate(() => {
    const raw = window.localStorage.getItem("gokaku:records:v1:guest:progress:v1");
    return raw ? JSON.parse(raw) : null;
  });
  expect(savedAfterReanswer?.reviews?.["TOEIC-LIS-0085"]?.snapshot).toMatchObject({
    audioId: "TOEIC-LIS-G049",
    imageId: "TOEIC-LIS-0085",
    transcript: expect.stringContaining("blueprint"),
  });
  await page.unroute("**/toeic/mistakes/review**");

  await page.evaluate(() => {
    const legacy = {
      version: 1,
      reviews: {
        "TOEIC-LIS-0086": {
          questionId: "TOEIC-LIS-0086",
          level: "all",
          section: "LIS",
          questionType: "toeic_photographs",
          stage: 0,
          dueAt: Date.now() - 120_000,
          misses: 1,
          snapshot: {
            stem: "Look at the photograph scene and select the statement that best describes it.",
            choices: [
              "Commuters are waiting behind a marked line on the platform.",
              "Passengers are sitting crowded together on a metal bench.",
              "A technician is repainting the yellow safety line.",
              "Everyone on the platform is opening an umbrella indoors.",
            ],
            answer: 1,
            explanation: "Commuters are standing behind the yellow safety line.",
            explanationLanguage: "en",
            passage: "Photograph Scene: At a commuter train platform, passengers stand behind a yellow safety line.",
          },
        },
      },
      days: {},
      xp: 0,
      goal: null,
      solved: {},
      stamps: {},
      plan: null,
      planDirty: false,
    };
    window.localStorage.setItem("gokaku:records:v1:guest:progress:v1", JSON.stringify(legacy));
  });

  await page.goto("/en/toeic/mistakes/review");
  await expect(page.getByText("Commuters are waiting behind a marked line on the platform.")).toBeVisible();
  await expect(page.getByText(en.practice.blindHint)).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("TOEIC mock exam hides Part 1 text before submit, resets on switch, and shows picture with review after submit", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const html = await (await request.get("/en/toeic/mock/toeic-01")).text();
  for (const snippet of [...SCENE_SNIPPETS, ...SPOKEN_SNIPPETS]) {
    expect(html).not.toContain(snippet);
  }

  await page.goto("/en/toeic/mock/toeic-01");
  await expect(page.getByText(en.mock.toeic.chooseBody)).toBeVisible();
  await page.getByRole("button", { name: en.mock.modes.study.start }).click();

  await expect(page.getByText(/^Q1 \/ 200 · /)).toBeVisible();
  const img = page.locator("figure img").first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText(en.mock.blindHint)).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");

  await page.getByRole("button", { name: en.practice.scene.show }).click();
  await expect(page.getByText(/rolled-out floor plan/)).toBeVisible();
  const mockSceneHtml = await page.locator("main").innerHTML();
  for (const spoken of FIRST_QUESTION_SPOKEN_CHOICES) {
    expect(mockSceneHtml).not.toContain(spoken);
  }

  await page.getByRole("button", { name: "Answer B" }).click();
  await page.getByRole("button", { name: en.mock.next, exact: true }).click();
  await expect(page.getByText(/^Q2 \/ 200 · /)).toBeVisible();
  expect(await page.locator("main").innerHTML()).not.toContain("rolled-out floor plan");
  await expect(page.getByRole("button", { name: en.practice.scene.show })).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: en.mock.submit }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: en.mock.confirmYes }).click();

  await expect(page.getByText(en.mock.result.reviewTitle)).toBeVisible();
  const parts = page.getByRole("region", { name: en.mock.result.toeic.partsTitle });
  await expect(parts.getByRole("link")).toHaveCount(7);
  for (const [part, { name }] of Object.entries(en.toeic.parts)) {
    const practiceLink = parts.getByRole("link").filter({ hasText: name });
    await expect(practiceLink).toHaveAttribute("href", `/toeic/practice/part-${part}`);
  }
  await expect(page.getByRole("link", { name: en.practice.unlockCta })).toHaveCount(0);
  await expect(page.getByRole("link", { name: en.mock.examAccess.unlockCta })).toHaveCount(0);

  const firstReview = page.locator("main li", { hasText: "TOEIC-LIS-0085" }).first();
  await expect(firstReview.locator("figure img")).toBeVisible();
  await expect(firstReview).toContainText("She is looking over a blueprint on a table.");
  expect(await firstReview.innerHTML()).not.toContain("rolled-out floor plan");
  await firstReview.getByRole("button", { name: en.practice.scene.show }).click();
  await expect(firstReview).toContainText("rolled-out floor plan");

  expect(errors).toEqual([]);
});

test("TOEIC Part 1 fits 375px mobile viewport without overflow across zen, pop, and arcade themes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/en/toeic/practice/part-1");

  for (const theme of ["zen", "pop", "arcade"] as const) {
    await page.evaluate((selectedTheme) => {
      window.localStorage.setItem("gokaku:theme:v1", selectedTheme);
    }, theme);
    await page.reload();
    await expect(page.locator("figure img").first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByRole("button", { name: en.practice.scene.show }).click();
    await expect(page.getByText(/rolled-out floor plan/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
