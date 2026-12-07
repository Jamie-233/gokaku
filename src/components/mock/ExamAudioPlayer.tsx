"use client";

import { CheckCircle2, Headphones, Play, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { OnceAudioProgress } from "@/practice/mockDraft";

type ExamAudioPlayerProps = {
  audioId: string;
  progress: OnceAudioProgress | undefined;
  onProgress: (progress: OnceAudioProgress) => void;
};

export function ExamAudioPlayer({ audioId, progress, onProgress }: ExamAudioPlayerProps) {
  const t = useTranslations("mock.examAudio");
  const audioT = useTranslations("audio");
  const audioRef = useRef<HTMLAudioElement>(null);
  const onProgressRef = useRef(onProgress);
  const [unavailable, setUnavailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [fraction, setFraction] = useState(0);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  const start = () => {
    const resumeAt = typeof progress === "number" ? progress : 0;
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = resumeAt;
    void audio.play().catch(() => setUnavailable(true));
  };

  if (unavailable) {
    return (
      <div className="card flex items-center gap-3 p-4 text-[var(--text-muted)]">
        <VolumeX className="size-5" aria-hidden />
        <span className="text-sm">{audioT("unavailable")}</span>
      </div>
    );
  }

  const done = progress === "done";
  const label = done ? t("played") : playing ? t("playing") : progress === undefined ? t("play") : t("resume");

  return (
    <div className="card flex items-center gap-3 p-3">
      <audio
        ref={audioRef}
        src={`/api/audio/${audioId}`}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          if (audio.duration > 0) setFraction(audio.currentTime / audio.duration);
          onProgressRef.current(Math.floor(audio.currentTime));
        }}
        onEnded={() => {
          setPlaying(false);
          setFraction(1);
          onProgressRef.current("done");
        }}
        onError={() => setUnavailable(true)}
      />
      <button
        type="button"
        onClick={start}
        disabled={done || playing}
        aria-label={label}
        className="pressable pop grid size-14 shrink-0 place-items-center rounded-full bg-brand-500 text-white disabled:opacity-60"
      >
        {done ? (
          <CheckCircle2 className="size-6" aria-hidden />
        ) : playing ? (
          <Headphones className="size-6 animate-pulse" aria-hidden />
        ) : (
          <Play className="ms-0.5 size-6" aria-hidden />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-sm font-bold">{label}</span>
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((done ? 1 : fraction) * 100)}
          className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]"
        >
          <div className="h-full bg-brand-500 transition-[width]" style={{ width: `${(done ? 1 : fraction) * 100}%` }} />
        </div>
        <span className="text-xs text-[var(--text-muted)]">{t("onceNote")}</span>
      </div>
    </div>
  );
}
