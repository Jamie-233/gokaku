import type { Metadata } from "next";
import type { Locale } from "next-intl";
import share from "@/assets/brand/share.jpg";
import { LANGUAGES } from "@/i18n/languages";
import { SITE_NAME, absoluteUrl, languageAlternates } from "./site";

export const SHARE_IMAGE = { url: share.src, width: share.width, height: share.height, alt: SITE_NAME };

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
      images: [SHARE_IMAGE],
    },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}

export const PRIVATE_PAGE: Metadata = {
  robots: { index: false, follow: false },
};
