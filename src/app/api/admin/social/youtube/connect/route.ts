import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import { redirectToProvider } from "@/server/socialOauth";
import { readYoutubeClient, youtubeAuthorizeUrl } from "@/server/youtube";
import { YOUTUBE_CALLBACK_PATH, YOUTUBE_STATE } from "@/social/youtubeOauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = readYoutubeClient();
  if (!client || !(await isAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return redirectToProvider(request, YOUTUBE_STATE, (state) =>
    youtubeAuthorizeUrl(client, `${request.nextUrl.origin}${YOUTUBE_CALLBACK_PATH}`, state),
  );
}
