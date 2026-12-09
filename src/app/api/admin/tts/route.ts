import { NextResponse } from "next/server";
import { parseTtsRequest } from "@/audio/tts";
import { isAdmin } from "@/server/admin";

const GOOGLE_TTS_ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize";

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "missing_api_key" }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const parsed = parseTtsRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { text, voice, speakingRate, filename } = parsed.value;
  const upstream = await fetch(GOOGLE_TTS_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: voice.languageCode, name: voice.id },
      audioConfig: { audioEncoding: "MP3", speakingRate },
    }),
  });

  if (!upstream.ok) {
    return NextResponse.json({ error: "upstream_failed", status: upstream.status }, { status: 502 });
  }

  const payload = (await upstream.json()) as { audioContent?: string };
  if (!payload.audioContent) {
    return NextResponse.json({ error: "empty_audio" }, { status: 502 });
  }

  const audio = Buffer.from(payload.audioContent, "base64");
  return new NextResponse(audio, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audio.byteLength),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
