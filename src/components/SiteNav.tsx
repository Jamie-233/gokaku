import { Crown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ExamSwitcher } from "./exams/ExamSwitcher";
import { LocaleMenu } from "./LocaleMenu";
import { Logo } from "./Logo";
import { NavLink } from "./NavLink";
import { ThemeMenu } from "./ThemeMenu";

export async function SiteHeader() {
  const t = await getTranslations("nav");
  return (
    <header className="sticky top-0 z-40 border-b-[length:var(--card-border-width)] border-[var(--border-nav)] bg-[var(--surface-nav)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-1 px-3 sm:gap-1.5 sm:px-4">
        <div className="me-auto flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <Link href="/" aria-label={t("home")} data-logo className="group flex shrink-0 items-center">
            <Logo />
          </Link>
          <ExamSwitcher />
        </div>
        <nav aria-label={t("main")} className="hidden items-center gap-1 md:flex">
          <NavLink href="/jlpt" label={t("levels")} icon="levels" variant="top" />
          <NavLink href="/mistakes" label={t("mistakes")} icon="mistakes" variant="top" />
          <NavLink href="/pricing" label={t("pricing")} icon="pricing" variant="top" />
        </nav>
        <Link
          href="/pricing"
          aria-label={t("pricing")}
          className="pressable inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-1.5 text-xs font-bold text-brand-500 hover:bg-[var(--surface-subtle)] sm:h-9 sm:px-2.5 md:hidden"
        >
          <Crown className="size-3.5 shrink-0 sm:size-4" aria-hidden />
          <span>{t("pricing")}</span>
        </Link>
        <ThemeMenu />
        <LocaleMenu />
        <div className="hidden md:block">
          <NavLink href="/account" label={t("account")} icon="account" variant="top" />
        </div>
      </div>
    </header>
  );
}
