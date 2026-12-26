import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

const LOCALE_ROOT = join(process.cwd(), "src/app/[locale]");
const PERSONAL_SEGMENTS = ["account", "login", "mistakes", "stats", "today", "unsubscribe"];

const personalPages = readdirSync(LOCALE_ROOT, { recursive: true, encoding: "utf8" }).filter(
  (file) => file.endsWith("page.tsx") && file.split("/").some((segment) => PERSONAL_SEGMENTS.includes(segment)),
);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("robots", () => {
  it("lets every crawler, including AI crawlers, read the public pages in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] },
      sitemap: "https://gokaku.me/sitemap.xml",
    });
  });

  it("blocks preview deployments", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it.each(personalPages)("keeps the personal page %s out of the index", (file) => {
    expect(readFileSync(join(LOCALE_ROOT, file), "utf8")).toContain("PRIVATE_PAGE");
  });

  it("keeps personal pages out of the sitemap", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const segments = (await sitemap()).flatMap(({ url }) => new URL(url).pathname.split("/"));
    for (const segment of PERSONAL_SEGMENTS) expect(segments).not.toContain(segment);
  });
});
