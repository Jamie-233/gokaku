import { useTranslations } from "next-intl";
import { SAME_TOTAL_EXAMPLES, judgeScaledScores } from "@/domain/jlptPassCheck";
import { SCORING_RULES } from "@/domain/jlptScore";
import { ScoreComparison } from "./ScoreComparison";

const EXAMPLES = SAME_TOTAL_EXAMPLES.map((scores) => judgeScaledScores("n2", scores));
const RULE = SCORING_RULES.n2;

export function SameTotalExample() {
  const t = useTranslations("scoring");
  const categories = useTranslations("mock.result.categories");
  return (
    <ScoreComparison
      caption={t("exampleCaption")}
      rows={[
        ...RULE.categories.map(({ key, passMark }, index) => ({
          key,
          label: categories(key),
          min: passMark,
          scores: EXAMPLES.map((example) => example.categories[index].score),
        })),
        { key: "total", label: t("total"), min: RULE.totalPassMark, scores: EXAMPLES.map(({ total }) => total) },
      ]}
    />
  );
}
