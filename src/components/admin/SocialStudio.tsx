"use client";

import { Check, Copy, Download } from "lucide-react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  buildInstagramCaption,
  buildInstagramSlideSvg,
  buildYouTubeShortsScript,
  buildYouTubeSrt,
  stripMarkupPlain,
  type SlideKind,
  type SocialQuestion,
} from "@/admin/social";
import { LANGUAGES, LANGUAGE_CODES, type LanguageCode } from "@/i18n/languages";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadSvgAsPng(svgText: string, filename: string) {
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.width = 1080;
    img.height = 1350;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("failed to render svg"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, 1080, 1350);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (pngBlob) triggerDownload(pngBlob, filename);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const SLIDES: { kind: SlideKind; key: "slideQuestion" | "slideAnswer" | "slideCta" }[] = [
  { kind: "question", key: "slideQuestion" },
  { kind: "answer", key: "slideAnswer" },
  { kind: "cta", key: "slideCta" },
];

export function SocialStudio({ questions }: { questions: readonly SocialQuestion[] }) {
  const t = useTranslations("admin.social");
  const [selectedId, setSelectedId] = useState(questions[0]?.id ?? "");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const question = useMemo(
    () => questions.find((item) => item.id === selectedId) ?? questions[0] ?? null,
    [questions, selectedId],
  );

  if (!question) {
    return <p className="card p-5 text-[var(--text-muted)]">{t("empty")}</p>;
  }

  const caption = buildInstagramCaption(question, language);
  const script = buildYouTubeShortsScript(question, language);
  const srt = buildYouTubeSrt(question, language);

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const selectClass = "h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold";

  return (
    <div className="flex flex-col gap-6">
      <div className="card grid gap-4 p-5 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-xs font-bold text-[var(--text-muted)]">{t("selectQuestion")}</span>
          <select value={question.id} onChange={(e) => setSelectedId(e.target.value)} className={selectClass}>
            {questions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} · {stripMarkupPlain(item.stem).slice(0, 40)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold text-[var(--text-muted)]">{t("targetLanguage")}</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageCode)} className={selectClass}>
            {LANGUAGE_CODES.map((code) => (
              <option key={code} value={code}>
                {LANGUAGES[code].nativeName} ({code})
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">{t("igCarousel")}</h2>
          <button
            type="button"
            onClick={() => void copy("caption", caption)}
            className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold"
          >
            {copiedKey === "caption" ? <Check className="size-3.5 text-success-500" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copiedKey === "caption" ? t("copied") : t("copyCaption")}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {SLIDES.map(({ kind, key }) => {
            const svg = buildInstagramSlideSvg(question, kind, language);
            const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            const baseName = `${question.id}-${language}-${kind}`;
            return (
              <div key={kind} className="card flex flex-col gap-3 p-3">
                <p className="text-xs font-bold text-[var(--text-muted)]">{t(key)}</p>
                <div className="aspect-[4/5] w-full overflow-hidden rounded-xl border border-[var(--border-nav)] bg-[#faf8f4]">
                  <NextImage src={dataUri} alt={t(key)} width={1080} height={1350} unoptimized className="size-full object-contain" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadSvgAsPng(svg, `${baseName}.png`)}
                    className="pressable pop inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-500 text-xs font-bold text-white"
                  >
                    <Download className="size-3.5" aria-hidden />
                    {t("downloadPng")}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDownload(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${baseName}.svg`)}
                    className="pressable inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-xs font-bold"
                  >
                    <Download className="size-3.5" aria-hidden />
                    {t("downloadSvg")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <pre className="card overflow-x-auto p-4 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
          {caption}
        </pre>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold">{t("ytShorts")}</h2>
            <button
              type="button"
              onClick={() => void copy("script", script)}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-bold"
            >
              {copiedKey === "script" ? <Check className="size-3.5 text-success-500" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {copiedKey === "script" ? t("copied") : t("copyScript")}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl bg-[var(--surface-subtle)] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
            {script}
          </pre>
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold">{t("ytSrt")}</h2>
            <button
              type="button"
              onClick={() => triggerDownload(new Blob([srt], { type: "text/plain;charset=utf-8" }), `${question.id}-${language}.srt`)}
              className="pressable pop inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-bold text-white"
            >
              <Download className="size-3.5" aria-hidden />
              {t("downloadSrt")}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl bg-[var(--surface-subtle)] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
            {srt}
          </pre>
        </section>
      </div>
    </div>
  );
}
