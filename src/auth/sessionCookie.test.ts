import { describe, expect, it } from "vitest";
import { sessionCookie } from "../../tests/fixtures/browser";
import { sessionUserId } from "./sessionCookie";

const userId = "00000000-0000-4000-8000-00000000000a";

describe("the account a browser is signed in to", () => {
  it("reads the account from the cookie the auth library writes", () => {
    expect(sessionUserId(`gk_ft=direct; ${sessionCookie(userId)}; NEXT_LOCALE=vi`)).toBe(userId);
  });

  it("reads a session that is split over several cookies in any order", () => {
    const chunks = sessionCookie(userId, "日本語".repeat(1_000)).split("; ");
    expect(chunks.length).toBeGreaterThan(1);
    expect(sessionUserId(chunks.reverse().join("; "))).toBe(userId);
  });

  it("treats a browser without a session as a guest", () => {
    expect(sessionUserId("")).toBeNull();
    expect(sessionUserId("gk_ft=direct; NEXT_LOCALE=vi")).toBeNull();
    expect(sessionUserId("sb-testproject-auth-token-code-verifier=base64-InZlcmlmaWVyIg")).toBeNull();
    expect(sessionUserId("sb-testproject-auth-token=")).toBeNull();
  });

  it("does not take an unreadable session for a guest", () => {
    expect(sessionUserId("sb-testproject-auth-token=base64-broken")).toBeUndefined();
    expect(sessionUserId("sb-testproject-auth-token.1=base64-broken")).toBeUndefined();
    expect(sessionUserId(`sb-testproject-auth-token=${encodeURIComponent('{"access_token":"a.e30.c"}')}`)).toBeUndefined();
  });
});
