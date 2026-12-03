import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { FALLBACK_LOCALE, needsFallback } from "./i18n/fallback";
import { routing } from "./i18n/routing";

const CANONICAL_HOST = "gokaku.me";

const handleI18nRouting = createMiddleware(routing);

function hasLocalePrefix(pathname: string): boolean {
  return routing.locales.some((locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`));
}

export default function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV === "production" && request.nextUrl.host !== CANONICAL_HOST) {
    const url = request.nextUrl.clone();
    url.protocol = "https";
    url.host = CANONICAL_HOST;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }
  if (
    !request.cookies.has("NEXT_LOCALE") &&
    !hasLocalePrefix(request.nextUrl.pathname) &&
    needsFallback(request.headers.get("accept-language"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = url.pathname === "/" ? `/${FALLBACK_LOCALE}` : `/${FALLBACK_LOCALE}${url.pathname}`;
    return NextResponse.redirect(url, 307);
  }
  return handleI18nRouting(request);
}

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
