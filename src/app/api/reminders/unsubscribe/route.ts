import { NextResponse } from "next/server";
import { DEFAULT_LANGUAGE, isLanguageCode } from "@/i18n/languages";
import { unsubscribeByToken } from "@/server/reminderStore";
import { localizedPath } from "@/seo/site";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token") ?? url.searchParams.get("token") ?? "");
  const requested = String(form?.get("locale") ?? url.searchParams.get("locale") ?? "");
  const locale = isLanguageCode(requested) ? requested : DEFAULT_LANGUAGE;
  const status = await unsubscribeByToken(token);
  const target = new URL(localizedPath(locale, "/unsubscribe"), url.origin);
  target.searchParams.set("status", status);
  return NextResponse.redirect(target, 303);
}
