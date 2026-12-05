import { FlaskConical, Lock } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { MockExamRunner } from "@/components/mock/MockExamRunner";
import { parseLevel } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { loadMockExam } from "@/server/mockContent";

export const metadata = PRIVATE_PAGE;

const MOCK_ID_PATTERN = /^n[1-5]-[0-9]{2}$/;

export default async function MockExamPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/mock/[mockId]">) {
  const locale = await resolveLocale(params);
  const { level: rawLevel, mockId } = await params;
  const level = parseLevel(rawLevel);
  if (!level || !MOCK_ID_PATTERN.test(mockId) || !mockId.startsWith(`${level}-`)) {
    notFound();
  }

  const loaded = await loadMockExam(level, mockId);
  if (loaded.kind === "notFound") notFound();

  const exitHref = `/jlpt/${level}`;
  const practiceT = await getTranslations({ locale, namespace: "practice" });

  if (loaded.kind === "locked") {
    const t = await getTranslations({ locale, namespace: "mock" });
    return (
      <EmptyState
        mood="neutral"
        title={t("lockedTitle")}
        body={t("lockedBody", { count: loaded.questionCount })}
        action={
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-bold text-white"
            >
              <Lock className="size-4" aria-hidden />
              {practiceT("unlockCta")}
            </Link>
            <Link
              href={exitHref}
              className="pressable inline-flex h-12 items-center rounded-full px-5 font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
            >
              {practiceT("close")}
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {loaded.source === "sample" && (
        <p className="mx-auto inline-flex max-w-2xl items-center gap-2 self-center rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-semibold text-[var(--highlight-text)]">
          <FlaskConical className="size-3.5" aria-hidden />
          {practiceT("sample")}
        </p>
      )}
      <MockExamRunner
        level={loaded.level}
        mockId={loaded.mockId}
        totalMinutes={loaded.totalMinutes}
        parts={loaded.parts}
      />
    </div>
  );
}
