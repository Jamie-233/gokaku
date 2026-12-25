import type { Locale } from "next-intl";
import { absoluteUrl } from "./site";

export function breadcrumbList(locale: Locale, trail: readonly { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: absoluteUrl(locale, path),
    })),
  };
}
