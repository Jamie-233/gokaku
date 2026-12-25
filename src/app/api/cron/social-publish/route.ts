import { NextResponse } from "next/server";
import { checkCronAuth } from "@/server/cronAuth";
import { publishYoutubeDay } from "@/server/youtubeAccount";
import { isHealthy } from "@/server/youtubePublish";
import { todayInTokyo } from "@/social/pick";

export const dynamic = "force-dynamic";

export const maxDuration = 120;

export async function POST(request: Request): Promise<NextResponse> {
  const auth = checkCronAuth(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const youtube = await publishYoutubeDay(todayInTokyo()).catch(() => ({ status: "failed", reason: "error" }) as const);
  const ok = youtube.status === "not_configured" || (youtube.status !== "unavailable" && isHealthy(youtube));
  return NextResponse.json({ ok, youtube }, { status: ok ? 200 : 502 });
}
