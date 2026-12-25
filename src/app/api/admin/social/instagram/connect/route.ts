import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import { instagramAuthorizeUrl, readInstagramClient } from "@/server/instagram";
import { redirectToProvider } from "@/server/socialOauth";
import { INSTAGRAM_CALLBACK_PATH, INSTAGRAM_STATE } from "@/social/instagramOauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = readInstagramClient();
  if (!client || !(await isAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return redirectToProvider(request, INSTAGRAM_STATE, (state) =>
    instagramAuthorizeUrl(client, `${request.nextUrl.origin}${INSTAGRAM_CALLBACK_PATH}`, state),
  );
}
