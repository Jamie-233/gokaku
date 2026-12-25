"use client";

import { ExternalLink, Link2, Send, Unlink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { disconnectYoutube, publishYoutubeNow, type YoutubeActionStatus } from "@/admin/youtubeActions";
import type { YoutubePost, YoutubeState } from "@/server/youtubeAccount";
import { YOUTUBE_OAUTH_PATH, type YoutubeOutcome } from "@/social/youtubeOauth";

const TERMS_URL = "https://www.youtube.com/t/terms";

const primaryClass =
  "pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white disabled:opacity-50";

const secondaryClass =
  "pressable inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 text-sm font-bold disabled:opacity-50";

function ConnectLink({ label }: { label: string }) {
  return (
    <a href={`${YOUTUBE_OAUTH_PATH}/connect`} className={primaryClass}>
      <Link2 className="size-4" aria-hidden />
      {label}
    </a>
  );
}

function PostRow({ post }: { post: YoutubePost }) {
  const t = useTranslations("admin.social.youtube");
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="tabular-nums text-[var(--text-muted)]">{post.date}</span>
      <span className="font-semibold">{t(`post.${post.status}`)}</span>
      {post.videoId && (
        <a
          href={`https://www.youtube.com/shorts/${post.videoId}`}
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
  );
}

export function YoutubeAccount({ state, outcome }: { state: YoutubeState; outcome: YoutubeOutcome | null }) {
  const t = useTranslations("admin.social.youtube");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<YoutubeActionStatus | null>(null);

  const run = (action: () => Promise<YoutubeActionStatus>) =>
    startTransition(async () => {
      setResult(null);
      const status = await action().catch(() => "unavailable" as const);
      setResult(status);
    });

  const message = result ? t(`result.${result}`) : outcome ? t(`outcome.${outcome}`) : null;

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
          <p className="mt-1 break-words">
            <code>YOUTUBE_CLIENT_ID</code> · <code>YOUTUBE_CLIENT_SECRET</code>
          </p>
        </div>
      )}

      {state.kind === "not_connected" && (
        <div className="flex flex-col items-start gap-2">
          <ConnectLink label={t("connect")} />
          <a href={TERMS_URL} target="_blank" rel="noreferrer" className="py-1 text-xs text-[var(--text-muted)] underline">
            {t("terms")}
          </a>
        </div>
      )}

      {state.kind === "connected" && (
        <>
          <p className="text-sm">
            {t("channel")}{" "}
            <a href={`https://www.youtube.com/channel/${state.channel.id}`} target="_blank" rel="noreferrer" className="font-bold underline">
              {state.channel.name}
            </a>
          </p>
          {state.needsReconnect && <p className="text-sm font-semibold">{t("reconnectNeeded")}</p>}
          <div className="flex flex-wrap gap-3">
            {state.needsReconnect ? (
              <ConnectLink label={t("reconnect")} />
            ) : (
              <button type="button" disabled={pending} onClick={() => run(publishYoutubeNow)} className={primaryClass}>
                <Send className="size-4" aria-hidden />
                {pending ? t("working") : t("publishNow")}
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => run(disconnectYoutube)} className={secondaryClass}>
              <Unlink className="size-4" aria-hidden />
              {t("disconnect")}
            </button>
          </div>
          {state.posts.length > 0 && (
            <ul className="flex flex-col gap-1">
              {state.posts.map((post) => (
                <PostRow key={post.date} post={post} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
