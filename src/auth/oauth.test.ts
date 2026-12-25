import { describe, expect, it } from "vitest";
import { enabledProviders, failedLoginPath, parseProvider, resolveOAuthCallbackUrl, safeNextPath, unreportedProviders } from "./oauth";

describe("enabledProviders", () => {
  it("keeps supported providers that Supabase reports as enabled, in display order", () => {
    expect(enabledProviders({ external: { x: true, google: true, facebook: false, github: true } })).toEqual([
      "google",
      "x",
    ]);
  });

  it("ignores the deprecated OAuth 1.0a twitter provider", () => {
    expect(enabledProviders({ external: { twitter: true } })).toEqual([]);
  });

  it.each([null, {}, { external: null }, "x"])("is empty for %j", (settings) => {
    expect(enabledProviders(settings)).toEqual([]);
  });
});

describe("unreportedProviders", () => {
  it("lists supported providers the settings leave out", () => {
    expect(unreportedProviders({ external: { google: true, facebook: false } })).toEqual(["x"]);
  });

  it("lists every supported provider when the settings are unreadable", () => {
    expect(unreportedProviders(null)).toEqual(["google", "facebook", "x"]);
  });
});

describe("parseProvider", () => {
  it("accepts supported providers only", () => {
    expect(parseProvider("facebook")).toBe("facebook");
    expect(parseProvider("github")).toBeNull();
    expect(parseProvider(undefined)).toBeNull();
  });
});

describe("safeNextPath", () => {
  it("keeps a same-site path", () => {
    expect(safeNextPath("/zh/account")).toBe("/zh/account");
  });

  it("keeps the query and fragment of a same-site path", () => {
    expect(safeNextPath("/zh/pricing?exam=jlpt&from=%2Fzh#plans")).toBe("/zh/pricing?exam=jlpt&from=%2Fzh#plans");
  });

  it.each([
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "/.//evil.example",
    "/zh/..//evil.example",
    "/%2e//evil.example",
    "account",
    "",
    null,
    ["/zh/account"],
  ])("falls back for %j", (raw) => {
    expect(safeNextPath(raw)).toBe("/account");
    expect(safeNextPath(raw, "/zh/account")).toBe("/zh/account");
  });
});

describe("failedLoginPath", () => {
  it.each([
    ["/zh/account", "/zh/login?login=failed&next=%2Fzh%2Faccount"],
    ["/vi/pricing?exam=jlpt&plan=cycle#plans", "/vi/login?login=failed&next=%2Fvi%2Fpricing%3Fexam%3Djlpt%26plan%3Dcycle%23plans"],
    ["/pricing?exam=jlpt", "/login?login=failed&next=%2Fpricing%3Fexam%3Djlpt"],
  ])("returns from %s to the login page in the same language", (path, expected) => {
    expect(failedLoginPath(path)).toBe(expected);
  });

  it("keeps the whole destination readable for the login page", () => {
    const destination = "/ja/pricing?exam=jlpt&plan=annual#plans";
    const next = new URL(failedLoginPath(destination), "https://gokaku.me").searchParams.get("next");
    expect(safeNextPath(next)).toBe(destination);
  });
});

describe("resolveOAuthCallbackUrl", () => {
  it("pins production OAuth callbacks to canonical gokaku.me regardless of forwarded host headers", () => {
    const headers = new Headers({
      "x-forwarded-host": "spoofed.example.com",
      "x-forwarded-proto": "http",
    });
    expect(resolveOAuthCallbackUrl(headers, "/ja/account", { VERCEL: "1", VERCEL_ENV: "production" })).toBe(
      "https://gokaku.me/api/auth/callback?next=%2Fja%2Faccount",
    );
  });

  it("allows preview https origins while rejecting production gokaku.me or loopback origins in preview", () => {
    expect(
      resolveOAuthCallbackUrl(
        new Headers({ "x-forwarded-host": "gokaku-git-feat-team.vercel.app", "x-forwarded-proto": "https" }),
        "/account",
        { VERCEL: "1", VERCEL_ENV: "preview" },
      ),
    ).toBe("https://gokaku-git-feat-team.vercel.app/api/auth/callback?next=%2Faccount");

    expect(
      resolveOAuthCallbackUrl(
        new Headers({ "x-forwarded-host": "gokaku.me", "x-forwarded-proto": "https" }),
        "/account",
        { VERCEL: "1", VERCEL_ENV: "preview" },
      ),
    ).toBeNull();

    expect(
      resolveOAuthCallbackUrl(
        new Headers({ "x-forwarded-host": "localhost:3000", "x-forwarded-proto": "http" }),
        "/account",
        { VERCEL: "1", VERCEL_ENV: "preview" },
      ),
    ).toBeNull();
  });

  it("allows local loopback in development and rejects bouncing to production gokaku.me", () => {
    expect(
      resolveOAuthCallbackUrl(new Headers({ host: "localhost:3000" }), "/vi/account", {}),
    ).toBe("http://localhost:3000/api/auth/callback?next=%2Fvi%2Faccount");

    expect(
      resolveOAuthCallbackUrl(new Headers({ host: "gokaku.me" }), "/vi/account", {}),
    ).toBeNull();
  });
});
