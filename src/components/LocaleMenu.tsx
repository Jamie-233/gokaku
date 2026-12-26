"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import { languageChoiceCookie } from "@/i18n/visitorLanguage";

export function LocaleMenu() {
  const t = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <>
      <button
        type="button"
        popoverTarget="locale-menu"
        aria-label={`${t("label")}: ${LANGUAGES[current].nativeName}`}
        title={t("label")}
        className="pressable inline-flex min-h-11 min-w-11 shrink-0 [anchor-name:--locale-menu] items-center justify-center gap-1 rounded-xl px-2 text-sm font-semibold whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] max-[389px]:px-1.5 max-[389px]:text-[13px]"
      >
        {LANGUAGES[current].nativeName}
        <ChevronDown className="size-4 text-[var(--text-muted)]" aria-hidden />
      </button>
      <div
        id="locale-menu"
        popover="auto"
        className="card fixed inset-auto m-0 top-16 right-[max(1rem,calc((100vw-64rem)/2+1rem))] min-w-44 p-1.5 supports-[anchor-name:--a]:[position-anchor:--locale-menu] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:right-[anchor(right)]"
      >
        <ul className="flex flex-col gap-0.5">
          {routing.locales.map((locale) => (
            <li key={locale}>
              <Link
                href={pathname}
                locale={locale}
                prefetch={false}
                lang={locale}
                onClick={() => {
                  document.cookie = languageChoiceCookie(locale);
                }}
                aria-current={locale === current ? "true" : undefined}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] aria-[current]:bg-[var(--surface-subtle)] aria-[current]:text-brand-500"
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
