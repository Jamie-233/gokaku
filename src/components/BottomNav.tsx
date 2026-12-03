"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { NavLink } from "./NavLink";

const FOCUS_ROUTES = [/\/practice\//, /^\/mistakes\/review$/];

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  if (FOCUS_ROUTES.some((pattern) => pattern.test(pathname))) return null;
  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200/70 bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden dark:border-white/5 dark:bg-ink-950/85"
    >
      <div className="mx-auto flex max-w-md items-center justify-around px-2 py-1.5">
        <NavLink href="/" label={t("home")} icon="home" variant="bottom" />
        <NavLink href="/jlpt" label={t("levels")} icon="levels" variant="bottom" />
        <NavLink href="/mistakes" label={t("mistakes")} icon="mistakes" variant="bottom" />
        <NavLink href="/account" label={t("account")} icon="account" variant="bottom" />
      </div>
    </nav>
  );
}
