"use client";

import { Volume2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { usePlaybackRate } from "@/components/audio/usePlaybackRate";

function stripRubyMarkup(text: string): string {
  return text
    .replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\s+/g, "");
}

type SpeakButtonProps = {
  audioId?: string | null;
  fallbackText: string;
  label: string;
  size?: "sm" | "md";
};

export function SpeakButton({ audioId, fallbackText, label, size = "md" }: SpeakButtonProps) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [rate] = usePlaybackRate();

  const speakWithTts = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setPlaying(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(stripRubyMarkup(text));
      utterance.lang = "ja-JP";
      utterance.rate = 0.92 * rate;
      utterance.onend = () => setPlaying(false);
      utterance.onerror = () => setPlaying(false);
      setPlaying(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setPlaying(false);
    }
  }, [rate]);

  const handlePlay = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioId) {
      setPlaying(true);
      const audio = new Audio(`/api/audio/${encodeURIComponent(audioId)}`);
      audioRef.current = audio;
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => speakWithTts(fallbackText);
      void audio.play().catch(() => speakWithTts(fallbackText));
      return;
    }
    speakWithTts(fallbackText);
  }, [audioId, fallbackText, rate, speakWithTts]);

  return (
    <button
      type="button"
      onClick={handlePlay}
      aria-label={label}
      title={label}
      className={`pressable inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-colors hover:border-brand-500 hover:bg-[var(--highlight-bg)] hover:text-[var(--highlight-text)] ${
        size === "sm" ? "size-9" : "size-11"
      } ${playing ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]" : ""}`}
    >
      <Volume2 className={size === "sm" ? "size-4" : "size-5"} aria-hidden />
    </button>
  );
}
