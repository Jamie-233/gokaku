import { describe, expect, it } from "vitest";
import { activeEntitlements, formatJst, parsePage, signInProviders, type EntitlementRow } from "./view";

describe("formatJst", () => {
  it("shows a UTC timestamp in Japan time", () => {
    expect(formatJst("2026-12-04T11:25:46Z")).toBe("2026-12-04 20:25");
  });

  it("rolls the date over when Japan is already on the next day", () => {
    expect(formatJst("2026-12-31T15:30:00Z")).toBe("2027-01-01 00:30");
  });

  it("returns null when there is no timestamp", () => {
    expect(formatJst(null)).toBeNull();
    expect(formatJst(undefined)).toBeNull();
  });
});

describe("parsePage", () => {
  it("reads a positive page number", () => {
    expect(parsePage("3")).toBe(3);
  });

  it("falls back to the first page for anything else", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage(["2", "5"])).toBe(2);
  });
});

describe("activeEntitlements", () => {
  const now = new Date("2026-12-04T00:00:00Z");

  function row(overrides: Partial<EntitlementRow>): EntitlementRow {
    return { id: "row", scope: "exam:jlpt", expires_at: null, stripe_subscription_id: null, stripe_checkout_session_id: null, ...overrides };
  }

  it("keeps permanent and unexpired entitlements", () => {
    const rows = [
      row({ id: "a", scope: "all", expires_at: "2027-01-01T00:00:00Z" }),
      row({ id: "b", scope: "level:n3" }),
      row({ id: "c", scope: "mock:n2-01", expires_at: "2026-12-01T00:00:00Z" }),
      row({ id: "d", scope: "level:n1", expires_at: "2026-12-04T00:00:00Z" }),
    ];
    expect(activeEntitlements(rows, now).map(({ id, scope, expiresAt }) => ({ id, scope, expiresAt }))).toEqual([
      { id: "a", scope: "all", expiresAt: "2027-01-01T00:00:00Z" },
      { id: "b", scope: "level:n3", expiresAt: null },
    ]);
  });

  it("tells subscriptions, one-time purchases and manual grants apart", () => {
    const rows = [
      row({ stripe_subscription_id: "sub_1", stripe_checkout_session_id: "cs_1" }),
      row({ stripe_subscription_id: "sub_2" }),
      row({ stripe_checkout_session_id: "cs_2" }),
      row({}),
    ];
    expect(activeEntitlements(rows, now).map(({ source }) => source)).toEqual(["subscription", "subscription", "purchase", "manual"]);
  });
});

describe("signInProviders", () => {
  it("lists the providers a user has linked", () => {
    expect(signInProviders({ providers: ["email", "facebook"] })).toEqual(["email", "facebook"]);
  });

  it("falls back to the single provider field", () => {
    expect(signInProviders({ provider: "google" })).toEqual(["google"]);
  });

  it("returns nothing for missing metadata", () => {
    expect(signInProviders({})).toEqual([]);
    expect(signInProviders(null)).toEqual([]);
  });
});
