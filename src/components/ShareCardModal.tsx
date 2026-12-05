"use client";

import { Download, Share2, X } from "lucide-react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { buildScoreCardSvg, type ShareCardData } from "@/practice/shareCard";

async function svgToPngBlob(svg: string): Promise<Blob | null> {
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.width = 1200;
    img.height = 630;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("svg render failed"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 1200, 630);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ShareCardButton({ data, filename }: { data: ShareCardData; filename: string }) {
  const t = useTranslations("shareCard");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const svg = useMemo(() => buildScoreCardSvg(data), [data]);
  const dataUri = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg]);

  const downloadPng = async () => {
    setBusy(true);
    try {
      const blob = await svgToPngBlob(svg);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  };

  const shareImage = async () => {
    setBusy(true);
    try {
      const blob = await svgToPngBlob(svg);
      if (blob && typeof navigator !== "undefined" && navigator.share) {
        const file = new File([blob], `${filename}.png`, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: data.headline, text: `${data.headline} · ${data.scoreText} — gokaku.me` }).catch(() => undefined);
          return;
        }
        await navigator.share({ title: data.headline, text: `${data.headline} · ${data.scoreText}`, url: window.location.origin }).catch(() => undefined);
        return;
      }
      await downloadPng();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pressable pop inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-card)] px-5 font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
      >
        <Share2 className="size-4" aria-hidden />
        {t("button")}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("title")}
          className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <div className="card flex w-full max-w-2xl flex-col gap-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">{t("title")}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                className="pressable grid size-9 place-items-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="aspect-[1200/630] w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#faf8f4]">
              <NextImage src={dataUri} alt={t("title")} width={1200} height={630} unoptimized className="size-full object-contain" />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void downloadPng()}
                className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-50"
              >
                <Download className="size-4" aria-hidden />
                {t("downloadPng")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void shareImage()}
                className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--surface-card)] font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
              >
                <Share2 className="size-4" aria-hidden />
                {t("share")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
