import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { LANGUAGE_CODES } from "@/i18n/languages";
import { SHARE_IMAGE_SIZE, shareImage } from "./shareImages";
import { SITE_NAME } from "./site";

const SHARE_DIR = join(process.cwd(), "src", "assets", "share");
const MAX_CARD_BYTES = 160_000;

function jpegSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) break;
    const length = buffer.readUInt16BE(offset);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
  return null;
}

describe("shareImage", () => {
  const liveExams = EXAM_IDS.filter((id) => EXAMS[id].status === "live");
  const upcomingExams = EXAM_IDS.filter((id) => EXAMS[id].status !== "live");

  it("has a valid home card for every registered language", () => {
    for (const locale of LANGUAGE_CODES) {
      const file = `home-${locale}.jpg`;
      const filePath = join(SHARE_DIR, file);
      expect(existsSync(filePath), `Missing home share card "${file}" for language "${locale}". Run pnpm share:cards.`).toBe(true);
      const image = shareImage(locale, null);
      expect(image.url, `Home share card for language "${locale}" must point to ${file} in src/seo/shareImages.ts.`).toContain(file);
      expect(image.width).toBe(SHARE_IMAGE_SIZE.width);
      expect(image.height).toBe(SHARE_IMAGE_SIZE.height);
      expect(image.alt).toBe(SITE_NAME);
      const bytes = statSync(filePath).size;
      expect(bytes, `Share card "${file}" is ${bytes} bytes, over ${MAX_CARD_BYTES} bytes.`).toBeLessThanOrEqual(MAX_CARD_BYTES);
      expect(jpegSize(readFileSync(filePath)), `Share card "${file}" must be ${SHARE_IMAGE_SIZE.width}x${SHARE_IMAGE_SIZE.height}.`).toEqual(
        SHARE_IMAGE_SIZE,
      );
    }
  });

  it("has a dedicated card for every open exam in every registered language", () => {
    for (const exam of liveExams) {
      for (const locale of LANGUAGE_CODES) {
        const file = `${exam}-${locale}.jpg`;
        const filePath = join(SHARE_DIR, file);
        expect(
          existsSync(filePath),
          `Missing share card "${file}" for live exam "${exam}" in language "${locale}". Run pnpm share:cards.`,
        ).toBe(true);
        const home = shareImage(locale, null);
        const card = shareImage(locale, exam);
        expect(
          card.url,
          `Missing share card entry for live exam "${exam}" in language "${locale}" in src/seo/shareImages.ts (fell back to home).`,
        ).not.toBe(home.url);
        expect(
          card.url,
          `Share card for live exam "${exam}" in language "${locale}" must point to ${file} in src/seo/shareImages.ts.`,
        ).toContain(file);
        expect(card.width).toBe(SHARE_IMAGE_SIZE.width);
        expect(card.height).toBe(SHARE_IMAGE_SIZE.height);
        expect(card.alt).toBe(SITE_NAME);
        const bytes = statSync(filePath).size;
        expect(bytes, `Share card "${file}" is ${bytes} bytes, over ${MAX_CARD_BYTES} bytes.`).toBeLessThanOrEqual(MAX_CARD_BYTES);
        expect(jpegSize(readFileSync(filePath)), `Share card "${file}" must be ${SHARE_IMAGE_SIZE.width}x${SHARE_IMAGE_SIZE.height}.`).toEqual(
          SHARE_IMAGE_SIZE,
        );
      }
    }
  });

  it("falls back to the language home card for exams without a dedicated card", () => {
    for (const exam of upcomingExams) {
      for (const locale of LANGUAGE_CODES) {
        expect(shareImage(locale, exam)).toEqual(shareImage(locale, null));
      }
    }
  });
});
