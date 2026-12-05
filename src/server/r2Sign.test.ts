import { describe, expect, it } from "vitest";
import { readR2SignConfig, signR2GetUrl } from "./r2Sign";

describe("r2Sign", () => {
  it("returns null when R2 config is incomplete", async () => {
    expect(readR2SignConfig({})).toBeNull();
    expect(await signR2GetUrl("N3-LIS-0001.mp3", 300, null)).toBeNull();
  });

  it("generates a short-lived SigV4 presigned GET URL for R2", async () => {
    const url = await signR2GetUrl("N3-LIS-0001.mp3", 300, {
      accountId: "demo-account",
      accessKeyId: "AKIAEXAMPLEKEY",
      secretAccessKey: "secret-example-value",
      bucket: "gokaku-audio",
    });
    expect(url).not.toBeNull();
    const parsed = new URL(url!);
    expect(parsed.origin).toBe("https://demo-account.r2.cloudflarestorage.com");
    expect(parsed.pathname).toBe("/gokaku-audio/N3-LIS-0001.mp3");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });
});
