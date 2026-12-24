import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isAudioOnlyStem } from "./audioOnlyStem";
import { loadContent } from "./model";
import { readWorkingSnapshot } from "./snapshotFs";

const root = fileURLToPath(new URL("../..", import.meta.url));

describe("isAudioOnlyStem", () => {
  it("recognises the placeholders written for questions without printed text", () => {
    expect(isAudioOnlyStem("（なし。音声のみ）")).toBe(true);
    expect(isAudioOnlyStem("（なし）")).toBe(true);
    expect(isAudioOnlyStem("")).toBe(true);
    expect(isAudioOnlyStem("二人は何について話していますか。")).toBe(false);
    expect(isAudioOnlyStem("お金（なし）")).toBe(false);
  });

  it("covers every placeholder stem in the question bank and only listening questions", async () => {
    const { content } = loadContent(await readWorkingSnapshot(path.join(root)));
    const placeholders = content.questions.filter((question) => /^[（(]\s*(なし|音声)/.test(question.stem));
    expect(new Set(placeholders.map((question) => question.level))).toEqual(new Set(["n1", "n2", "n3", "n4", "n5"]));
    expect(placeholders.filter((question) => !isAudioOnlyStem(question.stem))).toEqual([]);
    expect(content.questions.filter((question) => isAudioOnlyStem(question.stem) && question.section !== "LIS")).toEqual([]);
  });
});
