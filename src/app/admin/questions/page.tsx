import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ADMIN_PAGE_SIZE, loadQuestions } from "@/admin/data";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { formatJst, parsePage } from "@/admin/view";
import { Markup } from "@/components/Markup";
import { AdminPage, Pager, TimezoneNote, Unavailable } from "@/components/admin/AdminParts";
import { BulkAccessBar } from "@/components/admin/BulkAccessBar";
import { QuestionToggle } from "@/components/admin/QuestionToggle";
import { LEVELS, SECTIONS, parseLevel, parseSection } from "@/domain/jlpt";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.questions" });
  return { title: t("title") };
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function AdminQuestionsPage({ searchParams }: PageProps<"/admin/questions">) {
  await requireAdmin();
  const params = await searchParams;
  const level = parseLevel(first(params.level));
  const section = parseSection(first(params.section));
  const page = parsePage(params.page);
  const [t, sections] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.questions" }),
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.overview.sections" }),
  ]);
  const result = await loadQuestions({ level, section, page });
  const pageHref = (target: number) => {
    const query = new URLSearchParams();
    if (level) query.set("level", level);
    if (section) query.set("section", section);
    query.set("page", String(target));
    return `/admin/questions?${query}`;
  };
  const selectClass = "h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold";
  return (
    <AdminPage title={t("title")} intro={t("intro")} aside={result && <span className="text-sm text-[var(--text-muted)] tabular-nums">{t("count", { count: result.total })}</span>}>
      <form className="flex flex-wrap gap-2">
        <select name="level" defaultValue={level ?? ""} className={selectClass} aria-label={t("allLevels")}>
          <option value="">{t("allLevels")}</option>
          {LEVELS.map((value) => (
            <option key={value} value={value}>{value.toUpperCase()}</option>
          ))}
        </select>
        <select name="section" defaultValue={section ?? ""} className={selectClass} aria-label={t("allSections")}>
          <option value="">{t("allSections")}</option>
          {SECTIONS.map((value) => (
            <option key={value} value={value}>{sections(value)}</option>
          ))}
        </select>
        <button type="submit" className="pressable pop h-10 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white">{t("filter")}</button>
      </form>
      <BulkAccessBar
        kind="questions"
        level={level}
        section={section}
        scopeLabel={[level ? level.toUpperCase() : null, section ? sections(section) : null].filter(Boolean).join(" · ") || null}
      />
      {!result ? (
        <Unavailable />
      ) : result.rows.length === 0 ? (
        <p className="card p-5 text-[var(--text-muted)]">{t("empty")}</p>
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[var(--text-muted)]">
                <tr>
                  {[t("id"), t("type"), t("stem"), t("free"), t("active"), t("updated")].map((label) => (
                    <th key={label} className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.id} className="border-t border-[var(--border-nav)]">
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{row.id}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-xs text-[var(--text-secondary)]">{row.question_type}</td>
                    <td lang="ja" className="max-w-md px-3 py-2.5 font-jp">
                      <Markup text={row.stem ?? ""} className="line-clamp-2 block" />
                    </td>
                    <td className="px-3 py-2.5">
                      <QuestionToggle questionId={row.id} field="is_free" value={row.is_free} onLabel={t("free")} offLabel={t("paid")} />
                    </td>
                    <td className="px-3 py-2.5">
                      <QuestionToggle questionId={row.id} field="is_active" value={row.is_active} onLabel={t("active")} offLabel={t("inactive")} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-xs text-[var(--text-muted)]">{formatJst(row.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TimezoneNote />
          <Pager page={page} total={result.total} pageSize={ADMIN_PAGE_SIZE} href={pageHref} />
        </>
      )}
    </AdminPage>
  );
}
