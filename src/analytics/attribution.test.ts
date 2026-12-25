import { describe, expect, it } from "vitest";
import { campaignParams, channelOf, countryCode, decodeAttribution, encodeAttribution, firstTouch } from "./attribution";

const now = new Date("2026-12-11T00:00:00.000Z");

describe("firstTouch", () => {
  it("uses utm parameters when present", () => {
    const touch = firstTouch(
      new URL("https://gokaku.me/ja/jlpt/n3?utm_source=X&utm_medium=Social&utm_campaign=daily&utm_content=n3-voc"),
      "https://t.co/abc",
      "jp",
      now,
    );
    expect(touch).toEqual({
      source: "x",
      medium: "social",
      campaign: "daily",
      content: "n3-voc",
      term: null,
      referrer: "t.co",
      landing: "/ja/jlpt/n3",
      country: "JP",
      at: now.toISOString(),
    });
  });

  it("classifies search engines as organic and other sites as referral", () => {
    expect(firstTouch(new URL("https://gokaku.me/"), "https://www.google.co.jp/", null, now)).toMatchObject({ source: "google.co.jp", medium: "organic" });
    expect(firstTouch(new URL("https://gokaku.me/"), "https://www.reddit.com/r/LearnJapanese", null, now)).toMatchObject({ source: "reddit.com", medium: "referral" });
  });

  it("treats same-site and missing referrers as direct", () => {
    expect(firstTouch(new URL("https://gokaku.me/en"), "https://gokaku.me/ja", null, now)).toMatchObject({ source: "direct", medium: null, referrer: null });
    expect(firstTouch(new URL("https://gokaku.me/en"), null, null, now)).toMatchObject({ source: "direct", medium: null });
    expect(firstTouch(new URL("https://gokaku.me/en"), "not a url", null, now)).toMatchObject({ source: "direct" });
  });

  it("keeps the utm medium empty when only a utm source is given", () => {
    expect(firstTouch(new URL("https://gokaku.me/?utm_source=newsletter"), "https://mail.google.com/", null, now)).toMatchObject({
      source: "newsletter",
      medium: null,
    });
  });

  it("truncates long values", () => {
    const touch = firstTouch(new URL(`https://gokaku.me/?utm_source=${"a".repeat(150)}`), null, null, now);
    expect(touch.source).toHaveLength(100);
  });
});

describe("attribution cookie", () => {
  it("round-trips through encode and decode", () => {
    const touch = firstTouch(new URL("https://gokaku.me/vi?utm_source=facebook&utm_campaign=tết"), null, null, now);
    expect(decodeAttribution(encodeAttribution(touch))).toEqual(touch);
  });

  it("rejects malformed or incomplete values", () => {
    expect(decodeAttribution(undefined)).toBeNull();
    expect(decodeAttribution("{broken")).toBeNull();
    expect(decodeAttribution(JSON.stringify({ source: "x" }))).toBeNull();
    expect(decodeAttribution(JSON.stringify({ source: "", at: now.toISOString() }))).toBeNull();
  });

  it("drops non-string fields", () => {
    const decoded = decodeAttribution(JSON.stringify({ source: "x", medium: 3, at: now.toISOString() }));
    expect(decoded).toMatchObject({ source: "x", medium: null, landing: "/" });
  });
});

describe("channelOf", () => {
  it("joins source and medium", () => {
    expect(channelOf({ source: "x", medium: "social" })).toBe("x / social");
    expect(channelOf({ source: "direct", medium: null })).toBe("direct");
    expect(channelOf(null)).toBe("unknown");
  });
});

describe("countryCode", () => {
  it("accepts two-letter codes and rejects unknown or malformed values", () => {
    expect(countryCode("us")).toBe("US");
    expect(countryCode("XX")).toBeNull();
    expect(countryCode("USA")).toBeNull();
    expect(countryCode(null)).toBeNull();
  });
});

describe("campaignParams", () => {
  const moved = (from: string, referrer: string | null) => {
    const first = firstTouch(new URL(from), referrer, null, now);
    const link = new URL("https://gokaku.me/vi/login");
    for (const [key, value] of Object.entries(campaignParams(first))) link.searchParams.set(key, value);
    return { first, again: firstTouch(link, null, null, now) };
  };

  it.each([
    ["https://gokaku.me/vi/jlpt/n2/diagnostic?utm_source=facebook&utm_medium=organic_social&utm_campaign=n2_trial_01&utm_content=post_2&utm_term=n2", "https://l.facebook.com/"],
    ["https://gokaku.me/vi/jlpt/n2/diagnostic?utm_source=zalo", null],
    ["https://gokaku.me/vi/jlpt/n2/diagnostic", "https://l.instagram.com/"],
    ["https://gokaku.me/vi/jlpt/n2/diagnostic", null],
  ])("lets another browser record the same source as %s", (from, referrer) => {
    const { first, again } = moved(from, referrer);
    for (const key of ["source", "medium", "campaign", "content", "term"] as const) expect(again[key]).toBe(first[key]);
  });

  it("adds nothing for direct visits and missing records", () => {
    expect(campaignParams(firstTouch(new URL("https://gokaku.me/"), null, null, now))).toEqual({});
    expect(campaignParams(null)).toEqual({});
  });
});
