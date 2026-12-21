"use client";

import { BarChart3, BookOpen, Crown, House, NotebookPen, UserRound } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";

const NAV_ICONS = { home: House, levels: BookOpen, mistakes: NotebookPen, stats: BarChart3, pricing: Crown, account: UserRound } as const;

type NavLinkProps = {
  href: string;
  label: string;
  icon: keyof typeof NAV_ICONS;
  variant: "top" | "bottom";
  excludePrefixes?: readonly string[];
};

function isActive(pathname: string, href: string, excludePrefixes: readonly string[] = []): boolean {
  if (excludePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLink({ href, label, icon, variant, excludePrefixes }: NavLinkProps) {
  const Icon = NAV_ICONS[icon];
  const active = isActive(usePathname(), href.split("?")[0], excludePrefixes);

  if (variant === "top") {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl px-1.5 lg:px-3 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] aria-[current=page]:bg-[var(--highlight-bg)] aria-[current=page]:text-[var(--highlight-text)]"
      >
        <Icon className="size-4 shrink-0" strokeWidth={active ? 2.4 : 2} aria-hidden />
        <span className="whitespace-nowrap">{label}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="pressable flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[var(--text-muted)] transition-colors aria-[current=page]:bg-[var(--highlight-bg)] aria-[current=page]:text-[var(--highlight-text)]"
    >
      <Icon className="size-5 shrink-0" strokeWidth={active ? 2.4 : 1.9} aria-hidden />
      <span className="max-w-full truncate text-[11px] leading-tight font-semibold">{label}</span>
    </Link>
  );
}
