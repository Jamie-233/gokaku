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
      className={`pressable ${pathname === "/" ? "inline-flex" : "hidden md:inline-flex"} h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-card)] px-3 text-sm font-semibold whitespace-nowrap text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-subtle)] aria-[current]:text-brand-500 lg:px-4`}
    >
      <CircleUser className="hidden size-[18px] md:block" aria-hidden />
      {t(guest ? "signIn" : "account")}
    </Link>
  );
}
