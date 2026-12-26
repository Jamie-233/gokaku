import { expect, test } from "@playwright/test";
import vi from "../messages/vi.json" with { type: "json" };

test("practice grades answers, celebrates, and sends misses to review", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await expect(page.getByRole("navigation", { name: vi.nav.main })).toHaveCount(0);

  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.getByRole("button", { name: vi.practice.next }).click();

  await page.getByRole("button", { name: "Đáp án 4" }).click();
  await expect(page.getByText(/Đáp án đúng là [1-3]\./)).toBeVisible();
  await page.keyboard.press("Enter");

  const counter = page.getByText(/^3\/\d+$/);
  await expect(counter).toBeVisible();
  const total = Number((await counter.innerText()).split("/")[1]);
  for (let index = 3; index <= total; index++) {
    await expect(page.getByText(`${index}/${total}`, { exact: true })).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("status")).toBeVisible();
    const label = index === total ? vi.practice.finish : vi.practice.next;
    await expect(page.getByRole("button", { name: label, exact: true }).and(page.locator(":focus"))).toBeVisible();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("button", { name: /Làm lại \d+ câu sai/ })).toBeVisible();

  await page.goto("/vi/mistakes");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.title })).toBeVisible();
  await expect(page.locator("main li").first()).toBeVisible();
});

test("a fresh mistake opens to its answer and explanation while review stays honest about timing", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: "Đáp án 1" }).click();
  await expect(page.getByText(/Đáp án đúng là [2-4]\./)).toBeVisible();

  await page.goto("/vi/jlpt/mistakes");
  const card = page.getByRole("button", { name: vi.mistakes.showAnswer }).first();
  await expect(card).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText(vi.mistakes.correctAnswer, { exact: true })).toHaveCount(0);
  await card.click();
  const panel = page.locator("main li").first();
  await expect(panel.getByText(vi.mistakes.correctAnswer, { exact: true })).toBeVisible();
  await expect(panel.getByText(vi.practice.yourAnswer, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto("/vi/jlpt/mistakes/review");
  await expect(page.getByRole("heading", { level: 1, name: vi.mistakes.notDueTitle })).toBeVisible();
  await expect(page.getByText(vi.mistakes.nothingDueTitle)).toHaveCount(0);
  await page.getByRole("link", { name: vi.mistakes.openList }).click();
  await expect(page).toHaveURL(/\/vi\/jlpt\/mistakes$/);
});

test("practice supports left/right navigation buttons, arrow keys, and Enter next", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  const prevBtn = page.getByRole("button", { name: vi.practice.prev });
  const nextBtn = page.getByRole("button", { name: vi.practice.nextQuestion, exact: true });

  await expect(prevBtn).toBeDisabled();
  await expect(nextBtn).toBeEnabled();

  await nextBtn.click();
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
  await expect(prevBtn).toBeEnabled();

  await prevBtn.click();
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();

  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
  await expect(page.getByText(vi.practice.correctTitle)).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^2\/\d+$/)).toBeVisible();
});

test("furigana toggle hides readings and remembers the choice", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/rea");
  const reading = page.locator("rt").first();
  await expect(reading).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: vi.practice.furiganaHide }).click();
  await expect(reading).toHaveCSS("opacity", "0");
  await page.reload();
  await expect(page.locator("rt").first()).toHaveCSS("opacity", "0");
});

test("listening practice renders audio player when populated or empty state in sample fixtures", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/lis");
  const playButton = page.getByRole("button", { name: vi.audio.play });
  const emptyHeading = page.getByRole("heading", { level: 1, name: vi.practice.emptyTitle });
  await expect(playButton.or(emptyHeading)).toBeVisible();
});

test("toggling furigana in practice persists across practice pages", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: vi.practice.furiganaHide }).click();
  await expect(page.getByRole("button", { name: vi.practice.furiganaShow })).toBeVisible();
  await page.goto("/vi/jlpt/n5/practice/rea");
  await expect(page.locator("rt").first()).toHaveCSS("opacity", "0");
  await expect(page.getByRole("button", { name: vi.practice.furiganaShow })).toBeVisible();
});

