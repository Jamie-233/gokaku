"use client";

import { BarChart3, Crown, UserRound } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { Link, usePathname } from "@/i18n/navigation";

type IconProps = SVGProps<SVGSVGElement>;

function LineIcon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {children}
    </svg>
  );
}

function HomeIcon(props: IconProps) {
  return <LineIcon {...props}><path d="M4 11 12 4.5 20 11v8.5H4Z" className="group-aria-[current=page]:fill-current" /></LineIcon>;
}

export function ExamsIcon(props: IconProps) {
  return <LineIcon {...props}><path d="M12 4c3 0 5 5 7 9s2 7-7 7-9-3-7-7 4-9 7-9ZM9 20v-6h6v6" /></LineIcon>;
}

function TodayIcon(props: IconProps) {
  return <LineIcon {...props}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></LineIcon>;
}

function MistakesIcon(props: IconProps) {
  return <LineIcon {...props}><path d="M5 4h14v11a3 3 0 0 1-5 2 3 3 0 0 1-5 2 3 3 0 0 1-4-2ZM9 9h6M9 13h4" /></LineIcon>;
}

const NAV_ICONS = {
  home: HomeIcon,
  exams: ExamsIcon,
  today: TodayIcon,
  mistakes: MistakesIcon,
  stats: BarChart3,
  pricing: Crown,
  account: UserRound,
} as const satisfies Record<string, ComponentType<IconProps>>;

type NavTarget = { href: string; label: string; excludePrefixes?: readonly string[] };

type NavLinkProps = NavTarget & { icon: keyof typeof NAV_ICONS; variant: "top" | "bottom" };

export function isNavPathActive(pathname: string, href: string, excludePrefixes: readonly string[] = []): boolean {
  if (excludePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function useCurrent({ href, excludePrefixes }: NavTarget): "page" | undefined {
  return isNavPathActive(usePathname(), href.split("?")[0], excludePrefixes) ? "page" : undefined;
}

const BOTTOM_ITEM = "pressable group flex min-w-0 flex-col items-center gap-0.5 text-[10px] leading-tight font-extrabold whitespace-nowrap min-[360px]:text-[11.5px]";

export function NavLink({ icon, variant, ...target }: NavLinkProps) {
  const Icon = NAV_ICONS[icon];
  const current = useCurrent(target);

  if (variant === "top") {
    return (
      <Link
        href={target.href}
        aria-current={current}
        className="pressable group inline-flex h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] leading-tight font-semibold whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] aria-[current=page]:bg-[var(--highlight-bg)] aria-[current=page]:text-[var(--highlight-text)] lg:h-11 lg:flex-row lg:gap-1.5 lg:px-2 lg:text-sm"
      >
        <Icon className="size-[19px] shrink-0" aria-hidden />
        {target.label}
      </Link>
    );
  }

  return (
    <Link href={target.href} aria-current={current} className={`${BOTTOM_ITEM} py-2 text-[var(--text-muted)] aria-[current=page]:text-[var(--text-primary)]`}>
      <Icon className="size-6 shrink-0" aria-hidden />
      {target.label}
    </Link>
  );
}

export function TodayNavLink({ count, ...target }: NavTarget & { count: number }) {
  return (
    <Link href={target.href} aria-current={useCurrent(target)} className={`${BOTTOM_ITEM} -mt-4 min-[360px]:-mt-5 text-[var(--text-primary)]`}>
      <span className="relative grid size-[46px] place-items-center rounded-full border-[length:3px] border-transparent bg-[var(--scene-accent)] font-[family-name:var(--font-heading)] text-2xl leading-none text-[var(--scene-on-accent)] shadow-[0_0_0_5px_var(--surface-card)] before:pointer-events-none before:absolute before:-inset-[8px] before:rounded-full before:shadow-[var(--fab-outer-ring)] before:[clip-path:inset(-4px_-4px_75%_-4px)] group-aria-[current=page]:border-[var(--text-primary)] min-[360px]:size-[50px] min-[360px]:before:[clip-path:inset(-4px_-4px_69%_-4px)]">
        {count}
      </span>
      {target.label}
    </Link>
  );
}
