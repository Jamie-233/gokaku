import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, Unavailable } from "@/components/admin/AdminParts";
import { BulkAccessBar } from "@/components/admin/BulkAccessBar";
import { StudyToggle } from "@/components/admin/StudyToggle";
import { LEVELS, parseLevel } from "@/domain/jlpt";
import { createServiceClient } from "@/server/admin";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.study" });
  return { title: t("title") };
}

type AdminStudyRow = {
  id: string;
  level: string;
  label: string;
  sublabel: string;
  frequency_tier: string;
  textbook_slug: string | null;
  lesson_no: number | null;
  is_free: boolean;
  is_active: boolean;
};

export default async function AdminStudyPage({
  searchParams,
}: PageProps<"/admin/study">) {
  await requireAdmin();
  const raw = await searchParams;
  const tab = raw.tab === "grammar" ? "grammar" : "vocab";
  const level = typeof raw.level === "string" ? parseLevel(raw.level) : null;

  const [t, qT] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.study" }),
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.questions" }),
  ]);

  const service = createServiceClient();
  if (!service) {
    return (
      <AdminPage title={t("title")} intro={t("intro")}>
        <Unavailable />
      </AdminPage>
    );
  }

  let rows: AdminStudyRow[] = [];
  if (tab === "vocab") {
    let query = service
      .from("vocab_entries")
      .select("id, level, word, reading, frequency_tier, textbook_slug, lesson_no, is_free, is_active")
      .order("id", { ascending: true })
      .limit(200);
    if (level) query = query.eq("level", level);
    const { data, error } = await query;
    if (!error && data) {
      rows = (
        data as {
          id: string;
          level: string;
          word: string;
          reading: string;
          frequency_tier: string;
          textbook_slug: string | null;
          lesson_no: number | null;
          is_free: boolean;
          is_active: boolean;
        }[]
      ).map((item) => ({
        id: item.id,
        level: item.level,
        label: item.word,
        sublabel: item.reading,
        frequency_tier: item.frequency_tier,
        textbook_slug: item.textbook_slug,
        lesson_no: item.lesson_no,
        is_free: item.is_free,
        is_active: item.is_active,
      }));
    }
  } else {
    let query = service
      .from("grammar_entries")
      .select("id, level, pattern, connection, frequency_tier, textbook_slug, lesson_no, is_free, is_active")
      .order("id", { ascending: true })
      .limit(200);
    if (level) query = query.eq("level", level);
    const { data, error } = await query;
    if (!error && data) {
      rows = (
        data as {
          id: string;
          level: string;
          pattern: string;
          connection: string;
          frequency_tier: string;
          textbook_slug: string | null;
          lesson_no: number | null;
          is_free: boolean;
          is_active: boolean;
        }[]
      ).map((item) => ({
        id: item.id,
        level: item.level,
        label: item.pattern,
        sublabel: item.connection,
        frequency_tier: item.frequency_tier,
        textbook_slug: item.textbook_slug,
        lesson_no: item.lesson_no,
        is_free: item.is_free,
        is_active: item.is_active,
      }));
    }
  }

  return (
    <AdminPage title={t("title")} intro={t("intro")}>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/admin/study?tab=vocab${level ? `&level=${level}` : ""}`}
          className={`pressable rounded-xl border px-4 py-2 text-sm font-bold ${
            tab === "vocab"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          }`}
        >
          {t("tabVocab")}
        </Link>
        <Link
          href={`/admin/study?tab=grammar${level ? `&level=${level}` : ""}`}
          className={`pressable rounded-xl border px-4 py-2 text-sm font-bold ${
            tab === "grammar"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          }`}
        >
          {t("tabGrammar")}
        </Link>

        <span className="h-5 w-px bg-[var(--border-subtle)]" aria-hidden />

        <Link
          href={`/admin/study?tab=${tab}`}
          className={`pressable rounded-full border px-3 py-1 text-xs font-bold ${
            !level
              ? "border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          {qT("allLevels")}
        </Link>
        {LEVELS.map((candidate) => (
          <Link
            key={candidate}
            href={`/admin/study?tab=${tab}&level=${candidate}`}
            className={`pressable rounded-full border px-3 py-1 text-xs font-bold uppercase ${
              level === candidate
                ? "border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {candidate}
          </Link>
        ))}

        <span className="ms-auto text-xs font-semibold text-[var(--text-muted)]">
          {t("count", { count: rows.length })}
        </span>
      </div>

      <BulkAccessBar
        kind="study"
        table={tab === "grammar" ? "grammar_entries" : "vocab_entries"}
        level={level}
        scopeLabel={[tab === "grammar" ? t("tabGrammar") : t("tabVocab"), level ? level.toUpperCase() : null].filter(Boolean).join(" · ")}
      />

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-[var(--text-secondary)]">{t("empty")}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--surface-subtle)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">ID</th>
                <th className="px-4 py-3 text-start">{t("wordOrPattern")}</th>
                <th className="px-4 py-3 text-start">{t("freq")}</th>
                <th className="px-4 py-3 text-start">{t("textbook")}</th>
                <th className="px-4 py-3 text-center">{qT("free")}</th>
                <th className="px-4 py-3 text-center">{qT("active")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border-nav)]">
                  <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{row.id}</td>
                  <td className="px-4 py-3">
                    <p lang="ja" className="font-bold">
                      {row.label}
                    </p>
                    {row.sublabel && (
                      <p lang="ja" className="text-xs text-[var(--text-muted)]">
                        {row.sublabel}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold uppercase whitespace-nowrap">
                    {row.frequency_tier}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {row.textbook_slug ? `${row.textbook_slug}${row.lesson_no ? ` #${row.lesson_no}` : ""}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StudyToggle
                      kind={tab}
                      itemId={row.id}
                      field="is_free"
                      value={row.is_free}
                      onLabel={qT("free")}
                      offLabel={qT("paid")}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StudyToggle
                      kind={tab}
                      itemId={row.id}
                      field="is_active"
                      value={row.is_active}
                      onLabel={qT("active")}
                      offLabel={qT("inactive")}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
