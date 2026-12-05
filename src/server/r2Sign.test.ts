import { describe, expect, it } from "vitest";
import { readR2SignConfig, signR2GetUrl, type SignedGet } from "./r2Sign";

const config = {
  accountId: "demo-account",
  accessKeyId: "AKIAEXAMPLEKEY",
  secretAccessKey: "secret-example-value",
  bucket: "gokaku-audio",
};

const get: SignedGet = { signedAt: new Date("2026-12-05T14:00:00Z"), expiresSeconds: 7200, cacheControl: "private, max-age=7200, immutable" };

describe("r2Sign", () => {
  it("returns null when R2 config is incomplete", async () => {
    expect(readR2SignConfig({})).toBeNull();
    expect(await signR2GetUrl("audio/jlpt/n3/listening/N3-LIS-0001.mp3", get, null)).toBeNull();
  });

  it("generates a SigV4 presigned GET URL that sets the response cache policy", async () => {
    const parsed = new URL((await signR2GetUrl("audio/jlpt/n3/listening/N3-LIS-0001.mp3", get, config))!);
    expect(parsed.origin).toBe("https://demo-account.r2.cloudflarestorage.com");
    expect(parsed.pathname).toBe("/gokaku-audio/audio/jlpt/n3/listening/N3-LIS-0001.mp3");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(parsed.searchParams.get("X-Amz-Date")).toBe("20261205T140000Z");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("7200");
    expect(parsed.searchParams.get("response-cache-control")).toBe("private, max-age=7200, immutable");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("signs the same URL for the same key and signing time, so the browser cache can reuse it", async () => {
    const first = await signR2GetUrl("audio/jlpt/n5/words/N5-WORD-0001.mp3", get, config);
    const second = await signR2GetUrl("audio/jlpt/n5/words/N5-WORD-0001.mp3", get, config);
    const later = await signR2GetUrl("audio/jlpt/n5/words/N5-WORD-0001.mp3", { ...get, signedAt: new Date("2026-12-05T15:00:00Z") }, config);
    expect(second).toBe(first);
    expect(later).not.toBe(first);
  });
});
