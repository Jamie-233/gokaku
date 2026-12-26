"use client";

import { CircleUser } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { useLocalOwner } from "@/practice/localRecords";

export function AccountLink() {
  const t = useTranslations("nav");
  const guest = useLocalOwner() === null;
  const pathname = usePathname();

  return (
    <Link
      href="/account"
      aria-current={pathname === "/account" ? "page" : undefined}
      className={`pressable ${pathname === "/" ? "inline-flex" : "hidden md:inline-flex"} min-h-11 min-w-11 shrink-0 items-center rounded-full text-sm font-semibold whitespace-nowrap text-[var(--text-primary)] aria-[current]:text-brand-500 max-[389px]:text-[13px]`}
    >
      <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-card)] px-3 shadow-[inset_0_0_0_1px_var(--border-subtle)] max-[389px]:px-2.5 lg:px-4">
        <CircleUser className="hidden size-[18px] md:block" aria-hidden />
        {t(guest ? "signIn" : "account")}
      </span>
    </Link>
  );
}
