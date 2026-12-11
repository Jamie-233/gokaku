export type TtsGender = "female" | "male";

export type TtsVoice = {
  id: string;
  name: string;
  gender: TtsGender;
  languageCode: TtsLanguage;
  presetRole?: "narrator" | "female" | "female2" | "male" | "male2";
};

export const TTS_MAX_CHARS = 2000;
export const TTS_MIN_RATE = 0.7;
export const TTS_MAX_RATE = 1.4;
export const TTS_DEFAULT_RATE = 1;
export const TTS_SPEED_OPTIONS = [0.8, 0.9, 1, 1.1, 1.25] as const;

export const TTS_LANGUAGES = ["ja-JP", "en-US", "en-GB", "en-AU"] as const;

export type TtsLanguage = (typeof TTS_LANGUAGES)[number];

const TTS_VOICE_NAMES: readonly Omit<TtsVoice, "id" | "languageCode">[] = [
  { name: "Kore", gender: "female", presetRole: "narrator" },
  { name: "Aoede", gender: "female", presetRole: "female" },
  { name: "Leda", gender: "female", presetRole: "female2" },
  { name: "Zephyr", gender: "female" },
  { name: "Callirrhoe", gender: "female" },
  { name: "Autonoe", gender: "female" },
  { name: "Despina", gender: "female" },
  { name: "Erinome", gender: "female" },
  { name: "Charon", gender: "male", presetRole: "male" },
  { name: "Fenrir", gender: "male", presetRole: "male2" },
  { name: "Puck", gender: "male" },
  { name: "Orus", gender: "male" },
  { name: "Alnilam", gender: "male" },
  { name: "Enceladus", gender: "male" },
  { name: "Iapetus", gender: "male" },
  { name: "Umbriel", gender: "male" },
];

export const TTS_VOICES: readonly TtsVoice[] = TTS_LANGUAGES.flatMap((languageCode) =>
  TTS_VOICE_NAMES.map((voice) => ({ ...voice, id: `${languageCode}-Chirp3-HD-${voice.name}`, languageCode })),
);

export function findTtsVoice(id: string): TtsVoice | null {
  return TTS_VOICES.find((voice) => voice.id === id) ?? null;
}

export function voicesFor(languageCode: TtsLanguage, gender: TtsGender): readonly TtsVoice[] {
  return TTS_VOICES.filter((voice) => voice.languageCode === languageCode && voice.gender === gender);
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
