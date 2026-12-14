import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, isAdminPath, legacyAdminTarget } from "./routes";

describe("isAdminPath", () => {
  it("matches the admin console and its sections", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/import")).toBe(true);
  });

  it("leaves other paths that only start with the same letters to the site", () => {
    expect(isAdminPath("/administration")).toBe(false);
    expect(isAdminPath("/zh/admin")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
  });
});

describe("legacyAdminTarget", () => {
  it("sends the old localized admin pages to the console", () => {
    expect(legacyAdminTarget("/zh/admin/import")).toBe("/admin/import");
    expect(legacyAdminTarget("/vi/admin")).toBe("/admin");
    expect(legacyAdminTarget("/en/admin/users")).toBe("/admin/users");
  });

  it("ignores paths outside a locale admin prefix", () => {
    expect(legacyAdminTarget("/zh/jlpt")).toBeNull();
    expect(legacyAdminTarget("/fr/admin")).toBeNull();
    expect(legacyAdminTarget("/admin")).toBeNull();
    expect(legacyAdminTarget("/zh/administration")).toBeNull();
  });
});

describe("ADMIN_SECTIONS", () => {
  it("lists every section under the console path", () => {
    expect(ADMIN_SECTIONS.map((section) => section.href)).toEqual([
      "/admin",
      "/admin/questions",
      "/admin/study",
      "/admin/import",
      "/admin/tts",
      "/admin/growth",
      "/admin/ai",
      "/admin/users",
      "/admin/social",
      "/admin/schedule",
    ]);
  });
});
