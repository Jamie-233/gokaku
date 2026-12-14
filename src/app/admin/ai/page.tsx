import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadAiUsage } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, TimezoneNote, Unavailable } from "@/components/admin/AdminParts";
import { isAiFollowupEnabled } from "@/server/aiFollowup";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.ai" });
  return { title: t("title") };
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const count = new Intl.NumberFormat("en-US");

export default async function AdminAiPage() {
  await requireAdmin();
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.ai" });
  const [usage, enabled] = await Promise.all([loadAiUsage(new Date()), isAiFollowupEnabled()]);
  if (!usage) {
    return (
      <AdminPage title={t("title")} intro={t("intro")}>
        <Unavailable />
      </AdminPage>
    );
  }
  const [today] = usage.days;
  const capText = usage.cap.kind === "usd" ? t("capUsd", { limit: usd.format(usage.cap.limit) }) : t("capRequests", { limit: usage.cap.limit });
  const stats = [
    { label: t("status"), value: enabled ? t("on") : usage.configured ? t("off") : t("notConfigured") },
    { label: t("todayRequests"), value: count.format(today.requests) },
    { label: t("todayTokens"), value: count.format(today.inputTokens + today.outputTokens) },
    { label: t("todayCost"), value: today.costUsd === null ? t("noPrice") : usd.format(today.costUsd) },
    { label: capText, value: `${Math.round(today.capUsed * 100)}%` },
  ];
  return (
    <AdminPage title={t("title")} intro={t("intro")} aside={<TimezoneNote />}>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-4">
            <dt className="text-sm text-[var(--text-muted)]">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-extrabold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <section className="card overflow-x-auto p-5">
        <h2 className="mb-3 font-bold">{t("daily")}</h2>
        <table className="w-full text-sm tabular-nums">
          <thead className="text-[var(--text-muted)]">
            <tr>
              <th className="py-2 text-start font-semibold">{t("day")}</th>
              <th className="py-2 text-end font-semibold">{t("requests")}</th>
              <th className="py-2 text-end font-semibold">{t("inputTokens")}</th>
              <th className="py-2 text-end font-semibold">{t("outputTokens")}</th>
              <th className="py-2 text-end font-semibold">{t("cost")}</th>
              <th className="py-2 text-end font-semibold">{t("capUsed")}</th>
              <th className="py-2 text-end font-semibold">{t("flagged")}</th>
            </tr>
          </thead>
          <tbody>
            {usage.days.map((day) => (
              <tr key={day.day} className="border-t border-[var(--border-nav)]">
                <th className="py-2 text-start font-bold">{day.day}</th>
                <td className="py-2 text-end">{count.format(day.requests)}</td>
                <td className="py-2 text-end">{count.format(day.inputTokens)}</td>
                <td className="py-2 text-end">{count.format(day.outputTokens)}</td>
                <td className="py-2 text-end">{day.costUsd === null ? "—" : usd.format(day.costUsd)}</td>
                <td className={`py-2 text-end ${day.capUsed >= 1 ? "font-bold text-brand-500" : ""}`}>{Math.round(day.capUsed * 100)}%</td>
                <td className="py-2 text-end">{day.flagged}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <div>
          <h2 className="font-bold">{t("flaggedTitle")}</h2>
          <p className="text-xs text-[var(--text-muted)]">{t("flaggedIntro")}</p>
        </div>
        {usage.flagged.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("flaggedEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {usage.flagged.map((item) => (
              <li key={item.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm">
                <p className="flex flex-wrap gap-x-3 text-xs text-[var(--text-muted)]">
                  <span className="font-mono">{item.question_id}</span>
                  <span>{item.locale}</span>
                  <span>{new Date(item.created_at).toLocaleString("zh-CN", { timeZone: "Asia/Tokyo" })}</span>
                </p>
                <p className="mt-2 font-semibold whitespace-pre-wrap text-[var(--text-primary)]">{item.question ?? t("expired")}</p>
                <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{item.answer ?? t("expired")}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPage>
  );
}
