import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadGrowthOverview } from "@/admin/data";
import { FUNNEL_STAGES, RETENTION_DAYS, type RetentionRow, type SegmentRow, type StageCounts } from "@/admin/growth";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { ATTEMPT_SOURCES } from "@/domain/attemptSource";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.growth" });
  return { title: t("title") };
}

const READ_KEYS = ["activated", "habit", "measured", "converted", "channels", "levels", "retention", "compare", "scope"] as const;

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

type GrowthT = Awaited<ReturnType<typeof getTranslations<"admin.growth">>>;

function SegmentTable({ kind, rows, t }: { kind: "channels" | "countries" | "locales" | "levels"; rows: SegmentRow[]; t: GrowthT }) {
  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-bold text-[var(--text-primary)]">{t(`${kind}.title`)}</h2>
        <p className="text-sm text-[var(--text-secondary)]">{t(`${kind}.intro`)}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{t(`${kind}.empty`)}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">{t(`${kind}.segment`)}</th>
                {FUNNEL_STAGES.map((stage) => (
                  <th key={stage} className="px-3 py-2.5 text-end font-semibold whitespace-nowrap">{t(`stages.${stage}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.segment} className="border-t border-[var(--border-nav)]">
                  <th className="px-3 py-2.5 text-start align-top font-semibold break-all">{row.segment}</th>
                  <StageCells counts={row.counts} empty={t("noSignups")} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RetentionTable({ rows, t }: { rows: RetentionRow[]; t: GrowthT }) {
  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-bold text-[var(--text-primary)]">{t("retention.title")}</h2>
        <p className="text-sm text-[var(--text-secondary)]">{t("retention.intro")}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">{t("retention.segment")}</th>
              {RETENTION_DAYS.map((day) => (
                <th key={day} className="px-3 py-2.5 text-end font-semibold whitespace-nowrap">{t("retention.day", { day })}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.group} className="border-t border-[var(--border-nav)]">
                <th className="px-3 py-2.5 text-start align-top font-semibold">{t(`retention.groups.${row.group}`)}</th>
                {row.cells.map((cell) => (
                  <td key={cell.day} className="px-3 py-2.5 text-end align-top whitespace-nowrap">
                    <span className="font-bold">{cell.eligible === 0 ? t("noSignups") : `${Math.round((cell.returned / cell.eligible) * 100)}%`}</span>
                    <span className="block text-xs text-[var(--text-muted)]">{t("retention.cell", { returned: cell.returned, eligible: cell.eligible })}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function AdminGrowthPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.growth" });
  const overview = await loadGrowthOverview(new Date());
  const funnel = overview?.funnel ?? null;
  const omikuji = overview?.omikuji ?? null;
  const channels = overview?.channels ?? [];
  const countries = overview?.countries ?? [];
  const currentWeek = funnel?.weeks.at(-1)?.weekStart;
  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      {!funnel || !omikuji ? (
        <Unavailable />
      ) : (
        <>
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
          <RetentionTable rows={overview?.retention ?? []} t={t} />
          <SegmentTable kind="channels" rows={channels} t={t} />
          <SegmentTable kind="countries" rows={countries} t={t} />
          <SegmentTable kind="locales" rows={overview?.locales ?? []} t={t} />
          <SegmentTable kind="levels" rows={overview?.levels ?? []} t={t} />
          <section className="card flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-bold text-[var(--text-primary)]">{t("omikuji.title")}</h2>
              <p className="text-sm text-[var(--text-secondary)]">{t("omikuji.intro")}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-semibold text-[var(--text-muted)]">{t("omikuji.started")}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">{omikuji.startedUserDays}</p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-semibold text-[var(--text-muted)]">{t("omikuji.completed")}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">{omikuji.completedUserDays}</p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-semibold text-[var(--text-muted)]">{t("omikuji.rate")}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {omikuji.startedUserDays === 0 ? t("noSignups") : `${omikuji.completionRatePercent}%`}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">{t("omikuji.sourcesTitle")}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ATTEMPT_SOURCES.map((source) => (
                  <div
                    key={source}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm"
                  >
                    <span className="text-[var(--text-secondary)]">{t(`omikuji.sources.${source}`)}</span>
                    <span className="font-bold tabular-nums text-[var(--text-primary)]">{omikuji.sourceCounts[source]}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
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
