import { FlaskConical, Lock } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { MockExamRunner } from "@/components/mock/MockExamRunner";
import { parseLevel } from "@/domain/jlpt";
import { freeMockId } from "@/domain/mockAccess";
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
    const sampleId = freeMockId(loaded.mockId);
    return (
      <EmptyState
        scene="body-normal"
        title={t("lockedTitle")}
        body={t("lockedBody")}
        action={
          <div className="mt-2 flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/pricing"
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-bold text-white"
              >
                <Lock className="size-4" aria-hidden />
                {practiceT("unlockCta")}
              </Link>
              <Link
                href={`/jlpt/${loaded.level}/mock/${sampleId}`}
                className="pressable inline-flex h-12 items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card)] px-5 font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                {t("tryFreeMock", { id: sampleId.toUpperCase() })}
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
              {!loaded.signedIn && (
                <Link
                  href={`/login?next=/${locale}/jlpt/${loaded.level}/mock/${loaded.mockId}`}
                  className="font-semibold text-brand-500 underline-offset-4 hover:underline"
                >
                  {t("signInLink")}
                </Link>
              )}
              <Link
                href={exitHref}
                className="font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {practiceT("close")}
              </Link>
            </div>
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
        access={loaded.access}
        parts={loaded.parts}
      />
    </div>
  );
}
