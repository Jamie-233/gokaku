"use client";

import { ArrowRight, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

type AudioNoticeProps = {
  reason: "notSaved" | "failed";
  skip: { href: string } | { onSkip: () => void } | null;
};

const SKIP_CLASS =
  "pressable inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)]";

export function AudioNotice({ reason, skip }: AudioNoticeProps) {
  const t = useTranslations("practice.audioNotice");
  const label = (
    <>
      {t("skip")}
      <ArrowRight className="size-4" aria-hidden />
    </>
  );
  return (
    <div className="card flex flex-col gap-3 p-4">
      <div role="status" className="flex items-start gap-3">
        <VolumeX className="mt-0.5 size-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
        <div className="flex flex-col gap-1 text-sm leading-relaxed">
          <p className="font-bold text-[var(--text-primary)]">{t(reason)}</p>
          {skip && <p className="text-[var(--text-secondary)]">{t("skipNote")}</p>}
        </div>
      </div>
      {skip &&
        ("href" in skip ? (
          <Link href={skip.href} className={SKIP_CLASS}>
            {label}
          </Link>
        ) : (
          <button type="button" onClick={skip.onSkip} className={SKIP_CLASS}>
            {label}
          </button>
        ))}
    </div>
  );
}
