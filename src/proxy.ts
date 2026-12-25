import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminPath, legacyAdminTarget } from "./admin/routes";
import { supabaseConfig } from "./auth/config";
import { EXAM_IDS } from "./domain/exams";
import { DEFAULT_LANGUAGE } from "./i18n/languages";
import { routing } from "./i18n/routing";
import { LANGUAGE_CHOICE_COOKIE, LANGUAGE_CHOICE_MAX_AGE_SECONDS, languageOfSegment, visitorLanguage } from "./i18n/visitorLanguage";
import { ATTRIBUTION_COOKIE, ATTRIBUTION_MAX_AGE_SECONDS, encodeAttribution, firstTouch } from "./analytics/attribution";

const CANONICAL_HOST = "gokaku.me";
const AUTH_COOKIE_PREFIX = "sb-";

type RefreshedCookie = { name: string; value: string; options: CookieOptions };

const PUBLIC_PAGES = ["pricing", "privacy", "terms", "tokushoho"];
const SHARED_PAGES = new Set<string>([...EXAM_IDS, ...PUBLIC_PAGES]);

const routeByPath = createMiddleware(routing);

function askedForByVisitor({ headers }: NextRequest): boolean {
  const fetchedAhead = [headers.get("sec-purpose"), headers.get("purpose")].some((purpose) => purpose?.includes("prefetch"));
  return !fetchedAhead && ["same-origin", "none"].includes(headers.get("sec-fetch-site") ?? "");
}

function handleI18nRouting(request: NextRequest): NextResponse {
  const [first = ""] = request.nextUrl.pathname.split("/").filter(Boolean);
  const pageLanguage = languageOfSegment(first);
  if (pageLanguage === DEFAULT_LANGUAGE && askedForByVisitor(request)) {
    const response = routeByPath(request);
    response.cookies.set(LANGUAGE_CHOICE_COOKIE, DEFAULT_LANGUAGE, { path: "/", maxAge: LANGUAGE_CHOICE_MAX_AGE_SECONDS, sameSite: "lax" });
    return response;
  }
  if (!pageLanguage && !SHARED_PAGES.has(first) && ["GET", "HEAD"].includes(request.method)) {
    const language = visitorLanguage(request.cookies.get(LANGUAGE_CHOICE_COOKIE)?.value, request.headers.get("accept-language"));
    if (language !== DEFAULT_LANGUAGE) {
      const url = request.nextUrl.clone();
      url.pathname = url.pathname === "/" ? `/${language}` : `/${language}${url.pathname}`;
      return NextResponse.redirect(url, { headers: { Vary: "Accept-Language, Cookie" } });
    }
  }
  return routeByPath(request);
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
