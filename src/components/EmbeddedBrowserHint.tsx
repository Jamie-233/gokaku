"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function EmbeddedBrowserHint() {
  const t = useTranslations("account.embedded");
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState<string | null>(null);

  async function copyLink() {
    const link = window.location.href;
    try {
      await navigator.clipboard.writeText(link);
      setManualLink(null);
      setCopied(true);
    } catch {
      setManualLink(link);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
      <p className="text-sm font-semibold text-[var(--text-primary)]">{t("hint")}</p>
      <p className="text-xs text-[var(--text-secondary)]">{t("stays")}</p>
      {manualLink ? (
        <input
          readOnly
          autoFocus
          value={manualLink}
          aria-label={t("copyLink")}
          onFocus={(event) => event.currentTarget.select()}
          className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-base text-[var(--text-primary)]"
        />
      ) : (
        <button
          type="button"
          onClick={copyLink}
          className="pressable flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)]"
        >
          <Copy className="size-4 shrink-0" aria-hidden />
          <span aria-live="polite">{t(copied ? "copied" : "copyLink")}</span>
        </button>
      )}
    </div>
  );
}
