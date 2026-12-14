import { useTranslations } from "next-intl";
import type { MockTarget } from "@/domain/mockExam";

export function useMockTitle(target: MockTarget): string {
  const t = useTranslations("mock");
  return target.exam === "toeic"
    ? t("toeic.title", { id: target.mockId.slice(-2) })
    : t("title", { level: target.level.toUpperCase(), id: target.mockId.toUpperCase() });
}
