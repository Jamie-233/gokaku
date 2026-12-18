import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";
import { ATTRIBUTION_COOKIE, decodeAttribution } from "./analytics/attribution";

function request(path: string, language = "zh-CN", cookie = "") {
  return proxy(new NextRequest(`https://gokaku.me${path}`, {
    headers: { "accept-language": language, cookie },
  }));
}

describe("language of a shared URL", () => {
  it.each(["/jlpt", "/jlpt/n2", "/jlpt/n5/practice/voc", "/toeic/practice/part-5", "/jlpt/n3/grammar", "/jlpt/textbooks/jlpt-core", "/toeic", "/pricing", "/terms", "/privacy"])(
    "keeps the English link %s even with a different language cookie",
    async (path) => {
      const response = await request(`${path}?utm_source=x`, "zh-CN", "NEXT_LOCALE=vi");
      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-rewrite")).toBe(`https://gokaku.me/en${path}?utm_source=x`);
      expect(decodeAttribution(response.cookies.get(ATTRIBUTION_COOKIE)?.value)).toMatchObject({ source: "x", landing: path });
    },
  );

  it.each(["/zh/jlpt", "/vi/toeic", "/ja/jlpt/n1", "/jlpt/n4", "/zh"])(
    "uses the page language alternates without a second set in HTTP headers for %s",
    async (path) => {
      const response = await request(path, "en");
      expect(response.status).toBe(200);
      expect(response.headers.get("link")).toBeNull();
    },
  );

  it("preserves the root language preference and manual English switch", async () => {
    expect((await request("/")).headers.get("location")).toBe("https://gokaku.me/zh");
    expect((await request("/", "vi", "NEXT_LOCALE=en")).status).toBe(200);
    const switched = await request("/en/jlpt?utm_source=x", "vi", "NEXT_LOCALE=ja");
    expect(switched.headers.get("location")).toBe("https://gokaku.me/jlpt?utm_source=x");
    expect(switched.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });
});
