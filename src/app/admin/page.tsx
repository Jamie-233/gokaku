import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadOverview } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { LEVELS, SECTIONS } from "@/domain/jlpt";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.overview" });
  return { title: t("title") };
}

const STATS = ["users", "admins", "activeQuestions", "inactiveQuestions", "attemptsWeek", "entitlements"] as const;

export default async function AdminOverviewPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.overview" });
  const overview = await loadOverview();
  return (
    <AdminPage title={t("title")}>
      {!overview ? (
        <Unavailable />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {STATS.map((stat) => (
              <div key={stat} className="card p-4">
                <dt className="text-sm text-ink-500 dark:text-ink-400">{t(stat)}</dt>
                <dd className="mt-1 text-3xl font-extrabold tabular-nums">{overview[stat]}</dd>
              </div>
            ))}
          </dl>
          <section className="card overflow-x-auto p-4">
            <h2 className="mb-3 font-bold">{t("byLevel")}</h2>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-start text-ink-500 dark:text-ink-400">
                <tr>
                  <th className="py-2 text-start font-semibold">{t("level")}</th>
                  {SECTIONS.map((section) => (
                    <th key={section} className="py-2 text-end font-semibold">{t(`sections.${section}`)}</th>
                  ))}
                  <th className="py-2 text-end font-semibold">{t("total")}</th>
                </tr>
              </thead>
              <tbody>
                {LEVELS.map((level) => {
                  const cells = overview.byLevel[level];
                  return (
                    <tr key={level} className="border-t border-ink-200/70 dark:border-white/5">
                      <th className="py-2 text-start font-bold uppercase">{level}</th>
                      {SECTIONS.map((section) => (
                        <td key={section} className="py-2 text-end">{cells[section]}</td>
                      ))}
                      <td className="py-2 text-end font-bold">{SECTIONS.reduce((sum, section) => sum + cells[section], 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
    </AdminPage>
  );
}
