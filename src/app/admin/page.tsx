import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { loadOverview } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { PracticeModeCard } from "@/components/admin/PracticeModeCard";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { loadPracticeMixConfig } from "@/server/practiceSettings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.overview" });
  return { title: t("title") };
}

const STATS = [
  "users",
  "admins",
  "activeQuestions",
  "inactiveQuestions",
  "vocabCount",
  "grammarCount",
  "attemptsWeek",
  "entitlements",
] as const;

export default async function AdminOverviewPage() {
  await requireAdmin();
  const [t, examsT] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.overview" }),
    getTranslations({ locale: ADMIN_LOCALE, namespace: "play.exams" }),
  ]);
  const [overview, mixConfig] = await Promise.all([loadOverview(), loadPracticeMixConfig()]);
  return (
    <AdminPage title={t("title")}>
      <PracticeModeCard initial={mixConfig} />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold text-[var(--text-muted)]">{t("examsTitle")}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {EXAM_IDS.map((examId) => {
            const def = EXAMS[examId];
            return (
              <div key={examId} className="card flex items-center justify-between gap-2 p-4">
                <div>
                  <p className="font-extrabold">{examsT(examId)}</p>
                  <p className="text-xs text-[var(--text-muted)]">{def.questionLanguage.toUpperCase()}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    def.status === "live"
                      ? "bg-success-500/15 text-success-600 dark:text-success-500"
                      : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {def.status === "live" ? t("examLive") : t("examSoon")}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {!overview ? (
        <Unavailable />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {STATS.map((stat) => (
              <div key={stat} className="card p-4">
                <dt className="text-sm text-[var(--text-muted)]">{t(stat)}</dt>
                <dd className="mt-1 text-3xl font-extrabold tabular-nums">{overview[stat]}</dd>
              </div>
            ))}
          </dl>

          {overview.distribution.map((table) => (
            <section key={table.exam} className="card overflow-x-auto p-5">
              <h2 className="mb-3 font-bold">
                {t("byLevel")} · {examsT(table.exam)}
              </h2>
              <table className="w-full text-sm tabular-nums">
                <thead className="text-start text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 text-start font-semibold">{t("level")}</th>
                    {table.sections.map((section) => (
                      <th key={section} className="py-2 text-end font-semibold">{t(`sections.${section}` as Parameters<typeof t>[0])}</th>
                    ))}
                    <th className="py-2 text-end font-semibold">{t("total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row.level} className="border-t border-[var(--border-nav)]">
                      <th className="py-2 text-start font-bold uppercase">{row.level}</th>
                      {row.counts.map((value, index) => (
                        <td key={table.sections[index]} className="py-2 text-end">{value}</td>
                      ))}
                      <td className="py-2 text-end font-bold">{row.counts.reduce((sum, value) => sum + value, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}

          <section className="card flex flex-col gap-3 p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-amber-500" aria-hidden />
              <div>
                <h2 className="font-bold">{t("qualityTitle")}</h2>
                <p className="text-xs text-[var(--text-muted)]">{t("qualityIntro")}</p>
              </div>
            </div>
            {overview.alerts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{t("qualityEmpty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead className="text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 text-start font-semibold">ID</th>
                      <th className="py-2 text-start font-semibold">Stem</th>
                      <th className="py-2 text-end font-semibold">{t("attempts")}</th>
                      <th className="py-2 text-end font-semibold">{t("accuracy")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.alerts.map((alert) => (
                      <tr key={alert.questionId} className="border-t border-[var(--border-nav)]">
                        <td className="py-2 font-mono">{alert.questionId}</td>
                        <td lang="ja" className="max-w-md truncate py-2">{alert.stem ?? ""}</td>
                        <td className="py-2 text-end">{alert.attempts}</td>
                        <td className="py-2 text-end font-bold text-brand-500">{Math.round(alert.accuracy * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AdminPage>
  );
}
