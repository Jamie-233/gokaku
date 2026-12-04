"use client";

import { CheckCircle2, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { importContent, type ImportReport } from "@/admin/actions";
import { UPLOAD_FILE_NAMES } from "@/admin/upload";
import { Markup } from "@/components/Markup";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { LEVELS } from "@/domain/jlpt";

type Mode = "check" | "import";

export function ImportForm() {
  const t = useTranslations("admin.import");
  const examsT = useTranslations("play.exams");
  const formRef = useRef<HTMLFormElement>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [checked, setChecked] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(mode: Mode) {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    data.set("mode", mode);
    startTransition(async () => {
      const result = await importContent(data);
      setReport(result);
      setChecked(result.ok && !result.imported);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        ref={formRef}
        onChange={() => {
          setChecked(false);
          setReport(null);
        }}
        onSubmit={(event) => {
          event.preventDefault();
          run("check");
        }}
        className="card flex flex-col gap-4 p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t("exam")}</span>
            <select name="exam" defaultValue="jlpt" className="h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 font-semibold">
              {EXAM_IDS.map((examId) => (
                <option key={examId} value={examId} disabled={EXAMS[examId].status !== "live"}>
                  {examsT(examId)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t("level")}</span>
            <select name="level" defaultValue="n2" className="h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 font-semibold">
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("files")}</span>
          <span className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4">
            <FileSpreadsheet className="size-6 shrink-0 text-brand-500" aria-hidden />
            <input
              name="files"
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              multiple
              required
              className="min-w-0 flex-1 text-sm"
            />
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {t("filesHint", { names: UPLOAD_FILE_NAMES.join(", ") })}
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="submit"
            disabled={pending}
            className="pressable h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold disabled:opacity-50"
          >
            {pending ? t("working") : t("check")}
          </button>
          <button
            type="button"
            disabled={pending || !checked}
            onClick={() => run("import")}
            className="pressable pop h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-40"
          >
            {t("import")}
          </button>
        </div>
      </form>
      {report && <ReportView report={report} />}
    </div>
  );
}

function ReportView({ report }: { report: ImportReport }) {
  const t = useTranslations("admin.import");
  if (report.ok) {
    return (
      <div role="status" className="card flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="size-6 shrink-0 text-success-500" aria-hidden />
          <p className="font-semibold">{t(report.imported ? "imported" : "checkPassed", report.counts)}</p>
        </div>
        {report.preview.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t("previewTitle", { count: report.preview.length })}</p>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-nav)]">
              <table className="w-full text-xs">
                <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2 text-start">ID</th>
                    <th className="px-3 py-2 text-start">Type</th>
                    <th className="px-3 py-2 text-start">Stem</th>
                    <th className="px-3 py-2 text-end">Ans</th>
                  </tr>
                </thead>
                <tbody>
                  {report.preview.map((row) => (
                    <tr key={row.id} className="border-t border-[var(--border-nav)]">
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{row.id}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.questionType}</td>
                      <td lang="ja" className="max-w-md truncate px-3 py-2">
                        <Markup text={row.stem} />
                      </td>
                      <td className="px-3 py-2 text-end font-bold">{row.answer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div role="alert" className="card flex flex-col gap-3 p-5">
      <p className="flex items-start gap-3 font-medium text-brand-600 dark:text-brand-300">
        <TriangleAlert className="size-6 shrink-0" aria-hidden />
        {report.reason === "invalid"
          ? t("errors.invalid", { count: report.total })
          : report.reason === "unknownFile" || report.reason === "duplicateFile"
            ? t(`errors.${report.reason}`, { file: report.file })
            : t(`errors.${report.reason}`)}
      </p>
      {report.reason === "invalid" && (
        <ul className="max-h-96 overflow-auto rounded-xl bg-[var(--surface-subtle)] p-3 font-mono text-xs leading-relaxed">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
