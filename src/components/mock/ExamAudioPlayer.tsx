"use client";

import { CheckCircle2, Headphones, Play, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OnceAudioProgress } from "@/practice/mockDraft";
import { parseSpokenLines } from "@/components/practice/AudioPlayer";

type ExamAudioPlayerProps = {
  audioId: string;
  audioScript?: string | null;
  progress: OnceAudioProgress | undefined;
  onProgress: (progress: OnceAudioProgress) => void;
};

export function ExamAudioPlayer({ audioId, audioScript, progress, onProgress }: ExamAudioPlayerProps) {
  const t = useTranslations("mock.examAudio");
  const audioT = useTranslations("audio");
  const audioRef = useRef<HTMLAudioElement>(null);
  const ttsActiveRef = useRef(false);
  const onProgressRef = useRef(onProgress);
  const [source, setSource] = useState<"audio" | "tts" | "unavailable">("audio");
  const [playing, setPlaying] = useState(false);
  const [fraction, setFraction] = useState(0);

  const spokenLines = useMemo(() => parseSpokenLines(audioScript), [audioScript]);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(
    () => () => {
      ttsActiveRef.current = false;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    [],
  );

  const speakFrom = (startLine: number) => {
    if (!("speechSynthesis" in window) || spokenLines.length === 0) {
      setSource("unavailable");
      return;
    }
    window.speechSynthesis.cancel();
    ttsActiveRef.current = true;
    setPlaying(true);
    const speakLine = (line: number) => {
      if (!ttsActiveRef.current) return;
      if (line >= spokenLines.length) {
        ttsActiveRef.current = false;
        setPlaying(false);
        setFraction(1);
        onProgressRef.current("done");
        return;
      }
      setFraction(line / spokenLines.length);
      onProgressRef.current(line);
      const utterance = new SpeechSynthesisUtterance(spokenLines[line]);
      utterance.lang = "ja-JP";
      utterance.onend = () => speakLine(line + 1);
      utterance.onerror = () => {
        ttsActiveRef.current = false;
        setPlaying(false);
      };
      window.speechSynthesis.speak(utterance);
    };
    speakLine(startLine);
  };

  const fallBackToSpeech = (autoPlay: boolean) => {
    if (spokenLines.length === 0 || !("speechSynthesis" in window)) {
      setSource("unavailable");
      return;
    }
    setSource("tts");
    if (autoPlay) speakFrom(typeof progress === "number" ? Math.floor(progress) : 0);
  };

  const start = () => {
    const resumeAt = typeof progress === "number" ? progress : 0;
    if (source === "tts") {
      speakFrom(Math.floor(resumeAt));
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = resumeAt;
    void audio.play().catch(() => fallBackToSpeech(true));
  };

  if (source === "unavailable") {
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
      {source === "audio" && (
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
          onError={() => fallBackToSpeech(false)}
        />
      )}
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
