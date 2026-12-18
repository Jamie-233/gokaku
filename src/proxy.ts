import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminPath, legacyAdminTarget } from "./admin/routes";
import { supabaseConfig } from "./auth/config";
import { routing } from "./i18n/routing";
import { ATTRIBUTION_COOKIE, ATTRIBUTION_MAX_AGE_SECONDS, encodeAttribution, firstTouch } from "./analytics/attribution";

const CANONICAL_HOST = "gokaku.me";
const AUTH_COOKIE_PREFIX = "sb-";

type RefreshedCookie = { name: string; value: string; options: CookieOptions };

const detectLanguage = createMiddleware(routing);
const routeByPath = createMiddleware({ ...routing, localeDetection: false });

function handleI18nRouting(request: NextRequest) {
  return /^\/(jlpt|toeic|pricing|privacy|terms)(?:\/|$)/.test(request.nextUrl.pathname)
    ? routeByPath(request)
    : detectLanguage(request);
}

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
  if (request.nextUrl.pathname.length > 1 && request.nextUrl.pathname.endsWith("/")) {
    const url = new URL(request.url);
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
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
  if (!isAdminPath(request.nextUrl.pathname) && !request.cookies.has(ATTRIBUTION_COOKIE)) {
    response.cookies.set(ATTRIBUTION_COOKIE, encodeAttribution(firstTouch(request.nextUrl, request.headers.get("referer"), request.headers.get("x-vercel-ip-country"), new Date())), {
      maxAge: ATTRIBUTION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
    });
  }
  return response;
}

export const config = {
  matcher: "/((?!api|ingest|_next|_vercel|.*\\..*).*)",
};
