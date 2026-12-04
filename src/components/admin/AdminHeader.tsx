"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ADMIN_PATH, ADMIN_SECTIONS } from "@/admin/routes";
import { Logo } from "@/components/Logo";
import { ThemeMenu } from "@/components/ThemeMenu";

function isCurrent(pathname: string, href: string): boolean {
  return href === ADMIN_PATH ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminHeader() {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b-[length:var(--card-border-width)] border-[var(--border-nav)] bg-[var(--surface-nav)] backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <Link href={ADMIN_PATH} className="group flex items-center gap-2 font-extrabold">
          <Logo />
          <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
            {t("console")}
          </span>
        </Link>
        <nav aria-label={t("console")} className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
          {ADMIN_SECTIONS.map((section) => {
            const current = isCurrent(pathname, section.href);
            return (
              <Link
                key={section.key}
                href={section.href}
                aria-current={current ? "page" : undefined}
                className={`pressable shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold ${
                  current
                    ? "bg-brand-500 text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t(`nav.${section.key}`)}
              </Link>
            );
          })}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <ThemeMenu />
          <Link
            href="/"
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            {t("backToSite")}
            <ExternalLink className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}
