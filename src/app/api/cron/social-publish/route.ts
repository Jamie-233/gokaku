import { NextResponse } from "next/server";
import { checkCronAuth } from "@/server/cronAuth";
import { publishInstagramDay } from "@/server/instagramAccount";
import { isHealthy, type DayResult } from "@/server/socialPublish";
import { publishYoutubeDay } from "@/server/youtubeAccount";
import { todayInTokyo } from "@/social/dates";

export const dynamic = "force-dynamic";

export const maxDuration = 300;

function unavailable(): DayResult {
  return { status: "unavailable" };
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = checkCronAuth(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const date = todayInTokyo();
  const [youtube, instagram] = await Promise.all([
    publishYoutubeDay(date).catch(unavailable),
    publishInstagramDay(date).catch(unavailable),
  ]);
  const ok = isHealthy(youtube) && isHealthy(instagram);
  return NextResponse.json({ ok, youtube, instagram }, { status: ok ? 200 : 502 });
}
