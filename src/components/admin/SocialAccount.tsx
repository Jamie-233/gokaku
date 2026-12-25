"use client";

import { ExternalLink, Link2, Send, Unlink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { AccountProfile, SocialAccountState, SocialPlatform } from "@/server/socialAccounts";
import type { AccountActionStatus } from "@/server/socialPublish";

const primaryClass =
  "pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white disabled:opacity-50";

const secondaryClass =
  "pressable inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 text-sm font-bold disabled:opacity-50";

type SocialAccountProps = {
  platform: SocialPlatform;
  state: SocialAccountState;
  notice: string | null;
  variables: readonly string[];
  connectUrl: string;
  termsUrl?: string;
  profileUrl: (profile: AccountProfile) => string;
  postUrl: (profile: AccountProfile, externalId: string) => string;
  publish: () => Promise<AccountActionStatus>;
  disconnect: () => Promise<AccountActionStatus>;
};

function ConnectLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className={primaryClass}>
      <Link2 className="size-4" aria-hidden />
      {label}
    </a>
  );
}

export function SocialAccount({
  platform,
  state,
  notice,
  variables,
  connectUrl,
  termsUrl,
  profileUrl,
  postUrl,
  publish,
  disconnect,
}: SocialAccountProps) {
  const t = useTranslations(`admin.social.${platform}`);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AccountActionStatus | null>(null);

  const run = (action: () => Promise<AccountActionStatus>) =>
    startTransition(async () => {
      setResult(null);
      const status = await action().catch(() => "unavailable" as const);
      setResult(status);
    });

  const message = result ? t(`result.${result}`) : notice;

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-lg font-extrabold">{t("title")}</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("intro")}</p>
      </div>

      {message && (
        <p role="status" className="rounded-xl bg-[var(--surface-subtle)] p-3 text-sm font-semibold">
          {message}
        </p>
      )}

      {state.kind === "unavailable" && <p className="text-sm font-semibold">{t("unavailable")}</p>}

      {state.kind === "not_configured" && (
        <div className="text-sm text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">{t("notConfigured")}</p>
          <ul className="mt-1 flex flex-col gap-1 break-words">
            {variables.map((variable) => (
              <li key={variable}>
                <code>{variable}</code>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.kind === "not_connected" && (
        <div className="flex flex-col items-start gap-2">
          <ConnectLink href={connectUrl} label={t("connect")} />
          {termsUrl && (
            <a href={termsUrl} target="_blank" rel="noreferrer" className="py-1 text-xs text-[var(--text-muted)] underline">
              {t("terms")}
            </a>
          )}
        </div>
      )}

      {state.kind === "connected" && (
        <>
          <p className="text-sm">
            {t("channel")}{" "}
            <a href={profileUrl(state.profile)} target="_blank" rel="noreferrer" className="font-bold underline">
              {state.profile.name}
            </a>
          </p>
          {state.needsReconnect && <p className="text-sm font-semibold">{t("reconnectNeeded")}</p>}
          <div className="flex flex-wrap gap-3">
            {state.needsReconnect ? (
              <ConnectLink href={connectUrl} label={t("reconnect")} />
            ) : (
              <button type="button" disabled={pending} onClick={() => run(publish)} className={primaryClass}>
                <Send className="size-4" aria-hidden />
                {pending ? t("working") : t("publishNow")}
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => run(disconnect)} className={secondaryClass}>
              <Unlink className="size-4" aria-hidden />
              {t("disconnect")}
            </button>
          </div>
          {state.posts.length > 0 && (
            <ul className="flex flex-col gap-1">
              {state.posts.map((post) => (
                <li key={post.date} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="tabular-nums text-[var(--text-muted)]">{post.date}</span>
                  <span className="font-semibold">{t(`post.${post.status}`)}</span>
                  {post.externalId && (
                    <a
                      href={postUrl(state.profile, post.externalId)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 py-2 font-bold text-[var(--highlight-text)] underline"
                    >
                      {t("open")}
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  )}
                  {post.status === "failed" && post.reason && <code className="text-xs text-[var(--text-muted)]">{post.reason}</code>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
