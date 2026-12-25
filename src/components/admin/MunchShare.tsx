"use client";

import { Check, Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LANGUAGES } from "@/i18n/languages";
import type { MunchVideo } from "@/server/munchVideos";
import type { MunchPlatform, MunchPost } from "@/social/munch/caption";
import { parseMunchEdition } from "@/social/munch/editions";
import { postText, publishPage } from "@/social/munch/publish";

const PLATFORM_NAMES: Readonly<Record<Exclude<MunchPlatform, "xiaohongshu">, string>> = {
  youtube: "YouTube Shorts",
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  facebook: "Facebook",
};

type LoadedVideo = { file: File; url: string };

function canShareFile(file: File): boolean {
  return window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] }) === true;
}

function saveFile({ file, url }: LoadedVideo) {
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
}

function VideoCard({ video, onRetry }: { video: MunchVideo; onRetry: () => void }) {
  const t = useTranslations("admin.social.share");
  const [loaded, setLoaded] = useState<LoadedVideo | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<MunchPlatform | null>(null);
  const { date, edition, questionId } = video;

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    const load = async () => {
      const response = await fetch(`/api/admin/social/video?${new URLSearchParams({ date, edition })}`, { signal: controller.signal });
      if (!response.ok) throw new Error("video request failed");
      const file = new File([await response.blob()], `${edition}-${questionId}.mp4`, { type: "video/mp4" });
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(file);
      setLoaded({ file, url });
    };
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [date, edition, questionId]);

  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold">{t("failed")}</p>
        <button type="button" onClick={onRetry} className="pressable h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold">
          {t("retry")}
        </button>
      </div>
    );
  }

  if (!loaded) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-muted)]" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("loading")}
      </p>
    );
  }

  const publish = async (post: MunchPost) => {
    const text = postText(post);
    const copying = navigator.clipboard.writeText(text).then(
      () => setCopied(post.platform),
      () => undefined,
    );
    if (canShareFile(loaded.file)) {
      await navigator.share({ files: [loaded.file], text }).catch(() => undefined);
      return;
    }
    await copying;
    saveFile(loaded);
    window.open(publishPage(post), "_blank", "noopener");
  };

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,14rem)_1fr]">
      <video src={loaded.url} controls playsInline className="mx-auto aspect-[9/16] w-full max-w-56 rounded-2xl border border-[var(--border-subtle)]" />
      <ul className="flex flex-col gap-3">
        {video.posts.map((post) => {
          const platform = post.platform === "xiaohongshu" ? t("xiaohongshu") : PLATFORM_NAMES[post.platform];
          return (
            <li key={post.platform} className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => void publish(post)}
                className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white"
              >
                {copied === post.platform ? <Check className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
                {t("publishTo", { platform })}
              </button>
              {copied === post.platform && (
                <p className="text-xs font-semibold text-[var(--text-secondary)]" role="status">
                  {t("copied")}
                </p>
              )}
              <details className="text-xs text-[var(--text-secondary)]">
                <summary className="cursor-pointer py-1 font-bold">{t("preview")}</summary>
                <pre className="overflow-x-auto rounded-xl bg-[var(--surface-subtle)] p-3 font-sans leading-relaxed break-words whitespace-pre-wrap">{postText(post)}</pre>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MunchShare({ videos }: { videos: readonly MunchVideo[] }) {
  const t = useTranslations("admin.social.share");
  const [date, setDate] = useState(videos[0]?.date ?? "");
  const [editionId, setEditionId] = useState("en");
  const [attempt, setAttempt] = useState(0);
  const dates = [...new Set(videos.map((video) => video.date))];
  const ofDay = videos.filter((video) => video.date === date);
  const video = ofDay.find((item) => item.edition === editionId) ?? ofDay[0];

  const editionName = (id: string) => {
    const edition = parseMunchEdition(id);
    return edition?.showsDomain ? LANGUAGES[edition.language].nativeName : t("plain");
  };

  const selectClass = "h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold";

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-lg font-extrabold">{t("title")}</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("intro")}</p>
      </div>
      {video ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("edition")}</span>
              <select value={video.edition} onChange={(event) => setEditionId(event.target.value)} className={selectClass}>
                {ofDay.map((item) => (
                  <option key={item.edition} value={item.edition}>
                    {editionName(item.edition)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("date")}</span>
              <select value={date} onChange={(event) => setDate(event.target.value)} className={selectClass}>
                {dates.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <VideoCard key={`${video.date}-${video.edition}-${attempt}`} video={video} onRetry={() => setAttempt((count) => count + 1)} />
        </>
      ) : (
        <p className="text-sm text-[var(--text-muted)]">{t("empty")}</p>
      )}
    </section>
  );
}
