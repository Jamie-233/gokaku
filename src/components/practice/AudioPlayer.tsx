"use client";

import { Pause, Play, RotateCcw, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PlaybackRateButton } from "@/components/audio/PlaybackRateButton";
import { usePlaybackRate } from "@/components/audio/usePlaybackRate";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

type AudioPlayerProps = { audioId: string; variant?: "practice" | "reading"; fallback?: ReactNode };

export function AudioPlayer({ audioId, variant = "practice", fallback }: AudioPlayerProps) {
  const t = useTranslations("audio");
  const audioRef = useRef<HTMLAudioElement>(null);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate] = usePlaybackRate();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const resetTimer = window.setTimeout(() => {
      setPlaying(false);
      setCurrent(0);
      setDuration(0);
      setUnavailable(false);
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [audioId]);

  const applyRate = useCallback(
    (audio: HTMLAudioElement | null) => {
      if (!audio) return;
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    },
    [rate],
  );

  useEffect(() => {
    applyRate(audioRef.current);
  }, [applyRate]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setUnavailable(true));
    else audio.pause();
  };

  const replay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    void audio.play().catch(() => setUnavailable(true));
  };

  if (unavailable) {
    if (variant === "reading") return null;
    if (fallback) return fallback;
    return (
      <div className="card flex items-center gap-3 p-4 text-[var(--text-muted)]">
        <VolumeX className="size-5" aria-hidden />
        <span className="text-sm">{t("unavailable")}</span>
      </div>
    );
  }

  return (
    <div className={`card items-center gap-3 p-3 ${variant === "reading" && duration === 0 ? "hidden" : "flex"}`}>
      <audio
        key={audioId}
        ref={audioRef}
        src={`/api/audio/${audioId}`}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          applyRate(event.currentTarget);
          setDuration(event.currentTarget.duration);
        }}
        onError={() => setUnavailable(true)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? t("pause") : t("play")}
        title={playing ? t("pause") : t("play")}
        className="pressable pop grid size-14 shrink-0 place-items-center rounded-full bg-brand-500 text-white"
      >
        {playing ? <Pause className="size-6" aria-hidden /> : <Play className="ms-0.5 size-6" aria-hidden />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={current}
          aria-label={t("seek")}
          onChange={(event) => {
            const audio = audioRef.current;
            if (audio) audio.currentTime = Number(event.target.value);
          }}
          className="h-2 w-full cursor-pointer accent-brand-500"
        />
        <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
          {formatTime(current)} / {formatTime(duration)}
        </span>
      </div>
      <PlaybackRateButton />
      <button
        type="button"
        onClick={replay}
        aria-label={t("replay")}
        title={t("replay")}
        className="pressable grid size-10 shrink-0 place-items-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
      >
        <RotateCcw className="size-5" aria-hidden />
      </button>
    </div>
  );
}
