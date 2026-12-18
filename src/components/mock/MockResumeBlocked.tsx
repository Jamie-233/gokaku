"use client";

import { LogIn, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { examHomePath, mockPath, type MockTarget } from "@/domain/mockExam";
import { Link } from "@/i18n/navigation";

export type MockResumeBlock = "signIn" | "unavailable";

type MockResumeBlockedProps = {
  target: MockTarget;
  reason: MockResumeBlock;
  onDiscard?: () => void;
};

export function MockResumeBlocked({ target, reason, onDiscard }: MockResumeBlockedProps) {
  const t = useTranslations("mock.resume");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const primary = "pressable pop inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-bold text-white";
  const secondary = "pressable inline-flex min-h-12 items-center px-3 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]";

  return (
    <EmptyState
      scene="body-normal"
      title={t(`${reason}Title`)}
      body={t(`${reason}Body`)}
      action={
        <div className="mt-2 flex flex-col items-center gap-2">
          {reason === "signIn" && (
            <Link href={`/login?next=/${locale}${mockPath(target)}`} className={primary}>
              <LogIn className="size-4" aria-hidden />
              {t("signIn")}
            </Link>
          )}
          <button type="button" onClick={() => window.location.reload()} className={reason === "signIn" ? secondary : primary}>
            {reason === "unavailable" && <RotateCcw className="size-4" aria-hidden />}
            {t("retry")}
          </button>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onDiscard && (
              <button type="button" onClick={() => (confirming ? onDiscard() : setConfirming(true))} className={secondary}>
                {t(confirming ? "discardConfirm" : "discard")}
              </button>
            )}
            <Link href={examHomePath(target)} className={secondary}>
              {practiceT("close")}
            </Link>
          </div>
        </div>
      }
    />
  );
}
