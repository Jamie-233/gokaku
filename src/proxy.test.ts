import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";
import { ATTRIBUTION_COOKIE, decodeAttribution } from "./analytics/attribution";
import { LANGUAGE_CHOICE_COOKIE } from "./i18n/visitorLanguage";

const ORIGIN = "https://gokaku.me";

type Visit = { language?: string | null; cookie?: string; method?: string; from?: "same-origin" | "cross-site" | "none" };

function visit(path: string, { language = "zh-CN,zh;q=0.9", cookie = "", method = "GET", from }: Visit = {}) {
  const headers = new Headers({ cookie });
  if (language !== null) headers.set("accept-language", language);
  if (from) headers.set("sec-fetch-site", from);
  return proxy(new NextRequest(`${ORIGIN}${path}`, { headers, method }));
}

async function follow(path: string, options: Visit = {}) {
  const cookies = new Map((options.cookie ?? "").split("; ").filter(Boolean).map((pair) => pair.split("=") as [string, string]));
  const visited = [path];
  while (visited.length < 6) {
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await visit(visited.at(-1)!, { ...options, cookie });
    for (const { name, value } of response.cookies.getAll()) cookies.set(name, value);
    const location = response.headers.get("location");
    if (!location) return { visited, cookies };
    visited.push(location.replace(ORIGIN, ""));
  }
  throw new Error(`redirect loop: ${visited.join(" -> ")}`);
}

describe("a Chinese browser that opened an English page first", () => {
  it("still gets Chinese at the root afterwards", async () => {
    const { cookies } = await follow("/jlpt");
    const remembered = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    expect((await follow("/", { cookie: remembered })).visited).toEqual(["/", "/zh"]);
  });

  it("is not held in English by the language cookie stored by earlier versions", async () => {
    expect((await follow("/", { cookie: "NEXT_LOCALE=en" })).visited).toEqual(["/", "/zh"]);
  });

  it.each(["/", "/jlpt", "/zh", "/vi/toeic", "/pricing", "/today"])("stores no language by viewing %s", async (path) => {
    const { cookies } = await follow(path);
    expect([...cookies.keys()]).toEqual([ATTRIBUTION_COOKIE]);
  });
});

describe("language of a shared URL", () => {
  it.each(["/jlpt", "/jlpt/n2", "/jlpt/n5/practice/voc", "/toeic/practice/part-5", "/jlpt/n3/grammar", "/jlpt/textbooks/jlpt-core", "/toeic", "/pricing", "/terms", "/privacy", "/tokushoho"])(
    "keeps the English link %s for a foreign browser and an earlier choice",
    async (path) => {
      const response = await visit(`${path}?utm_source=x`, { cookie: `${LANGUAGE_CHOICE_COOKIE}=vi` });
      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-rewrite")).toBe(`${ORIGIN}/en${path}?utm_source=x`);
      expect(decodeAttribution(response.cookies.get(ATTRIBUTION_COOKIE)?.value)).toMatchObject({ source: "x", landing: path });
    },
  );

  it.each(["/zh/jlpt", "/vi/toeic", "/ja/jlpt/n1", "/jlpt/n4", "/zh", "/ja/account"])(
    "serves %s in its own language without a second set of alternates in HTTP headers",
    async (path) => {
      const response = await visit(path, { language: "en", cookie: `${LANGUAGE_CHOICE_COOKIE}=en` });
      expect(response.status).toBe(200);
      expect(response.headers.get("link")).toBeNull();
    },
  );
});

describe("pages in the visitor's language", () => {
  it.each(["/today", "/account", "/mistakes", "/login"])("sends %s to the browser language", async (path) => {
    expect((await follow(path)).visited).toEqual([path, `/zh${path}`]);
  });

  it("keeps the query string", async () => {
    expect((await visit("/?exam=jlpt&level=n1")).headers.get("location")).toBe(`${ORIGIN}/zh?exam=jlpt&level=n1`);
    expect((await visit("/login?next=%2Faccount%3Ftab%3D1")).headers.get("location")).toBe(`${ORIGIN}/zh/login?next=%2Faccount%3Ftab%3D1`);
  });

  it("puts an explicit choice before the browser language", async () => {
    expect((await follow("/", { cookie: `${LANGUAGE_CHOICE_COOKIE}=vi` })).visited).toEqual(["/", "/vi"]);
    expect((await follow("/", { cookie: `${LANGUAGE_CHOICE_COOKIE}=en` })).visited).toEqual(["/"]);
    expect((await follow("/account", { cookie: `${LANGUAGE_CHOICE_COOKIE}=en` })).visited).toEqual(["/account"]);
  });

  it("ignores a choice that is not a site language", async () => {
    expect((await follow("/", { cookie: `${LANGUAGE_CHOICE_COOKIE}=constructor` })).visited).toEqual(["/", "/zh"]);
  });

  it.each([null, "", "*", "fr-FR,fr;q=0.9"])("gives English at the root for accept-language %s", async (language) => {
    expect((await follow("/", { language })).visited).toEqual(["/"]);
  });

  it("does not redirect a form submission", async () => {
    expect((await visit("/account", { method: "POST" })).headers.get("location")).toBeNull();
  });
});

describe("the /en prefix", () => {
  it.each(["same-origin", "none"] as const)("counts as a choice when opened from the menu or the address bar (%s)", async (from) => {
    const { visited, cookies } = await follow("/en?exam=toeic", { from });
    expect(visited).toEqual(["/en?exam=toeic", "/?exam=toeic"]);
    expect(cookies.get(LANGUAGE_CHOICE_COOKIE)).toBe("en");
  });

  it("replaces an earlier choice and keeps the page", async () => {
    const { visited, cookies } = await follow("/en/jlpt?utm_source=x", { from: "same-origin", cookie: `${LANGUAGE_CHOICE_COOKIE}=ja` });
    expect(visited).toEqual(["/en/jlpt?utm_source=x", "/jlpt?utm_source=x"]);
    expect(cookies.get(LANGUAGE_CHOICE_COOKIE)).toBe("en");
  });

  it("is not a choice when another site links to it", async () => {
    const { visited, cookies } = await follow("/en/jlpt", { from: "cross-site" });
    expect(visited).toEqual(["/en/jlpt", "/jlpt"]);
    expect(cookies.has(LANGUAGE_CHOICE_COOKIE)).toBe(false);
  });
});

describe("redirect loops", () => {
  it.each(["/", "/en", "/EN", "/ZH", "/zh/", "/en/account", "/today/", "/unknown", "/zh/zh"])("reaches a page from %s", async (path) => {
    for (const chosen of ["", "en", "zh", "ja", "vi"]) {
      for (const from of ["same-origin", "cross-site"] as const) {
        const cookie = chosen && `${LANGUAGE_CHOICE_COOKIE}=${chosen}`;
        expect((await follow(path, { cookie, from })).visited.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it("does not add a second prefix to an upper-case language", async () => {
    expect((await follow("/ZH/jlpt")).visited).toEqual(["/ZH/jlpt", "/zh/jlpt"]);
  });
});
