import { describe, expect, it } from "vitest";
import { VOICES } from "./script";
import {
  TTS_MAX_CHARS,
  TTS_VOICES,
  findTtsVoice,
  parseTtsRequest,
  sanitizeFilename,
  voicesByGender,
} from "./tts";

describe("tts catalog", () => {
  it("includes every site preset voice", () => {
    for (const voiceId of Object.values(VOICES)) {
      expect(findTtsVoice(voiceId)).not.toBeNull();
    }
  });

  it("provides both female and male voices with unique ids", () => {
    const ids = TTS_VOICES.map((voice) => voice.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(voicesByGender("female").length).toBeGreaterThan(0);
    expect(voicesByGender("male").length).toBeGreaterThan(0);
  });
});

describe("sanitizeFilename", () => {
  it("strips unsafe characters and guarantees a single mp3 extension", () => {
    expect(sanitizeFilename("N3_sample 01.mp3", "fallback")).toBe("N3_sample-01.mp3");
    expect(sanitizeFilename("../../../etc/passwd", "kore")).toBe("etc-passwd.mp3");
    expect(sanitizeFilename("   ", "kore")).toBe("kore.mp3");
  });
});

describe("parseTtsRequest", () => {
  it("accepts a valid request with defaults", () => {
    const result = parseTtsRequest({ text: "  こんにちは  ", voiceId: "ja-JP-Chirp3-HD-Kore" });
    expect(result).toEqual({
      ok: true,
      value: {
        text: "こんにちは",
        voice: findTtsVoice("ja-JP-Chirp3-HD-Kore"),
        speakingRate: 1,
        filename: "kore.mp3",
      },
    });
  });

  it("rejects empty text, oversized text, unknown voice, and out-of-range speed", () => {
    expect(parseTtsRequest(null)).toEqual({ ok: false, error: "invalid_body" });
    expect(parseTtsRequest({ text: "   ", voiceId: "ja-JP-Chirp3-HD-Kore" })).toEqual({ ok: false, error: "empty_text" });
    expect(parseTtsRequest({ text: "あ".repeat(TTS_MAX_CHARS + 1), voiceId: "ja-JP-Chirp3-HD-Kore" })).toEqual({
      ok: false,
      error: "text_too_long",
    });
    expect(parseTtsRequest({ text: "こんにちは", voiceId: "unknown-voice" })).toEqual({ ok: false, error: "invalid_voice" });
    expect(parseTtsRequest({ text: "こんにちは", voiceId: "ja-JP-Chirp3-HD-Kore", speakingRate: 3 })).toEqual({
      ok: false,
      error: "invalid_rate",
    });
  });
});
