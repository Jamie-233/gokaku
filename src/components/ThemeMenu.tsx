"use client";

import { Check, Palette } from "lucide-react";
import { useTranslations } from "next-intl";
import { THEMES, THEME_SWATCHES, type ThemeId } from "@/theme/themes";
import { useTheme } from "@/theme/useTheme";

export function ThemeMenu({ labelled = false }: { labelled?: boolean }) {
  const t = useTranslations("themeSwitcher");
  const [current, setTheme] = useTheme();

  const select = (theme: ThemeId) => {
    setTheme(theme);
    const popover = document.getElementById("theme-menu") as (HTMLElement & { hidePopover?: () => void }) | null;
    popover?.hidePopover?.();
  };

  return (
    <>
      <button
        type="button"
        popoverTarget="theme-menu"
        aria-label={t("label")}
        title={t("label")}
        className={`[anchor-name:--theme-menu] cursor-pointer hover:text-[var(--text-primary)] ${
          labelled
            ? "inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline"
            : "pressable grid size-9 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        }`}
      >
        <Palette className={labelled ? "size-4" : "size-[19px]"} aria-hidden />
        {labelled && t("label")}
      </button>
      <div
        id="theme-menu"
        popover="auto"
        className={`card fixed inset-auto m-0 ${labelled ? "bottom-24" : "top-16"} right-[max(1rem,calc((100vw-64rem)/2+3.75rem))] min-w-56 p-2 supports-[anchor-name:--a]:bottom-auto supports-[anchor-name:--a]:[position-anchor:--theme-menu] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:right-[anchor(right)] [position-try-fallbacks:flip-block]`}
      >
        <p className="px-2.5 pt-1 pb-2 text-xs font-bold text-[var(--text-muted)]">{t("label")}</p>
        <ul className="flex flex-col gap-1">
          {THEMES.map((theme) => {
            const swatch = THEME_SWATCHES[theme];
            const active = theme === current;
            return (
              <li key={theme}>
                <button
                  type="button"
                  onClick={() => select(theme)}
                  aria-current={active ? "true" : undefined}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors hover:bg-[var(--surface-subtle)] aria-[current]:bg-[var(--surface-subtle)]"
                >
                  <span
                    className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border-2"
                    style={{ backgroundColor: swatch.bg, borderColor: swatch.border }}
                    aria-hidden
                  >
                    <span className="size-3.5 rounded-full" style={{ backgroundColor: swatch.accent }} />
                    <span
                      className="absolute inset-x-0 bottom-0 h-2"
                      style={{ backgroundColor: swatch.card }}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[var(--text-primary)]">{t(`${theme}.name`)}</span>
                    <span className="block text-xs text-[var(--text-muted)]">{t(`${theme}.desc`)}</span>
                  </span>
                  {active && <Check className="size-4 shrink-0 text-brand-500" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
