import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminPath, legacyAdminTarget } from "./admin/routes";
import { supabaseConfig } from "./auth/config";
import { routing } from "./i18n/routing";

const CANONICAL_HOST = "gokaku.me";
const AUTH_COOKIE_PREFIX = "sb-";

type RefreshedCookie = { name: string; value: string; options: CookieOptions };

const handleI18nRouting = createMiddleware(routing);

async function refreshSession(request: NextRequest): Promise<RefreshedCookie[]> {
  const config = supabaseConfig();
  if (!config || !request.cookies.getAll().some((cookie) => cookie.name.startsWith(AUTH_COOKIE_PREFIX))) return [];
  const refreshed: RefreshedCookie[] = [];
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const cookie of cookiesToSet) {
          request.cookies.set(cookie.name, cookie.value);
          refreshed.push(cookie);
        }
      },
    },
  });
  await supabase.auth.getClaims();
  return refreshed;
}

export default async function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV === "production" && request.nextUrl.host !== CANONICAL_HOST) {
    const url = request.nextUrl.clone();
    url.protocol = "https";
    url.host = CANONICAL_HOST;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }
  const legacyAdmin = legacyAdminTarget(request.nextUrl.pathname);
  if (legacyAdmin) {
    const url = request.nextUrl.clone();
    url.pathname = legacyAdmin;
    return NextResponse.redirect(url, 308);
  }
  const refreshed = await refreshSession(request);
  const response = isAdminPath(request.nextUrl.pathname) ? NextResponse.next({ request }) : handleI18nRouting(request);
  for (const { name, value, options } of refreshed) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
