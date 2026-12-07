import type { Level } from "../domain/jlpt.ts";

export const SLIDES = ["cover", "question", "answer", "tip"] as const;

export type Slide = (typeof SLIDES)[number];

export const CAROUSEL_LANGUAGES = { xiaohongshu: "zh", instagram: "en" } as const;

export type CarouselPlatform = keyof typeof CAROUSEL_LANGUAGES;

export const CAROUSEL_PLATFORMS = Object.keys(CAROUSEL_LANGUAGES) as CarouselPlatform[];

export function slidePath(level: Level, platform: CarouselPlatform, slide: Slide): string {
  return `${level}/${platform}/${SLIDES.indexOf(slide) + 1}-${slide}.png`;
}

export function videoPath(questionId: string): string {
  return `listening/${questionId}.mp4`;
}

export const CAPTIONS_FILE = "captions.md";
