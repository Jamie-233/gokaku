"use client";

import { CheckCircle2, FileUp, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { importContent, type ImportReport } from "@/admin/actions";
import { UPLOAD_FILE_NAMES } from "@/admin/upload";
import { LEVELS } from "@/domain/jlpt";

type Mode = "check" | "import";

export function ImportForm() {
  const t = useTranslations("admin.import");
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
    <div className="flex flex-col gap-4">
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
        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("level")}</span>
          <select name="level" defaultValue="n2" className="h-12 rounded-2xl bg-ink-100 px-4 font-semibold dark:bg-white/5">
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("files")}</span>
          <span className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-ink-200 p-4 dark:border-white/10">
            <FileUp className="size-6 shrink-0 text-ink-400" aria-hidden />
            <input name="files" type="file" accept=".csv,text/csv" multiple required className="min-w-0 flex-1 text-sm" />
          </span>
          <span className="text-xs text-ink-500 dark:text-ink-400">
            {t("filesHint", { names: UPLOAD_FILE_NAMES.join(", ") })}
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button type="submit" disabled={pending} className="pressable h-12 rounded-2xl bg-ink-100 font-bold disabled:opacity-50 dark:bg-white/5">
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
      <div role="status" className="card flex items-start gap-3 p-5">
        <CheckCircle2 className="size-6 shrink-0 text-success-500" aria-hidden />
        <p className="font-medium">{t(report.imported ? "imported" : "checkPassed", report.counts)}</p>
      </div>
    );
  }
  return (
    <div role="alert" className="card flex flex-col gap-3 p-5">
      <p className="flex items-start gap-3 font-medium text-brand-700 dark:text-brand-200">
        <TriangleAlert className="size-6 shrink-0" aria-hidden />
        {report.reason === "invalid"
          ? t("errors.invalid", { count: report.total })
          : report.reason === "unknownFile" || report.reason === "duplicateFile"
            ? t(`errors.${report.reason}`, { file: report.file })
            : t(`errors.${report.reason}`)}
      </p>
      {report.reason === "invalid" && (
        <ul className="max-h-96 overflow-auto rounded-xl bg-ink-100 p-3 font-mono text-xs leading-relaxed dark:bg-white/5">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
