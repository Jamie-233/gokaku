import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LocaleMenu } from "./LocaleMenu";
import { Logo } from "./Logo";
import { NavLink } from "./NavLink";

export async function SiteHeader() {
  const t = await getTranslations("nav");
  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-ink-50/80 backdrop-blur-xl dark:border-white/5 dark:bg-ink-950/75">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-4">
        <Link href="/" aria-label={t("home")} data-logo className="group me-auto flex items-center gap-2">
          <Logo />
          <span className="text-lg font-bold tracking-tight">gokaku</span>
        </Link>
        <nav aria-label={t("main")} className="hidden items-center gap-1 md:flex">
          <NavLink href="/jlpt" label={t("levels")} icon="levels" variant="top" />
          <NavLink href="/mistakes" label={t("mistakes")} icon="mistakes" variant="top" />
        </nav>
        <LocaleMenu />
        <div className="hidden md:block">
          <NavLink href="/account" label={t("account")} icon="account" variant="top" />
        </div>
      </div>
    </header>
  );
}
