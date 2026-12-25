import { useTranslations } from "next-intl";
import type { ScoringTable } from "@/domain/examScoring";
import { scoringCellText } from "@/seo/scoringCellText";

export function ScoringFactsTable({ table }: { table: ScoringTable }) {
  const t = useTranslations("examScoring");

  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="px-4 pt-3 pb-1 text-start font-bold text-[var(--text-primary)]">{t(`tables.${table.key}`)}</caption>
        <thead>
          <tr className="text-xs text-[var(--text-muted)]">
            {table.columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={`py-1.5 font-bold ${index === 0 ? "ps-4 pe-2 text-start" : "px-2 text-end last:pe-4"}`}
              >
                {t(`columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-nav)] border-t border-[var(--border-nav)]">
          {table.rows.map(({ label, cells }) => {
            const name = typeof label === "string" ? t(`labels.${label}`) : label.officialName;
            return (
              <tr key={name}>
                <th scope="row" className="py-2 ps-4 pe-2 text-start font-medium">
                  {name}
                </th>
                {cells.map((cell, index) => (
                  <td key={table.columns[index + 1]} className="px-2 py-2 text-end font-semibold tabular-nums last:pe-4">
                    {scoringCellText(t, cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
