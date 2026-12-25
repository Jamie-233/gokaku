"use client";

import { ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { endEntitlement, type EndEntitlementFailure, type EndEntitlementResult } from "@/admin/accessActions";
import type { EntitlementSource } from "@/admin/view";

export type AccessEntry = { id: string; scope: string; source: EntitlementSource; endsAt: string | null };

export type AccessAccount = { id: string; label: string; entitlements: readonly AccessEntry[] };

type EndedAccess = { account: string; scope: string };

const buttonClass = "pressable inline-flex h-12 items-center justify-center rounded-xl px-5 text-sm font-bold whitespace-nowrap disabled:opacity-50";

const secondaryClass = `${buttonClass} border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]`;

type EndConfirmationProps = {
  account: string;
  entry: AccessEntry;
  pending: boolean;
  failure: EndEntitlementFailure | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function EndConfirmation({ account, entry, pending, failure, onConfirm, onCancel }: EndConfirmationProps) {
  const t = useTranslations("admin.users.endAccess");
  const titleId = `end-access-${entry.id}`;

  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3">
      <p id={titleId} className="text-sm font-bold">{t("confirmTitle")}</p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-[var(--text-muted)]">{t("account")}</dt>
        <dd className="font-semibold break-all">{account}</dd>
        <dt className="text-[var(--text-muted)]">{t("scope")}</dt>
        <dd className="font-mono font-semibold break-all">{entry.scope}</dd>
        <dt className="text-[var(--text-muted)]">{t("endsAt")}</dt>
        <dd className="font-semibold tabular-nums">{entry.endsAt ?? t("permanent")}</dd>
      </dl>
      <p className="text-sm text-[var(--text-secondary)]">{t(entry.source === "subscription" ? "subscriptionNote" : "confirmNote")}</p>
      {failure && (
        <p role="alert" className="text-sm font-bold text-[var(--text-danger)]">
          {t(`failure.${failure}`)}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" disabled={pending} onClick={onConfirm} className={`${buttonClass} pop bg-brand-500 text-white`}>
          {pending ? t("working") : t("confirm")}
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className={secondaryClass}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

export function UserAccessList({ accounts }: { accounts: readonly AccessAccount[] }) {
  const t = useTranslations("admin.users.endAccess");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [failure, setFailure] = useState<EndEntitlementFailure | null>(null);
  const [ended, setEnded] = useState<EndedAccess | null>(null);
  const endedRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (ended) endedRef.current?.focus();
  }, [ended]);

  const show = (id: string | null) => {
    setEnded(null);
    setFailure(null);
    setOpenId(id);
  };

  const end = (account: AccessAccount, entry: AccessEntry) =>
    startTransition(async () => {
      setFailure(null);
      const result = await endEntitlement(entry.id).catch((): EndEntitlementResult => ({ ok: false, reason: "failed" }));
      if (!result.ok) {
        setFailure(result.reason);
        return;
      }
      setOpenId(null);
      setEnded({ account: account.label, scope: entry.scope });
      router.refresh();
    });

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2 text-sm font-bold">
        <ShieldOff className="size-4 text-brand-500" aria-hidden />
        <h2>{t("title")}</h2>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{t("intro")}</p>
      {ended && (
        <p ref={endedRef} tabIndex={-1} role="status" className="rounded-xl bg-[var(--surface-subtle)] p-3 text-sm font-semibold break-all">
          {t("done", ended)}
        </p>
      )}
      {accounts.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col">
          {accounts.map((account) => (
            <li key={account.id} className="flex flex-col gap-2 border-t border-[var(--border-nav)] py-3">
              <p className="text-sm font-semibold break-all">{account.label}</p>
              <ul className="flex flex-col gap-3">
                {account.entitlements.map((entry) => (
                  <li key={entry.id} className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 text-sm">
                        <p className="font-mono break-all">{entry.scope}</p>
                        <p className="text-[var(--text-muted)] tabular-nums">
                          {t(`source.${entry.source}`)} · {t("endsAt")} {entry.endsAt ?? t("permanent")}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={pending}
                        aria-expanded={openId === entry.id}
                        onClick={() => show(openId === entry.id ? null : entry.id)}
                        className={secondaryClass}
                      >
                        {t("open")}
                      </button>
                    </div>
                    {openId === entry.id && (
                      <EndConfirmation
                        account={account.label}
                        entry={entry}
                        pending={pending}
                        failure={failure}
                        onConfirm={() => end(account, entry)}
                        onCancel={() => show(null)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
