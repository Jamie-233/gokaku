import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { LANGUAGES } from "@/i18n/languages";
import { examFromPathname } from "@/practice/examContext";
import { shareImage } from "./shareImages";
import { SITE_NAME, absoluteUrl, languageAlternates } from "./site";

type PageSeo = {
  locale: Locale;
  path: string;
  title: string;
  description: string;
};

export function pageMetadata({
  locale,
  path,
  title,
  description,
}: PageSeo): Metadata {
  const url = absoluteUrl(locale, path);
  const images = [shareImage(locale, examFromPathname(path))];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url,
      title,
      description,
      locale: LANGUAGES[locale].openGraphLocale,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const PRIVATE_PAGE: Metadata = {
  robots: { index: false, follow: false },
};
