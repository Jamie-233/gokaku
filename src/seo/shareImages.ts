import type { StaticImageData } from "next/image";
import type { Locale } from "next-intl";
import homeEn from "@/assets/share/home-en.jpg";
import homeJa from "@/assets/share/home-ja.jpg";
import homeVi from "@/assets/share/home-vi.jpg";
import homeZh from "@/assets/share/home-zh.jpg";
import jlptEn from "@/assets/share/jlpt-en.jpg";
import jlptJa from "@/assets/share/jlpt-ja.jpg";
import jlptVi from "@/assets/share/jlpt-vi.jpg";
import jlptZh from "@/assets/share/jlpt-zh.jpg";
import toeicEn from "@/assets/share/toeic-en.jpg";
import toeicJa from "@/assets/share/toeic-ja.jpg";
import toeicVi from "@/assets/share/toeic-vi.jpg";
import toeicZh from "@/assets/share/toeic-zh.jpg";
import type { ExamId } from "@/domain/exams";
import { DEFAULT_LANGUAGE, type LanguageCode } from "@/i18n/languages";
import { SITE_NAME } from "./site";

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export type ShareImage = {
  url: string;
  width: number;
  height: number;
  alt: string;
};

type StaticAsset = StaticImageData | string;

const HOME_CARDS: Record<LanguageCode, StaticImageData> = {
  en: homeEn,
  ja: homeJa,
  zh: homeZh,
  vi: homeVi,
};

const EXAM_CARDS: Partial<Record<ExamId, Partial<Record<LanguageCode, StaticImageData>>>> = {
  jlpt: {
    en: jlptEn,
    ja: jlptJa,
    zh: jlptZh,
    vi: jlptVi,
  },
  toeic: {
    en: toeicEn,
    ja: toeicJa,
    zh: toeicZh,
    vi: toeicVi,
  },
};

function toShareImage(asset: StaticAsset): ShareImage {
  if (typeof asset === "string") {
    return { url: asset, width: SHARE_IMAGE_SIZE.width, height: SHARE_IMAGE_SIZE.height, alt: SITE_NAME };
  }
  return { url: asset.src, width: asset.width, height: asset.height, alt: SITE_NAME };
}

export function shareImage(locale: Locale, exam: ExamId | null): ShareImage {
  const examCard = exam ? EXAM_CARDS[exam]?.[locale] : undefined;
  const fallback = HOME_CARDS[locale] ?? HOME_CARDS[DEFAULT_LANGUAGE];
  return toShareImage(examCard ?? fallback);
}
