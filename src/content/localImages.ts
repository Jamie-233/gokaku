import { hidesTextBeforeAnswer } from "./questionTypes.ts";

export const LOCAL_IMAGE_WIDTH = 1050;
export const LOCAL_IMAGE_HEIGHT = 700;

const LOCAL_IMAGE_QUESTIONS = [
  "TOEIC-LIS-0085",
  "TOEIC-LIS-0086",
  "TOEIC-LIS-0087",
  "TOEIC-LIS-0088",
  "TOEIC-LIS-0089",
  "TOEIC-LIS-0090",
] as const;

export const LOCAL_IMAGE_IDS: readonly string[] = LOCAL_IMAGE_QUESTIONS;

export function isLocalImageId(imageId: string | null | undefined): imageId is string {
  return typeof imageId === "string" && LOCAL_IMAGE_IDS.includes(imageId);
}

export function localImagePublicPath(imageId: string): string {
  return `images/toeic/${imageId}.jpg`;
}

export function localImageSrc(imageId: string | null | undefined): string | null {
  return isLocalImageId(imageId) ? `/${localImagePublicPath(imageId)}` : null;
}

export type PreAnswerImage = { imageId: string | null; withholdScene: boolean; withholdChoices: boolean };

export function preAnswerImage(question: { questionType?: string | null; audioId: string | null; imageId: string | null }): PreAnswerImage {
  if (!isLocalImageId(question.imageId)) return { imageId: null, withholdScene: false, withholdChoices: false };
  return { imageId: question.imageId, withholdScene: true, withholdChoices: hidesTextBeforeAnswer(question) };
}

export function withheldChoices(choices: readonly string[]): string[] {
  return choices.map(() => "");
}
