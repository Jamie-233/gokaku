export type TtsGender = "female" | "male";

export type TtsVoice = {
  id: string;
  name: string;
  gender: TtsGender;
  languageCode: "ja-JP";
  presetRole?: "narrator" | "female" | "female2" | "male" | "male2";
};

export const TTS_MAX_CHARS = 2000;
export const TTS_MIN_RATE = 0.7;
export const TTS_MAX_RATE = 1.4;
export const TTS_DEFAULT_RATE = 1;
export const TTS_SPEED_OPTIONS = [0.8, 0.9, 1, 1.1, 1.25] as const;

export const TTS_VOICES: readonly TtsVoice[] = [
  { id: "ja-JP-Chirp3-HD-Kore", name: "Kore", gender: "female", languageCode: "ja-JP", presetRole: "narrator" },
  { id: "ja-JP-Chirp3-HD-Aoede", name: "Aoede", gender: "female", languageCode: "ja-JP", presetRole: "female" },
  { id: "ja-JP-Chirp3-HD-Leda", name: "Leda", gender: "female", languageCode: "ja-JP", presetRole: "female2" },
  { id: "ja-JP-Chirp3-HD-Zephyr", name: "Zephyr", gender: "female", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Callirrhoe", name: "Callirrhoe", gender: "female", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Autonoe", name: "Autonoe", gender: "female", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Despina", name: "Despina", gender: "female", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Erinome", name: "Erinome", gender: "female", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Charon", name: "Charon", gender: "male", languageCode: "ja-JP", presetRole: "male" },
  { id: "ja-JP-Chirp3-HD-Fenrir", name: "Fenrir", gender: "male", languageCode: "ja-JP", presetRole: "male2" },
  { id: "ja-JP-Chirp3-HD-Puck", name: "Puck", gender: "male", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Orus", name: "Orus", gender: "male", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Alnilam", name: "Alnilam", gender: "male", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Enceladus", name: "Enceladus", gender: "male", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Iapetus", name: "Iapetus", gender: "male", languageCode: "ja-JP" },
  { id: "ja-JP-Chirp3-HD-Umbriel", name: "Umbriel", gender: "male", languageCode: "ja-JP" },
];

export function findTtsVoice(id: string): TtsVoice | null {
  return TTS_VOICES.find((voice) => voice.id === id) ?? null;
}

export function voicesByGender(gender: TtsGender): readonly TtsVoice[] {
  return TTS_VOICES.filter((voice) => voice.gender === gender);
}

export type TtsRequest = {
  text: string;
  voice: TtsVoice;
  speakingRate: number;
  filename: string;
};

export type TtsParseResult =
  | { ok: true; value: TtsRequest }
  | { ok: false; error: "invalid_body" | "empty_text" | "text_too_long" | "invalid_voice" | "invalid_rate" };

export function sanitizeFilename(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "")
    .trim()
    .replace(/\.mp3$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  const base = cleaned || fallback;
  return `${base}.mp3`;
}

export function parseTtsRequest(body: unknown): TtsParseResult {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_body" };
  const record = body as Record<string, unknown>;
  const text = typeof record.text === "string" ? record.text.trim() : "";
  if (text.length === 0) return { ok: false, error: "empty_text" };
  if (text.length > TTS_MAX_CHARS) return { ok: false, error: "text_too_long" };

  const voiceId = typeof record.voiceId === "string" ? record.voiceId : "";
  const voice = findTtsVoice(voiceId);
  if (!voice) return { ok: false, error: "invalid_voice" };

  const rawRate = record.speakingRate === undefined ? TTS_DEFAULT_RATE : Number(record.speakingRate);
  if (!Number.isFinite(rawRate) || rawRate < TTS_MIN_RATE || rawRate > TTS_MAX_RATE) {
    return { ok: false, error: "invalid_rate" };
  }

  const rawFilename = typeof record.filename === "string" ? record.filename : undefined;
  const filename = sanitizeFilename(rawFilename, voice.name.toLowerCase());
  return { ok: true, value: { text, voice, speakingRate: rawRate, filename } };
}
