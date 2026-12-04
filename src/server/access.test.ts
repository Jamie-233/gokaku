import { describe, expect, it } from "vitest";
import { checkUserAccess } from "./access";

const now = new Date("2026-12-05T00:00:00Z");

describe("checkUserAccess", () => {
  it("grants everything for an active all-access or lifetime entitlement", () => {
    expect(checkUserAccess([{ scope: "all", expiresAt: null }], "level:n1", now)).toBe(true);
    expect(checkUserAccess([{ scope: "all", expiresAt: "2027-01-01T00:00:00Z" }], "mock:n3-01", now)).toBe(true);
  });

  it("denies expired entitlements and mismatched scopes", () => {
    expect(checkUserAccess([{ scope: "all", expiresAt: "2026-12-04T23:59:59Z" }], "level:n3", now)).toBe(false);
    expect(checkUserAccess([{ scope: "level:n3", expiresAt: null }], "level:n2", now)).toBe(false);
    expect(checkUserAccess([], "level:n5", now)).toBe(false);
  });

  it("grants level mocks when the user owns the level", () => {
    expect(checkUserAccess([{ scope: "level:n3", expiresAt: null }], "mock:n3-02", now)).toBe(true);
    expect(checkUserAccess([{ scope: "level:n3", expiresAt: null }], "mock:n2-01", now)).toBe(false);
  });
});
