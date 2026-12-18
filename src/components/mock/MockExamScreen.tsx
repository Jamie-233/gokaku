import { FlaskConical, Lock } from "lucide-react";
import type { Locale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { freeMockId } from "@/domain/mockAccess";
import { examHomePath, mockPath, type MockTarget } from "@/domain/mockExam";
import { Link } from "@/i18n/navigation";
import { loadMockExam } from "@/server/mockContent";
import { MockExamRunner } from "./MockExamRunner";
import { MockResumeBlocked } from "./MockResumeBlocked";

export async function MockExamScreen({ locale, target }: { locale: Locale; target: MockTarget }) {
  const loaded = await loadMockExam(target.mockId);
  if (loaded.kind === "notFound") notFound();
  if (loaded.kind === "unavailable") return <MockResumeBlocked target={target} reason="unavailable" />;

  const exitHref = examHomePath(target);
  const practiceT = await getTranslations({ locale, namespace: "practice" });

  if (loaded.kind === "locked") {
    const t = await getTranslations({ locale, namespace: "mock" });
    const sampleId = freeMockId(target.mockId);
    return (
      <EmptyState
        scene="body-normal"
        title={t("lockedTitle")}
        body={target.exam === "toeic" ? t("toeic.lockedBody") : t("lockedBody")}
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
                href={mockPath({ ...target, mockId: sampleId })}
                className="pressable inline-flex h-12 items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card)] px-5 font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                {t("tryFreeMock", { id: sampleId.toUpperCase() })}
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
              {!loaded.signedIn && (
                <Link
                  href={`/login?next=/${locale}${mockPath(target)}`}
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
      <MockExamRunner target={loaded.target} access={loaded.access} paper={loaded.paper} />
    </div>
  );
}
