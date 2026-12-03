"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LocaleSwitcher() {
  const t = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <ul aria-label={t("label")} className="ms-auto flex gap-1 text-sm">
      {routing.locales.map((locale) => (
        <li key={locale}>
          <Link
            href={pathname}
            locale={locale}
            lang={locale}
            aria-current={locale === current ? "true" : undefined}
            className="inline-flex min-h-11 items-center rounded px-2 aria-[current]:font-bold aria-[current]:underline"
          >
            {t(locale)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
