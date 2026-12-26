import { createHash } from "node:crypto";
import messages from "../../messages/zh.json";

const FAMILY = "Chiron GoRound TC";
const WEIGHT = 800;
const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function textsOf(value: unknown): string {
  if (typeof value === "string") return value;
  return typeof value === "object" && value !== null ? Object.values(value).map(textsOf).join("") : "";
}

const { home, nav, play, sections, practice } = messages;

export const HEADING_TEXTS = [home, nav, play.exams, play.examScale, play.examRule, sections, practice.error];

export function headingCharacters(texts: readonly unknown[] = HEADING_TEXTS): string {
  return [...new Set(texts.map(textsOf).join("").match(/\p{Script=Han}/gu) ?? [])].sort().join("") + LATIN;
}

export function headingStylesheetUrl(characters: string): string {
  const query = new URLSearchParams({ family: `${FAMILY}:wght@${WEIGHT}`, text: characters });
  return `https://fonts.googleapis.com/css2?${query}`;
}

export function fontUrlOf(stylesheet: string): string | null {
  return /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('woff2'\)/.exec(stylesheet)?.[1] ?? null;
}

const version = createHash("sha256").update(headingCharacters()).digest("hex").slice(0, 10);

export const HEADING_ZH_URL = `/heading-zh.woff2?v=${version}`;

export const HEADING_ZH_FACE = `@font-face{font-family:"Gokaku Heading";font-weight:${WEIGHT};font-display:swap;src:url("${HEADING_ZH_URL}") format("woff2")}`;
