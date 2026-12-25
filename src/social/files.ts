import type { Level } from "../domain/jlpt.ts";

export const SLIDES = ["cover", "question", "answer", "tip"] as const;

export type Slide = (typeof SLIDES)[number];

export type CardLanguage = "zh" | "en" | "ja";

export type ImageSetSpec = { language: CardLanguage; slides: readonly Slide[]; showsDomain: boolean };

export const IMAGE_SETS = {
  xiaohongshu: { language: "zh", slides: SLIDES, showsDomain: false },
  instagram: { language: "en", slides: SLIDES, showsDomain: true },
  "x-ja": { language: "ja", slides: ["question", "answer"], showsDomain: true },
} as const satisfies Record<string, ImageSetSpec>;

export type ImageSet = keyof typeof IMAGE_SETS;

export const IMAGE_SET_NAMES = Object.keys(IMAGE_SETS) as ImageSet[];

export function slidePath(level: Level, set: ImageSet, slide: Slide): string {
  return `${level}/${set}/${SLIDES.indexOf(slide) + 1}-${slide}.png`;
}

export function videoPath(questionId: string): string {
  return `listening/${questionId}.mp4`;
}

export const CAPTIONS_FILE = "captions.md";

export const AUDIO_SECONDS_CACHE_FILE = "audio-seconds.json";

export const BRAND_MARK_FILE = "src/app/icon.svg";

export function munchVideoPath(editionId: string, questionId: string): string {
  return `munch/${editionId}-${questionId}.mp4`;
}

export function munchVideoKey(date: string, editionId: string, questionId: string): string {
  return `social/${date}/${munchVideoPath(editionId, questionId)}`;
}

export const MUNCH_MANIFEST_FILE = "munch/manifest.json";
