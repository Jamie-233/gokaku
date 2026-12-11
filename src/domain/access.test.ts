import { describe, expect, it } from "vitest";
import { contentScope, grants, parseScope, type Entitlement } from "./access";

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
    ["an Eiken level covers its mocks", [{ scope: "level:eiken:pre2", expiresAt: null }], "mock:eiken-pre2-01", true],
    ["an Eiken level does not cover another Eiken level's mocks", [{ scope: "level:eiken:2", expiresAt: null }], "mock:eiken-pre2-01", false],
    ["a JLPT level does not cover Eiken mocks", [{ scope: "level:n3", expiresAt: null }], "mock:eiken-3-01", false],
    ["an exam pass covers that exam's mocks", [{ scope: "exam:toeic", expiresAt: null }], "mock:toeic-01", true],
    ["an exam pass does not cover another exam's mocks", [{ scope: "exam:jlpt", expiresAt: null }], "mock:toeic-01", false],
    ["an exam pass covers that exam's levels", [{ scope: "exam:eiken", expiresAt: null }], "level:eiken:1", true],
    ["one valid entitlement among expired ones is enough", [{ scope: "all", expiresAt: earlier }, { scope: "level:n3", expiresAt: null }], "level:n3", true],
  ])("%s", (_name, entitlements, scope, expected) => {
    expect(grants(entitlements, scope, now)).toBe(expected);
  });
});

describe("parseScope", () => {
  it.each(["all", "exam:jlpt", "exam:eiken", "level:n5", "mock:n1-12", "level:eiken:pre1", "mock:toeic-02", "mock:itpassport-01", "mock:eiken-3-04", "level:eiken:pre2plus", "mock:eiken-pre2plus-01"])("accepts %s", (value) => {
    expect(parseScope(value)).toBe(value);
  });

  it.each(["", "level:n6", "level:N3", "mock:n3-1", "mock:n3", "all ", "exam:", "exam:unknown", "level:toeic:all", "level:jlpt:n3", "level:eiken:5", "mock:eiken-01", "mock:toeic-all-01"])("rejects %j", (value) => {
    expect(parseScope(value)).toBeNull();
  });
});

describe("contentScope", () => {
  it.each([
    [{ exam: "jlpt", level: "n3" }, "level:n3"],
    [{ exam: "eiken", level: "pre2plus" }, "level:eiken:pre2plus"],
    [{ exam: "toeic", level: "all" }, "exam:toeic"],
    [{ exam: "itpassport", level: "all" }, "exam:itpassport"],
  ] as const)("asks for %o as %s", (place, scope) => {
    expect(contentScope(place)).toBe(scope);
    expect(parseScope(scope)).toBe(scope);
  });

  it("lets each exam pass open only its own content", () => {
    const toeicPass: Entitlement[] = [{ scope: "exam:toeic", expiresAt: null }];
    const jlptPass: Entitlement[] = [{ scope: "exam:jlpt", expiresAt: null }];
    expect(grants(toeicPass, contentScope({ exam: "toeic", level: "all" }), now)).toBe(true);
    expect(grants(jlptPass, contentScope({ exam: "toeic", level: "all" }), now)).toBe(false);
    expect(grants(toeicPass, contentScope({ exam: "jlpt", level: "n3" }), now)).toBe(false);
    expect(grants([{ scope: "level:n3", expiresAt: null }], contentScope({ exam: "jlpt", level: "n3" }), now)).toBe(true);
    expect(grants([{ scope: "exam:eiken", expiresAt: null }], contentScope({ exam: "eiken", level: "2" }), now)).toBe(true);
  });
});
