import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadGrowthFunnel } from "@/admin/data";
import { FUNNEL_STAGES, type StageCounts } from "@/admin/growth";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.growth" });
  return { title: t("title") };
}

const READ_KEYS = ["activated", "habit", "measured", "converted", "compare", "scope"] as const;

function StageCells({ counts, empty }: { counts: StageCounts; empty: string }) {
  return FUNNEL_STAGES.map((stage) => (
    <td key={stage} className="px-3 py-2.5 text-end align-top whitespace-nowrap">
      <span className="font-bold">{counts[stage]}</span>
      {stage !== "signups" && (
        <span className="block text-xs text-[var(--text-muted)]">
          {counts.signups === 0 ? empty : `${Math.round((counts[stage] / counts.signups) * 100)}%`}
        </span>
      )}
    </td>
  ));
}

export default async function AdminGrowthPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.growth" });
  const funnel = await loadGrowthFunnel(new Date());
  const currentWeek = funnel?.weeks.at(-1)?.weekStart;
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      {!funnel ? (
        <Unavailable />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">{t("week")}</th>
                {FUNNEL_STAGES.map((stage) => (
                  <th key={stage} className="px-3 py-2.5 text-end font-semibold whitespace-nowrap">{t(`stages.${stage}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {funnel.weeks.toReversed().map((week) => (
                <tr key={week.weekStart} className="border-t border-[var(--border-nav)]">
                  <th className="px-3 py-2.5 text-start align-top font-semibold whitespace-nowrap">
                    {week.weekStart}
                    {week.weekStart === currentWeek && (
                      <span className="block text-xs font-normal text-[var(--text-muted)]">{t("currentWeek")}</span>
                    )}
                  </th>
                  <StageCells counts={week.counts} empty={t("noSignups")} />
                </tr>
              ))}
              <tr className="border-t-2 border-[var(--border-nav)] bg-[var(--surface-subtle)]">
                <th className="px-3 py-2.5 text-start align-top font-extrabold whitespace-nowrap">{t("total")}</th>
                <StageCells counts={funnel.total} empty={t("noSignups")} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <section className="card flex flex-col gap-2 p-5 text-sm text-[var(--text-secondary)]">
        <h2 className="font-bold text-[var(--text-primary)]">{t("readTitle")}</h2>
        <ul className="flex list-disc flex-col gap-1.5 ps-5">
          {READ_KEYS.map((key) => (
            <li key={key}>{t(`read.${key}`)}</li>
          ))}
        </ul>
      </section>
    </AdminPage>
  );
}
