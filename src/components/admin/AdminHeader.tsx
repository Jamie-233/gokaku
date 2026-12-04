"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ADMIN_PATH, ADMIN_SECTIONS } from "@/admin/routes";
import { Logo } from "@/components/Logo";

function isCurrent(pathname: string, href: string): boolean {
  return href === ADMIN_PATH ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminHeader() {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-ink-50/80 backdrop-blur-xl dark:border-white/5 dark:bg-ink-950/75">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Link href={ADMIN_PATH} className="group flex items-center gap-2 font-extrabold">
          <Logo />
          {t("console")}
        </Link>
        <nav aria-label={t("console")} className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
          {ADMIN_SECTIONS.map((section) => {
            const current = isCurrent(pathname, section.href);
            return (
              <Link
                key={section.key}
                href={section.href}
                aria-current={current ? "page" : undefined}
                className={`pressable shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${current ? "bg-brand-500 text-white" : "text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-white/5"}`}
              >
                {t(`nav.${section.key}`)}
              </Link>
            );
          })}
        </nav>
        <Link href="/" className="ms-auto flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-white">
          {t("backToSite")}
          <ExternalLink className="size-4" aria-hidden />
        </Link>
      </div>
    </header>
  );
}
