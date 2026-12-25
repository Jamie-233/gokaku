import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ADMIN_PAGE_SIZE, loadUsers } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { formatJst, parsePage } from "@/admin/view";
import { AdminPage, Pager, TimezoneNote, Unavailable } from "@/components/admin/AdminParts";
import { UserAccessList } from "@/components/admin/UserAccessList";
import { UserGrantForm } from "@/components/admin/UserGrantForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.users" });
  return { title: t("title") };
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin();
  const page = parsePage((await searchParams).page);
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.users" });
  const result = await loadUsers(page);
  return (
    <AdminPage title={t("title")} aside={result && <span className="text-sm text-[var(--text-muted)] tabular-nums">{t("count", { count: result.total })}</span>}>
      {!result ? (
        <Unavailable />
      ) : result.rows.length === 0 ? (
        <p className="card p-5 text-[var(--text-muted)]">{t("empty")}</p>
      ) : (
        <>
          <UserGrantForm
            users={result.rows.map((row) => ({
              id: row.id,
              label: row.email ?? row.id.slice(0, 8),
            }))}
          />
          <UserAccessList
            accounts={result.rows
              .filter((row) => row.entitlements.length > 0)
              .map((row) => ({
                id: row.id,
                label: row.email ?? row.id,
                entitlements: row.entitlements.map(({ id, scope, source, expiresAt }) => ({ id, scope, source, endsAt: formatJst(expiresAt) })),
              }))}
          />
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[var(--text-muted)]">
                <tr>
                  {[t("email"), t("provider"), t("role"), t("access"), t("created"), t("lastSignIn")].map((label) => (
                    <th key={label} className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.id} className="border-t border-[var(--border-nav)]">
                    <td className="max-w-xs truncate px-3 py-2.5">{row.email ?? t("none")}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{row.providers.join(", ") || t("none")}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{row.role === "admin" ? t("admin") : t("user")}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{row.entitlements.map(({ scope }) => scope).join(", ") || t("none")}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{formatJst(row.createdAt)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{formatJst(row.lastSignInAt) ?? t("none")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TimezoneNote />
          <Pager page={page} total={result.total} pageSize={ADMIN_PAGE_SIZE} href={(target) => `/admin/users?page=${target}`} />
        </>
      )}
    </AdminPage>
  );
}
