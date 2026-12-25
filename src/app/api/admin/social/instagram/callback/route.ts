import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import {
  checkInstagramToken,
  exchangeInstagramCode,
  readInstagramClient,
  readInstagramProfiles,
  type InstagramClient,
} from "@/server/instagram";
import { saveInstagramAccount } from "@/server/instagramAccount";
import { answersOwnState, returnToAdmin } from "@/server/socialOauth";
import { INSTAGRAM_CALLBACK_PATH, INSTAGRAM_STATE, type InstagramOutcome } from "@/social/instagramOauth";

export const dynamic = "force-dynamic";

async function connect(client: InstagramClient, request: NextRequest): Promise<InstagramOutcome> {
  if (!answersOwnState(request, INSTAGRAM_STATE)) return "expired";
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (!code) return "denied";
  const token = await exchangeInstagramCode(client, code, `${origin}${INSTAGRAM_CALLBACK_PATH}`);
  if (!token) return "failed";
  const check = await checkInstagramToken(client, token);
  if (check.kind === "missing_scope") return "missing_scope";
  if (check.kind !== "usable") return "failed";
  const profiles = await readInstagramProfiles(token);
  if (!profiles) return "failed";
  const [profile, another] = profiles;
  if (!profile) return "no_account";
  if (another) return "many_accounts";
  return (await saveInstagramAccount(client, profile, token)) ? "connected" : "failed";
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = readInstagramClient();
  if (!client || !(await isAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const outcome = await connect(client, request).catch(() => "failed" as const);
  if (outcome === "failed") console.error("instagram connection failed");
  return returnToAdmin(request, INSTAGRAM_STATE, "instagram", outcome);
}
