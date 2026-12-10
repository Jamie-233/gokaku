import { describe, expect, it } from "vitest";
import { grants, parseScope, type Entitlement } from "./access";

const now = new Date("2026-12-03T00:00:00Z");
const later = new Date("2027-01-01T00:00:00Z");
const earlier = new Date("2026-11-01T00:00:00Z");

describe("grants", () => {
  it.each<[string, Entitlement[], Parameters<typeof grants>[1], boolean]>([
    ["nothing without entitlements", [], "level:n3", false],
    ["all covers any level", [{ scope: "all", expiresAt: later }], "level:n1", true],
    ["all covers any mock", [{ scope: "all", expiresAt: null }], "mock:n5-02", true],
    ["a level covers itself", [{ scope: "level:n3", expiresAt: null }], "level:n3", true],
    ["a level covers its mocks", [{ scope: "level:n3", expiresAt: null }], "mock:n3-01", true],
    ["a level does not cover another level", [{ scope: "level:n3", expiresAt: null }], "level:n2", false],
    ["a level does not cover another level's mocks", [{ scope: "level:n3", expiresAt: null }], "mock:n2-01", false],
    ["a mock covers only itself", [{ scope: "mock:n3-01", expiresAt: null }], "mock:n3-02", false],
    ["a mock does not cover its level", [{ scope: "mock:n3-01", expiresAt: null }], "level:n3", false],
    ["an expired membership grants nothing", [{ scope: "all", expiresAt: earlier }], "level:n3", false],
    ["expiry exactly now grants nothing", [{ scope: "all", expiresAt: now }], "level:n3", false],
    ["an exam pass covers its levels", [{ scope: "exam:jlpt", expiresAt: later }], "level:n1", true],
    ["an exam pass covers its mocks", [{ scope: "exam:jlpt", expiresAt: null }], "mock:n3-01", true],
    ["an exam pass covers itself", [{ scope: "exam:jlpt", expiresAt: null }], "exam:jlpt", true],
    ["an exam pass does not cover another exam", [{ scope: "exam:jlpt", expiresAt: null }], "exam:eiken", false],
    ["an exam pass does not cover all", [{ scope: "exam:jlpt", expiresAt: null }], "all", false],
    ["all covers any exam", [{ scope: "all", expiresAt: null }], "exam:eiken", true],
    ["a level does not cover its exam", [{ scope: "level:n3", expiresAt: null }], "exam:jlpt", false],
    ["an expired exam pass grants nothing", [{ scope: "exam:jlpt", expiresAt: earlier }], "level:n3", false],
    ["one valid entitlement among expired ones is enough", [{ scope: "all", expiresAt: earlier }, { scope: "level:n3", expiresAt: null }], "level:n3", true],
  ])("%s", (_name, entitlements, scope, expected) => {
    expect(grants(entitlements, scope, now)).toBe(expected);
  });
});

describe("parseScope", () => {
  it.each(["all", "exam:jlpt", "exam:eiken", "level:n5", "mock:n1-12"])("accepts %s", (value) => {
    expect(parseScope(value)).toBe(value);
  });

  it.each(["", "level:n6", "level:N3", "mock:n3-1", "mock:n3", "all ", "exam:", "exam:unknown"])("rejects %j", (value) => {
    expect(parseScope(value)).toBeNull();
  });
});
