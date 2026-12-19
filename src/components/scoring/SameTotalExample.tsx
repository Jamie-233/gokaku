import { CheckCircle2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { SAME_TOTAL_EXAMPLES, judgeScaledScores } from "@/domain/jlptPassCheck";
import { SCORING_RULES } from "@/domain/jlptScore";

const EXAMPLES = SAME_TOTAL_EXAMPLES.map((scores) => judgeScaledScores("n2", scores));
const RULE = SCORING_RULES.n2;

const scoreCell = "px-2 py-2 text-center font-bold tabular-nums";

export function SameTotalExample() {
  const t = useTranslations("scoring");
  const categories = useTranslations("mock.result.categories");
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <caption className="px-4 pt-3 pb-1 text-start font-bold text-[var(--text-primary)]">
          {t("exampleCaption")}
        </caption>
        <thead>
          <tr className="text-xs text-[var(--text-muted)]">
            <th scope="col" className="py-1.5 ps-4 pe-2 text-start font-bold">
              {t("section")}
            </th>
            <th scope="col" className="w-24 px-2 py-1.5 font-bold">
              {t("exampleA")}
            </th>
            <th scope="col" className="w-24 px-2 py-1.5 font-bold">
              {t("exampleB")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-nav)] border-y border-[var(--border-nav)]">
          {RULE.categories.map((category, index) => (
            <tr key={category.key}>
              <th scope="row" className="py-2 ps-4 pe-2 text-start font-medium">
                {categories(category.key)}{" "}
                <span className="whitespace-nowrap text-xs font-normal text-[var(--text-muted)]">
                  {t("minMark", { mark: category.passMark })}
                </span>
              </th>
              {EXAMPLES.map((example) => {
                const { score, margin } = example.categories[index];
                return (
                  <td
                    key={example.outcome}
                    className={`${scoreCell} ${margin < 0 ? "bg-danger-500/15 text-[var(--text-danger)]" : ""}`}
                  >
                    <span data-score="true">{score}</span>
                    {margin < 0 && (
                      <span className="block text-xs font-semibold">{t("short", { points: -margin })}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-2 ps-4 pe-2 text-start font-medium">
              {t("total")}{" "}
              <span className="whitespace-nowrap text-xs font-normal text-[var(--text-muted)]">
                {t("minMark", { mark: RULE.totalPassMark })}
              </span>
            </th>
            {EXAMPLES.map((example) => (
              <td key={example.outcome} className={scoreCell}>
                <span data-score="true">{example.total}</span>
              </td>
            ))}
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="py-2.5 ps-4 pe-2 text-start font-medium">
              {t("outcome")}
            </th>
            {EXAMPLES.map((example) => {
              const passed = example.outcome === "pass";
              const Icon = passed ? CheckCircle2 : XCircle;
              return (
                <td
                  key={example.outcome}
                  className={`px-2 py-2.5 text-center font-extrabold ${passed ? "text-success-600 dark:text-success-500" : "text-[var(--text-danger)]"}`}
                >
                  <Icon className="me-1 inline size-4 align-[-3px]" aria-hidden />
                  {t(passed ? "passed" : "failed")}
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
