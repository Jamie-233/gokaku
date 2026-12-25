import { CheckCircle2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";

export type ScoreComparisonRow = { key: string; label: string; min: number | null; scores: readonly number[] };

const COLUMN_LABELS = ["exampleA", "exampleB"] as const;

const scoreCell = "px-2 py-2 text-center font-bold tabular-nums";

export function ScoreComparison({ caption, rows }: { caption: string; rows: readonly ScoreComparisonRow[] }) {
  const t = useTranslations("scoring");
  const judged = rows.some(({ min }) => min !== null);
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <caption className="px-4 pt-3 pb-1 text-start font-bold text-[var(--text-primary)]">{caption}</caption>
        <thead>
          <tr className="text-xs text-[var(--text-muted)]">
            <th scope="col" className="py-1.5 ps-4 pe-2 text-start font-bold">
              {t("section")}
            </th>
            {COLUMN_LABELS.map((label) => (
              <th key={label} scope="col" className="w-24 px-2 py-1.5 font-bold">
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-nav)] border-y border-[var(--border-nav)]">
          {rows.map(({ key, label, min, scores }) => (
            <tr key={key}>
              <th scope="row" className="py-2 ps-4 pe-2 text-start font-medium">
                {label}
                {min !== null && (
                  <>
                    {" "}
                    <span className="whitespace-nowrap text-xs font-normal text-[var(--text-muted)]">
                      {t("minMark", { mark: min })}
                    </span>
                  </>
                )}
              </th>
              {COLUMN_LABELS.map((column, index) => {
                const margin = scores[index] - (min ?? 0);
                return (
                  <td
                    key={column}
                    className={`${scoreCell} ${margin < 0 ? "bg-danger-500/15 text-[var(--text-danger)]" : ""}`}
                  >
                    <span data-score="true">{scores[index]}</span>
                    {margin < 0 && (
                      <span className="block text-xs font-semibold">{t("short", { points: -margin })}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {judged && (
          <tfoot>
            <tr>
              <th scope="row" className="py-2.5 ps-4 pe-2 text-start font-medium">
                {t("outcome")}
              </th>
              {COLUMN_LABELS.map((column, index) => {
                const passed = rows.every(({ min, scores }) => min === null || scores[index] >= min);
                const Icon = passed ? CheckCircle2 : XCircle;
                return (
                  <td
                    key={column}
                    className={`px-2 py-2.5 text-center font-extrabold ${passed ? "text-success-600 dark:text-success-500" : "text-[var(--text-danger)]"}`}
                  >
                    <Icon className="me-1 inline size-4 align-[-3px]" aria-hidden />
                    {t(passed ? "passed" : "failed")}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
