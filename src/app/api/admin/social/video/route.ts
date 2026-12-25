import { NextResponse } from "next/server";
import { isAdmin } from "@/server/admin";
import { openMunchVideo } from "@/server/munchVideos";
import { parseMunchEdition } from "@/social/munch/editions";
import { parseIsoDate } from "@/social/dates";

export const dynamic = "force-dynamic";

function notFound(): NextResponse {
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function GET(request: Request): Promise<Response> {
  if (!(await isAdmin())) return notFound();
  const params = new URL(request.url).searchParams;
  const date = parseIsoDate(params.get("date") ?? "");
  const edition = parseMunchEdition(params.get("edition"));
  if (!date || !edition) return notFound();
  const video = await openMunchVideo(date, edition.id);
  if (!video) return notFound();
  return new Response(video.body, { headers: { "Content-Type": "video/mp4", "Cache-Control": "private, max-age=3600" } });
}
