"use client";

import { Pause, Play, RotateCcw, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlaybackRateButton } from "@/components/audio/PlaybackRateButton";
import { usePlaybackRate } from "@/components/audio/usePlaybackRate";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function parseSpokenLines(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^>\s*/, "")
        .replace(/^[^：:]{1,12}[：:]/, "")
        .replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$2")
        .replace(/\[\[|\]\]/g, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

export function AudioPlayer({
  audioId,
  audioScript,
  variant = "practice",
}: {
  audioId: string;
  audioScript?: string | null;
  variant?: "practice" | "mock" | "reading";
}) {
  const t = useTranslations("audio");
  const audioRef = useRef<HTMLAudioElement>(null);
  const ttsIndexRef = useRef(0);
  const ttsActiveRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [preferredRate] = usePlaybackRate();
  const rate = variant === "mock" ? 1 : preferredRate;
  const [mode, setMode] = useState<"audio" | "tts" | "unavailable">("audio");
  const [ttsLine, setTtsLine] = useState(0);

  const spokenLines = useMemo(() => parseSpokenLines(audioScript), [audioScript]);

  const stopTts = useCallback(() => {
    ttsActiveRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    stopTts();
    ttsIndexRef.current = 0;
    const resetTimer = window.setTimeout(() => {
      setPlaying(false);
      setCurrent(0);
      setDuration(0);
      setTtsLine(0);
      setMode("audio");
    }, 0);
    return () => {
      window.clearTimeout(resetTimer);
      stopTts();
    };
  }, [audioId, stopTts]);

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

  const speakFrom = useCallback(
    (startIndex: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || spokenLines.length === 0) {
        setMode("unavailable");
        setPlaying(false);
        return;
      }
      window.speechSynthesis.cancel();
      ttsActiveRef.current = true;
      setPlaying(true);

      const speakNext = (idx: number) => {
        if (!ttsActiveRef.current) return;
        if (idx >= spokenLines.length) {
          ttsActiveRef.current = false;
          ttsIndexRef.current = 0;
          setTtsLine(spokenLines.length);
          setPlaying(false);
          return;
        }
        ttsIndexRef.current = idx;
        setTtsLine(idx + 1);
        const utterance = new SpeechSynthesisUtterance(spokenLines[idx]);
        utterance.lang = "ja-JP";
        utterance.rate = rate;
        utterance.onend = () => {
          if (ttsActiveRef.current) speakNext(idx + 1);
        };
        utterance.onerror = () => {
          ttsActiveRef.current = false;
          setPlaying(false);
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNext(startIndex);
    },
    [spokenLines, rate],
  );

  const activateFallback = useCallback(
    (autoPlay: boolean) => {
      if (spokenLines.length > 0 && typeof window !== "undefined" && "speechSynthesis" in window) {
        setMode("tts");
        if (autoPlay) speakFrom(0);
      } else {
        setMode("unavailable");
      }
    },
    [spokenLines.length, speakFrom],
  );

  const toggle = () => {
    if (mode === "tts") {
      if (playing) {
        stopTts();
        setPlaying(false);
      } else {
        const startAt = ttsIndexRef.current >= spokenLines.length ? 0 : ttsIndexRef.current;
        speakFrom(startAt);
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => activateFallback(true));
    else audio.pause();
  };

  const replay = () => {
    if (mode === "tts") {
      ttsIndexRef.current = 0;
      speakFrom(0);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    void audio.play().catch(() => activateFallback(true));
  };

  if (mode === "unavailable") {
    if (variant === "reading") return null;
    return (
      <div className="card flex items-center gap-3 p-4 text-[var(--text-muted)]">
        <VolumeX className="size-5" aria-hidden />
        <span className="text-sm">{t("unavailable")}</span>
      </div>
    );
  }

  return (
    <div className={`card items-center gap-3 p-3 ${variant === "reading" && duration === 0 ? "hidden" : "flex"}`}>
      {mode === "audio" && (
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
          onError={() => activateFallback(false)}
        />
      )}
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
        {mode === "tts" ? (
          <>
            <input
              type="range"
              min={0}
              max={spokenLines.length}
              step={1}
              value={ttsLine}
              aria-label={t("seek")}
              onChange={(event) => {
                const target = Math.max(0, Math.min(spokenLines.length - 1, Number(event.target.value)));
                speakFrom(target);
              }}
              className="h-2 w-full cursor-pointer accent-brand-500"
            />
            <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
              {ttsLine} / {spokenLines.length}
            </span>
          </>
        ) : (
          <>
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
          </>
        )}
      </div>
      {variant !== "mock" && <PlaybackRateButton />}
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
