import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readWorkingSnapshot } from "./snapshotFs.ts";
import { validateContent } from "./validate.ts";
import {
  LOCAL_IMAGE_HEIGHT,
  LOCAL_IMAGE_IDS,
  LOCAL_IMAGE_WIDTH,
  isLocalImageId,
  localImagePublicPath,
  localImageSrc,
  preAnswerImage,
} from "./localImages.ts";

const repoRoot = path.join(import.meta.dirname, "../..");

function jpegSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

describe("bundled question pictures", () => {
  it("registers exactly the six free TOEIC Part 1 questions", () => {
    expect(LOCAL_IMAGE_IDS).toEqual([
      "TOEIC-LIS-0085",
      "TOEIC-LIS-0086",
      "TOEIC-LIS-0087",
      "TOEIC-LIS-0088",
      "TOEIC-LIS-0089",
      "TOEIC-LIS-0090",
    ]);
  });

  it.each(LOCAL_IMAGE_IDS)("ships %s as a small JPEG under public/", (imageId) => {
    const bytes = readFileSync(path.join(repoRoot, "public", localImagePublicPath(imageId)));
    expect(jpegSize(bytes)).toEqual({ width: LOCAL_IMAGE_WIDTH, height: LOCAL_IMAGE_HEIGHT });
    expect(bytes.length).toBeLessThan(250_000);
    expect(bytes.toString("latin1")).not.toMatch(/Photograph Scene|TOEIC-LIS/);
  });

  it("serves pictures only for registered ids, named by question id alone", () => {
    expect(localImageSrc("TOEIC-LIS-0085")).toBe("/images/toeic/TOEIC-LIS-0085.jpg");
    expect(localImageSrc("TOEIC-LIS-0001")).toBeNull();
    expect(localImageSrc("../TOEIC-LIS-0085")).toBeNull();
    expect(localImageSrc(null)).toBeNull();
    expect(isLocalImageId("N5-LIS-0001")).toBe(false);
  });

  it("withholds the written scene, and the spoken statements only when the audio carries them", () => {
    expect(preAnswerImage({ questionType: "toeic_photographs", audioId: "TOEIC-LIS-G049", imageId: "TOEIC-LIS-0085" })).toEqual({
      imageId: "TOEIC-LIS-0085",
      withholdScene: true,
      withholdChoices: true,
    });
    expect(preAnswerImage({ questionType: "toeic_photographs", audioId: null, imageId: "TOEIC-LIS-0085" })).toEqual({
      imageId: "TOEIC-LIS-0085",
      withholdScene: true,
      withholdChoices: false,
    });
    expect(preAnswerImage({ questionType: "toeic_photographs", audioId: "TOEIC-LIS-G049", imageId: null })).toEqual({
      imageId: null,
      withholdScene: false,
      withholdChoices: false,
    });
    expect(preAnswerImage({ questionType: "information_retrieval", audioId: null, imageId: "N3-REA-G001" })).toEqual({
      imageId: null,
      withholdScene: false,
      withholdChoices: false,
    });
  });
});

describe("Part 1 picture rows in content and samples", () => {
  it.each(["content", "samples/content"])("keeps the pictures on the question rows in %s", async (dir) => {
    const root = dir === "content" ? repoRoot : path.join(repoRoot, "samples");
    const { content, errors } = validateContent(await readWorkingSnapshot(root), null, null);
    expect(errors).toEqual([]);
    const withImage = [...content.questions, ...content.passages].filter((record) => record.imageId !== null);
    expect(withImage.map((record) => [record.id, record.imageId])).toEqual(LOCAL_IMAGE_IDS.map((id) => [id, id]));
  });
});
