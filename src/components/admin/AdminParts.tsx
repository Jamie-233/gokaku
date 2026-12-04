import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ADMIN_LOCALE } from "@/admin/guard";

export async function AdminPage({ title, intro, aside, children }: { title: string; intro?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {intro && <p className="mt-1 text-sm text-[var(--text-secondary)]">{intro}</p>}
        </div>
        {aside}
      </header>
      {children}
    </div>
  );
}

export async function Unavailable() {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin" });
  return <p className="card p-5 font-medium">{t("unavailable")}</p>;
}

export async function TimezoneNote() {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin" });
  return <p className="text-xs text-[var(--text-muted)]">{t("timezone")}</p>;
}

export async function Pager({ page, total, pageSize, href }: { page: number; total: number; pageSize: number; href: (page: number) => string }) {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.pager" });
  const last = Math.max(1, Math.ceil(total / pageSize));
  const linkClass = "pressable rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)]";
  return (
    <nav className="flex items-center justify-center gap-3">
      {page > 1 ? <Link className={linkClass} href={href(page - 1)}>{t("previous")}</Link> : <span className={`${linkClass} opacity-40`}>{t("previous")}</span>}
      <span className="text-sm tabular-nums text-[var(--text-muted)]">{t("page", { page })} / {last}</span>
      {page < last ? <Link className={linkClass} href={href(page + 1)}>{t("next")}</Link> : <span className={`${linkClass} opacity-40`}>{t("next")}</span>}
    </nav>
  );
}
