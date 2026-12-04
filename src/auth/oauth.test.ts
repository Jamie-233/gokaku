import { describe, expect, it } from "vitest";
import { enabledProviders, parseProvider, safeNextPath, unreportedProviders } from "./oauth";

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

  it.each(["https://evil.example/", "//evil.example", "/\\evil.example", "account", "", null])("falls back for %j", (raw) => {
    expect(safeNextPath(raw)).toBe("/account");
  });
});
