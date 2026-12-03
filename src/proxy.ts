import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const CANONICAL_HOST = "gokaku.me";

const handleI18nRouting = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV === "production" && request.nextUrl.host !== CANONICAL_HOST) {
    const url = request.nextUrl.clone();
    url.protocol = "https";
    url.host = CANONICAL_HOST;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }
  return handleI18nRouting(request);
}

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
