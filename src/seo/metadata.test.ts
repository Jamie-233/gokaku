import { describe, expect, it } from "vitest";
import { pageMetadata } from "./metadata";
import { shareImage } from "./shareImages";

function imagesOf(path: string) {
  const { openGraph, twitter } = pageMetadata({ locale: "zh", path, title: "title", description: "description" });
  return [openGraph?.images, twitter?.images];
}

describe("pageMetadata", () => {
  it.each(["/jlpt", "/jlpt/n2/grammar"])("shares the JLPT card on %s", (path) => {
    expect(imagesOf(path)).toEqual([[shareImage("zh", "jlpt")], [shareImage("zh", "jlpt")]]);
  });

  it("shares the TOEIC card on the TOEIC scoring guide", () => {
    expect(imagesOf("/toeic/scoring")).toEqual([[shareImage("zh", "toeic")], [shareImage("zh", "toeic")]]);
  });

  it.each(["/", "/pricing", "/eiken/scoring"])("shares the home card of the page language on %s", (path) => {
    expect(imagesOf(path)).toEqual([[shareImage("zh", null)], [shareImage("zh", null)]]);
  });
});
