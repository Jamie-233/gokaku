"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";

export function LocaleMenu() {
  const t = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <>
      <button
        type="button"
        popoverTarget="locale-menu"
        aria-label={t("label")}
        title={t("label")}
        className="pressable grid size-10 [anchor-name:--locale-menu] place-items-center rounded-full text-ink-500 hover:bg-ink-100 dark:text-ink-400 dark:hover:bg-white/5"
      >
        <Languages className="size-[22px]" aria-hidden />
      </button>
      <div
        id="locale-menu"
        popover="auto"
        className="card fixed inset-auto m-0 top-16 right-[max(1rem,calc((100vw-64rem)/2+1rem))] min-w-44 p-1.5 supports-[anchor-name:--a]:[position-anchor:--locale-menu] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:right-[anchor(right)]"
      >
        <ul className="flex flex-col">
          {routing.locales.map((locale) => (
            <li key={locale}>
              <Link
                href={pathname}
                locale={locale}
                lang={locale}
                aria-current={locale === current ? "true" : undefined}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium hover:bg-ink-100 aria-[current]:text-brand-600 dark:hover:bg-white/5 dark:aria-[current]:text-brand-300"
              >
                {LANGUAGES[locale].nativeName}
                {locale === current && <Check className="size-4" aria-hidden />}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
