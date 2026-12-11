"use client";

import { Download, Loader2, Trash2, TriangleAlert, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  TTS_DEFAULT_RATE,
  TTS_LANGUAGES,
  TTS_MAX_CHARS,
  TTS_SPEED_OPTIONS,
  sanitizeFilename,
  voicesFor,
  type TtsGender,
  type TtsLanguage,
  type TtsVoice,
} from "@/audio/tts";

type GeneratedClip = {
  id: string;
  url: string;
  filename: string;
  voiceId: string;
  voiceName: string;
  gender: TtsGender;
  speakingRate: number;
  text: string;
  sizeBytes: number;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
}

function buildDownloadName(customName: string, voiceName: string): string {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return sanitizeFilename(customName, `${voiceName.toLowerCase()}-${stamp}`);
}

let clipCounter = 0;

function createClipId(): string {
  clipCounter += 1;
  return `clip-${clipCounter}`;
}

export function TtsStudio({ configured }: { configured: boolean }) {
  const t = useTranslations("admin.tts");
  const [language, setLanguage] = useState<TtsLanguage>("ja-JP");
  const [gender, setGender] = useState<TtsGender>("female");
  const genderVoices = voicesFor(language, gender);
  const [voiceId, setVoiceId] = useState<string>(genderVoices[0].id);
  const [speakingRate, setSpeakingRate] = useState<number>(TTS_DEFAULT_RATE);
  const [filename, setFilename] = useState<string>("");
  const [text, setText] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedClip[]>([]);
  const clipsRef = useRef<GeneratedClip[]>([]);

  useEffect(() => {
    clipsRef.current = clips;
  }, [clips]);

  useEffect(() => {
    return () => {
      for (const clip of clipsRef.current) URL.revokeObjectURL(clip.url);
    };
  }, []);

  const selectedVoice: TtsVoice = genderVoices.find((voice) => voice.id === voiceId) ?? genderVoices[0];

  function handleGenderChange(next: TtsGender) {
    setGender(next);
    setVoiceId(voicesFor(language, next)[0].id);
  }

  function handleLanguageChange(next: TtsLanguage) {
    setLanguage(next);
    setVoiceId(voicesFor(next, gender)[0].id);
  }

  function removeClip(id: string) {
    setClips((prev) => {
      const target = prev.find((clip) => clip.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((clip) => clip.id !== id);
    });
  }

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setError(t("errors.emptyText"));
      return;
    }
    if (trimmed.length > TTS_MAX_CHARS) {
      setError(t("errors.textTooLong", { max: TTS_MAX_CHARS }));
      return;
    }

    setLoading(true);
    try {
      const downloadName = buildDownloadName(filename, selectedVoice.name);
      const response = await fetch("/api/admin/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          voiceId: selectedVoice.id,
          speakingRate,
          filename: downloadName,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        if (data?.error === "missing_api_key") setError(t("errors.missingApiKey"));
        else if (data?.error === "empty_text") setError(t("errors.emptyText"));
        else if (data?.error === "text_too_long") setError(t("errors.textTooLong", { max: TTS_MAX_CHARS }));
        else setError(t("errors.failed"));
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const nextClip: GeneratedClip = {
        id: createClipId(),
        url,
        filename: downloadName,
        voiceId: selectedVoice.id,
        voiceName: selectedVoice.name,
        gender: selectedVoice.gender,
        speakingRate,
        text: trimmed,
        sizeBytes: blob.size,
      };
      setClips((prev) => [nextClip, ...prev]);
    } catch {
      setError(t("errors.failed"));
    } finally {
      setLoading(false);
    }
  }

  const latestClip = clips[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      {!configured && (
        <div className="card flex items-start gap-3 border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden />
          <p className="font-medium text-[var(--text-primary)]">{t("notConfigured")}</p>
        </div>
      )}

      <form onSubmit={handleGenerate} className="card flex flex-col gap-5 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">{t("genderLabel")}</span>
            <div className="grid grid-cols-2 gap-2">
              {(["female", "male"] as const).map((option) => {
                const active = gender === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleGenderChange(option)}
                    className={`pressable rounded-xl border px-4 py-2.5 text-sm font-bold ${
                      active
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
                    }`}
                  >
                    {t(`gender.${option}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">{t("speedLabel")}</span>
            <div className="flex flex-wrap gap-2">
              {TTS_SPEED_OPTIONS.map((rate) => {
                const active = speakingRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setSpeakingRate(rate)}
                    className={`pressable rounded-xl border px-3 py-2 text-sm font-bold tabular-nums ${
                      active
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
                    }`}
                  >
                    {rate}x
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-bold text-[var(--text-primary)]">{t("languageLabel")}</span>
          <select
            value={language}
            onChange={(event) => handleLanguageChange(event.target.value as TtsLanguage)}
            className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold"
          >
            {TTS_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {t(`languages.${code}`)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-bold text-[var(--text-primary)]">{t("voiceLabel")}</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {genderVoices.map((voice) => {
              const active = selectedVoice.id === voice.id;
              return (
                <button
                  key={voice.id}
                  type="button"
                  onClick={() => setVoiceId(voice.id)}
                  className={`pressable flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start ${
                    active
                      ? "border-brand-500 bg-brand-500/15 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="text-sm font-extrabold text-[var(--text-primary)]">{voice.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {voice.presetRole ? t(`presetRole.${voice.presetRole}`) : "Chirp 3 HD"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="font-mono text-xs text-[var(--text-muted)]">{selectedVoice.id}</p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tts-text" className="text-sm font-bold text-[var(--text-primary)]">
              {t("textLabel")}
            </label>
            <span className="text-xs tabular-nums text-[var(--text-muted)]">
              {text.trim().length} / {TTS_MAX_CHARS}
            </span>
          </div>
          <textarea
            id="tts-text"
            lang="ja"
            rows={5}
            value={text}
            maxLength={TTS_MAX_CHARS + 200}
            onChange={(event) => setText(event.target.value)}
            placeholder={t("textPlaceholder")}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="tts-filename" className="text-sm font-bold text-[var(--text-primary)]">
            {t("filenameLabel")}
          </label>
          <input
            id="tts-filename"
            type="text"
            value={filename}
            onChange={(event) => setFilename(event.target.value)}
            placeholder={t("filenamePlaceholder")}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-brand-500 focus:outline-none md:max-w-sm"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || !configured}
            className="pressable inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-3 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
            {loading ? t("generating") : t("generate")}
          </button>
          {text.length > 0 && (
            <button
              type="button"
              onClick={() => setText("")}
              className="pressable rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-sm font-semibold text-[var(--text-secondary)]"
            >
              {t("clear")}
            </button>
          )}
        </div>
      </form>

      {latestClip && (
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold">{t("resultTitle")}</h2>
              <p className="text-xs text-[var(--text-muted)]">
                {latestClip.voiceName} · {t(`gender.${latestClip.gender}`)} · {latestClip.speakingRate}x · {formatBytes(latestClip.sizeBytes)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => triggerDownload(latestClip.url, latestClip.filename)}
              className="pressable inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-extrabold text-white"
            >
              <Download className="size-4" aria-hidden />
              {t("download")}
            </button>
          </div>
          <audio key={latestClip.id} controls src={latestClip.url} className="w-full" />
        </section>
      )}

      {clips.length > 1 && (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-extrabold">{t("historyTitle")}</h2>
          <div className="flex flex-col divide-y divide-[var(--border-nav)]">
            {clips.map((clip) => (
              <div key={clip.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)]">{clip.filename}</p>
                    <p lang="ja" className="truncate text-xs text-[var(--text-secondary)]">
                      {clip.text}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {clip.voiceName} · {t(`gender.${clip.gender}`)} · {clip.speakingRate}x · {formatBytes(clip.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => triggerDownload(clip.url, clip.filename)}
                      className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                    >
                      <Download className="size-3.5" aria-hidden />
                      {t("download")}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeClip(clip.id)}
                      aria-label={t("remove")}
                      className="pressable rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
                <audio controls src={clip.url} className="w-full" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
