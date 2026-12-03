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
        <Link href="/" aria-label={t("home")} className="me-auto flex items-center gap-2.5">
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

export async function BottomNav() {
  const t = await getTranslations("nav");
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
