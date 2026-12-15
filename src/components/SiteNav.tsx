import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ExamNavLinks } from "./ExamNavLinks";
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
        </div>
        <ExamNavLinks />
        <ThemeMenu />
        <LocaleMenu />
        <div className="hidden md:block">
          <NavLink href="/account" label={t("account")} icon="account" variant="top" />
        </div>
      </div>
    </header>
  );
}
