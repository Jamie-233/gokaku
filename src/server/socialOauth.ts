import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { SocialPlatform } from "./socialAccounts";

const STATE_SECONDS = 600;

type StateCookie = { name: string; path: string };

export function redirectToProvider(request: NextRequest, cookie: StateCookie, authorizeUrl: (state: string) => string): NextResponse {
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(authorizeUrl(state));
  response.cookies.set(cookie.name, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: cookie.path,
    maxAge: STATE_SECONDS,
  });
  return response;
}

export function answersOwnState(request: NextRequest, cookie: StateCookie): boolean {
  const actual = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(cookie.name)?.value;
  if (!actual || !expected) return false;
  const [left, right] = [Buffer.from(actual), Buffer.from(expected)];
  return left.length === right.length && timingSafeEqual(left, right);
}

export function returnToAdmin(request: NextRequest, cookie: StateCookie, platform: SocialPlatform, outcome: string): NextResponse {
  const response = NextResponse.redirect(new URL(`/admin/social?${platform}=${outcome}`, request.nextUrl.origin));
  response.cookies.set(cookie.name, "", { path: cookie.path, maxAge: 0 });
  return response;
}
