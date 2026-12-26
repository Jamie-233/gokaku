"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import { languageChoiceCookie } from "@/i18n/visitorLanguage";
import { LocaleFlag } from "./LocaleFlag";
import { moveMenuFocus, useNavPopover } from "./useNavPopover";

export function LocaleMenu() {
  const t = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();
  const { popoverRef, open, close, onTriggerKeyDown } = useNavPopover(pathname);
  const triggerLabel = `${t("label")}: ${LANGUAGES[current].nativeName}`;

  return (
    <>
      <button
        type="button"
        popoverTarget="locale-menu"
        aria-controls="locale-menu"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={triggerLabel}
        title={triggerLabel}
        onKeyDown={onTriggerKeyDown}
        className="pressable inline-flex min-h-11 min-w-11 shrink-0 [anchor-name:--locale-menu] items-center justify-center gap-1 rounded-xl px-2 text-sm font-semibold whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] max-[389px]:px-1.5"
      >
        <LocaleFlag flag={LANGUAGES[current].flag} />
        <ChevronDown
          className={`block! size-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      <div
        ref={popoverRef}
        id="locale-menu"
        popover="auto"
        onKeyDown={moveMenuFocus}
        className="card fixed inset-auto z-50 m-0 top-16 right-[max(0.75rem,calc((100vw-64rem)/2+1rem))] min-w-48 max-w-[calc(100vw-1.5rem)] p-1.5 supports-[anchor-name:--a]:[position-anchor:--locale-menu] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:right-[anchor(right)]"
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
                  close();
                }}
                aria-current={locale === current ? "true" : undefined}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] aria-[current]:bg-[var(--surface-subtle)] aria-[current]:text-brand-500"
              >
                <span className="flex items-center gap-2.5">
                  <LocaleFlag flag={LANGUAGES[locale].flag} />
                  {LANGUAGES[locale].nativeName}
                </span>
                {locale === current && <Check className="size-4 shrink-0" aria-hidden />}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
