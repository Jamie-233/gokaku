import { NextResponse, type NextRequest } from "next/server";
import { failedLoginPath, safeNextPath } from "@/auth/oauth";
import { createSupabaseServer } from "@/auth/server";
import { languageOfPath } from "@/i18n/languages";
import { recordSignIn } from "@/server/attribution";

export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createSupabaseServer();
  let target = next;
  if (!code || !supabase) {
    target = failedLoginPath(next);
  } else {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error(`oauth callback failed: ${error.code ?? "unknown"}`);
      target = failedLoginPath(next);
    } else if (data.user) {
      await recordSignIn(data.user, data.user.app_metadata?.provider ?? "oauth", languageOfPath(next));
    }
  }
  return NextResponse.redirect(new URL(target, request.nextUrl.origin));
}
