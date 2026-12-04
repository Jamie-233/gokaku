"use client";

import { BookOpen, House, NotebookPen, UserRound } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";

const NAV_ICONS = { home: House, levels: BookOpen, mistakes: NotebookPen, account: UserRound } as const;

type NavLinkProps = {
  href: string;
  label: string;
  icon: keyof typeof NAV_ICONS;
  variant: "top" | "bottom";
};

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLink({ href, label, icon, variant }: NavLinkProps) {
  const Icon = NAV_ICONS[icon];
  const active = isActive(usePathname(), href);
  const base =
    variant === "top"
      ? "size-10 rounded-xl hover:bg-pop-yellow"
      : "h-12 w-16 rounded-2xl";
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={`pressable grid place-items-center text-ink-600 transition-colors aria-[current=page]:text-brand-600 dark:text-ink-400 dark:aria-[current=page]:text-brand-300 ${base} ${
        variant === "bottom" ? "aria-[current=page]:border-[2.5px] aria-[current=page]:border-ink-900 aria-[current=page]:bg-pop-yellow aria-[current=page]:text-ink-900 aria-[current=page]:shadow-[0_3px_0_var(--color-ink-900)]" : ""
      }`}
    >
      <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden />
    </Link>
  );
}
