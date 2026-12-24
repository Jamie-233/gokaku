const AUDIO_ONLY_STEMS: ReadonlySet<string> = new Set(["", "（なし）", "（なし。音声のみ）"]);

export function isAudioOnlyStem(stem: string): boolean {
  return AUDIO_ONLY_STEMS.has(stem.trim());
}