test("ordinary practice restores only position and marks and protects progress when changing filters", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  const reading = page.getByRole("button", { name: vi.practice.types.kanji_reading, exact: true });
  const all = page.getByRole("button", { name: vi.practice.allTypes, exact: true });
  const total = await page.getByRole("progressbar").getAttribute("aria-valuemax");
  await reading.click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await page.getByRole("button", { name: vi.practice.flag, exact: true }).click();
  const choice = page.getByRole("button", { name: "Đáp án 2" });
  const choiceText = await choice.innerText();
  await choice.click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await reading.click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  await expect(reading).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: vi.practice.flagged, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await expect(choice).toBeEnabled();
  expect(await choice.innerText()).toBe(choiceText);
  page.once("dialog", (dialog) => dialog.dismiss());
  await all.click();
  await expect(reading).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(`1/${total}`, { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await reading.click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await expect(page.getByRole("button", { name: vi.practice.flagged, exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("practice serves questions and choices in the initial HTML", async ({ request }) => {
  const response = await request.get("/vi/jlpt/n5/practice/voc");
  expect(response.ok()).toBe(true);
  expect(await response.text()).toContain('aria-label="Đáp án 2"');
});

test("resuming on the last question does not silently end an incomplete round", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: vi.practice.types.kanji_reading, exact: true }).click();
  await page.getByRole("button", { name: vi.practice.nextQuestion, exact: true }).click();
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("1/2", { exact: true })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
});

test("a first-question position survives hydration, then expires with a changed set", async ({ page }) => {
  await page.goto("/vi/jlpt/n5/practice/voc");
  await page.getByRole("button", { name: "Đáp án 2" }).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  await page.reload();
  await expect(page.getByText(vi.practiceResume.restored)).toBeVisible();
  const key = "gokaku:practice-resume:v1:guest:jlpt:/jlpt/n5/practice/voc";
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.ids.pop();
    localStorage.setItem(key, JSON.stringify(saved));
  }, key);
  await page.reload();
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
  await expect(page.getByText(vi.practiceResume.restored)).toHaveCount(0);
});

function toneWav(seconds: number): Buffer {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds * 2);
  for (let index = 0; index < rate * seconds; index += 1) data.writeInt16LE(Math.round(Math.sin(index / 6) * 4000), index * 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test("a missed listening question plays its audio in guest review and stays usable when the audio is refused", async ({ page }) => {
  let refused = false;
  const requested: string[] = [];
  await page.route("**/api/audio/**", async (route) => {
    requested.push(new URL(route.request().url()).pathname);
    if (refused) await route.fulfill({ status: 403, json: { error: "forbidden" } });
    else await route.fulfill({ status: 200, contentType: "audio/wav", body: toneWav(3) });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.install();

  await page.goto("/vi/toeic/practice/part-3");
  await expect(page.locator("audio")).toHaveAttribute("src", /^\/api\/audio\//);
  const source = await page.locator("audio").getAttribute("src");
  await page.getByRole("button", { name: "Đáp án A", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(/Đáp án đúng là/);

  await page.clock.fastForward("05:00:00");
  requested.length = 0;
  await page.goto("/vi/toeic/mistakes/review");
  await expect(page.locator("audio")).toHaveAttribute("src", source as string);
  await expect.poll(() => requested[0]).toBe(source);
  await expect(page.getByText(vi.practice.transcript)).toHaveCount(0);
  await expect(page.getByText(vi.practice.audioNotice.failed)).toHaveCount(0);

  refused = true;
  await page.reload();
  await expect(page.getByText(vi.practice.audioNotice.failed)).toBeVisible();
  await expect(page.getByText(vi.practice.transcript)).toHaveCount(0);
  await page.getByRole("link", { name: vi.practice.audioNotice.skip }).click();
  await expect(page).toHaveURL(/\/vi\/toeic\/mistakes$/);
  await expect(page.locator("main > div li")).toHaveCount(1);
});

test("listening mistakes saved without an audio id can be skipped or answered in guest review", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/vi/jlpt/mistakes");
  await page.evaluate(() => {
    const review = (questionId: string, dueAt: number) => ({
      questionId,
      level: "n2",
      section: "LIS",
      questionType: "quick_response",
      stage: 0,
      dueAt,
      misses: 1,
      snapshot: { stem: "（なし。音声のみ）", choices: ["一", "二", "三"], answer: 2, explanation: "解説", passage: null },
    });
    const reviews = { "N2-LIS-0054": review("N2-LIS-0054", 1), "N2-LIS-0055": review("N2-LIS-0055", 2) };
    window.localStorage.setItem("gokaku:records:v1:guest:progress:v1", JSON.stringify({ version: 1, reviews, days: {}, xp: 0, goal: null, solved: {}, stamps: {}, plan: null }));
  });

  await page.goto("/vi/jlpt/mistakes/review");
  await expect(page.getByText(vi.practice.audioNotice.notSaved)).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(0);
  await expect(page.getByText("音声のみ")).toHaveCount(0);
  await page.getByRole("button", { name: vi.practice.audioNotice.skip }).click();
  await expect(page.getByText("2/2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Đáp án 1", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đáp án đúng là 2." })).toBeVisible();
  await page.getByRole("button", { name: vi.practice.finish, exact: true }).last().click();
  await expect(page.getByRole("button", { name: /Làm lại \d+ câu sai/ })).toBeVisible();

  const reviews = await page.evaluate(() => JSON.parse(window.localStorage.getItem("gokaku:records:v1:guest:progress:v1") ?? "{}").reviews);
  expect(reviews["N2-LIS-0054"]).toMatchObject({ dueAt: 1, misses: 1 });
  expect(reviews["N2-LIS-0055"]).toMatchObject({ choice: 1, misses: 2 });
});
