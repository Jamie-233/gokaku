"use client";

import { ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { endEntitlement, restoreEntitlement, type AccessRefusal } from "@/admin/accessActions";
import { formatJst, type ActiveEntitlement } from "@/admin/view";

export type AccessAccount = { id: string; label: string; entitlements: readonly ActiveEntitlement[] };

type AccessSummary = { account: string; scope: string; expiresAt: string | null };

type EndedNotice = AccessSummary & { action: "end"; restoreToken: string };

export type AccessNoticeContent = EndedNotice | (AccessSummary & { action: "restore" });

const RESTORE_PANEL = "restore";

const buttonClass = "pressable inline-flex h-12 items-center justify-center rounded-xl px-5 text-sm font-bold whitespace-nowrap disabled:opacity-50";

const secondaryClass = `${buttonClass} border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]`;

function useEndDate(): (expiresAt: string | null) => string {
  const t = useTranslations("admin.users.endAccess");
  return (expiresAt) => formatJst(expiresAt) ?? t("permanent");
}

type AccessConfirmationProps = {
  action: AccessNoticeContent["action"];
  access: AccessSummary;
  subscription?: boolean;
  pending: boolean;
  refusal: AccessRefusal | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function AccessConfirmation({ action, access, subscription = false, pending, refusal, onConfirm, onCancel }: AccessConfirmationProps) {
  const t = useTranslations("admin.users.endAccess");
  const endDate = useEndDate();
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const refusalRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    if (refusal) refusalRef.current?.focus();
  }, [refusal]);

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-access`}
      className="flex flex-col gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3"
    >
      <p id={`${id}-title`} className="text-sm font-bold">{t(`${action}.title`)}</p>
      <dl id={`${id}-access`} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-[var(--text-muted)]">{t("account")}</dt>
        <dd className="font-semibold break-all">{access.account}</dd>
        <dt className="text-[var(--text-muted)]">{t("scope")}</dt>
        <dd className="font-mono font-semibold break-all">{access.scope}</dd>
        <dt className="text-[var(--text-muted)]">{t(`${action}.date`)}</dt>
        <dd className="font-semibold tabular-nums">{endDate(access.expiresAt)}</dd>
      </dl>
      <p className="text-sm text-[var(--text-secondary)]">{t(subscription ? "end.subscriptionNote" : `${action}.note`)}</p>
      {refusal && (
        <p ref={refusalRef} tabIndex={-1} role="alert" className="text-sm font-bold text-[var(--text-danger)]">
          {refusal.reason === "changed" ? t("failure.changed", { date: endDate(refusal.expiresAt) }) : t(`failure.${refusal.reason}`)}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" disabled={pending} onClick={onConfirm} className={`${buttonClass} pop bg-brand-500 text-white`}>
          {t(pending ? `${action}.working` : `${action}.confirm`)}
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className={secondaryClass}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

type AccessNoticeProps = {
  notice: AccessNoticeContent;
  pending: boolean;
  restoring: boolean;
  onRestore: (trigger: HTMLButtonElement) => void;
};

export function AccessNotice({ notice, pending, restoring, onRestore }: AccessNoticeProps) {
  const t = useTranslations("admin.users.endAccess");
  const endDate = useEndDate();
  const messageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    messageRef.current?.focus();
  }, [notice]);

  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-[var(--surface-subtle)] p-3">
      <p ref={messageRef} tabIndex={-1} role="status" className="w-full text-sm font-semibold break-words">
        {t(`${notice.action}.done`, { account: notice.account, scope: notice.scope, date: endDate(notice.expiresAt) })}
      </p>
      {notice.action === "end" && (
        <button
          type="button"
          disabled={pending}
          aria-expanded={restoring}
          onClick={(event) => onRestore(event.currentTarget)}
          className={secondaryClass}
        >
          {t("restore.open")}
        </button>
      )}
    </div>
  );
}

export function UserAccessList({ accounts }: { accounts: readonly AccessAccount[] }) {
  const t = useTranslations("admin.users.endAccess");
  const endDate = useEndDate();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [openPanel, setOpenPanel] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<AccessRefusal | null>(null);
  const [notice, setNotice] = useState<AccessNoticeContent | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const toggle = (trigger: HTMLButtonElement, panel: string) => {
    triggerRef.current = trigger;
    setRefusal(null);
    setOpenPanel(openPanel === panel ? null : panel);
  };

  const cancel = () => {
    setRefusal(null);
    setOpenPanel(null);
    triggerRef.current?.focus();
  };

  const submit = (request: () => Promise<{ ok: true; notice: AccessNoticeContent } | AccessRefusal>) => {
    setRefusal(null);
    startTransition(async () => {
      const result = await request().catch((): AccessRefusal => ({ ok: false, reason: "failed" }));
      if (!result.ok) {
        setRefusal(result);
        return;
      }
      setOpenPanel(null);
      setNotice(result.notice);
      router.refresh();
    });
  };

  const end = (account: AccessAccount, { id, scope, expiresAt }: ActiveEntitlement) =>
    submit(async () => {
      const result = await endEntitlement({ id, userId: account.id, expiresAt });
      if (!result.ok) return result;
      return { ok: true, notice: { action: "end", account: account.label, scope, expiresAt, restoreToken: result.restoreToken } };
    });

  const restore = ({ account, scope, expiresAt, restoreToken }: EndedNotice) =>
    submit(async () => {
      const result = await restoreEntitlement(restoreToken);
      return result.ok ? { ok: true, notice: { action: "restore", account, scope, expiresAt } } : result;
    });

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2 text-sm font-bold">
        <ShieldOff className="size-4 text-brand-500" aria-hidden />
        <h2>{t("title")}</h2>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{t("intro")}</p>
      {notice && (
        <AccessNotice
          notice={notice}
          pending={pending}
          restoring={openPanel === RESTORE_PANEL}
          onRestore={(trigger) => toggle(trigger, RESTORE_PANEL)}
        />
      )}
      {notice?.action === "end" && openPanel === RESTORE_PANEL && (
        <AccessConfirmation action="restore" access={notice} pending={pending} refusal={refusal} onConfirm={() => restore(notice)} onCancel={cancel} />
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
                          {t(`source.${entry.source}`)} · {t("endsAt")} {endDate(entry.expiresAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={pending}
                        aria-expanded={openPanel === entry.id}
                        onClick={(event) => toggle(event.currentTarget, entry.id)}
                        className={secondaryClass}
                      >
                        {t("end.open")}
                      </button>
                    </div>
                    {openPanel === entry.id && (
                      <AccessConfirmation
                        action="end"
                        access={{ account: account.label, scope: entry.scope, expiresAt: entry.expiresAt }}
                        subscription={entry.source === "subscription"}
                        pending={pending}
                        refusal={refusal}
                        onConfirm={() => end(account, entry)}
                        onCancel={cancel}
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
