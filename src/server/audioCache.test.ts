import { describe, expect, it } from "vitest";
import { audioDelivery } from "./audioCache";

describe("audioDelivery", () => {
  it("signs every request in one hour with the same time, so repeat plays come from the browser cache", () => {
    const early = audioDelivery(new Date("2026-12-05T14:00:05Z"));
    const late = audioDelivery(new Date("2026-12-05T14:59:59Z"));
    expect(early.signed).toEqual(late.signed);
    expect(early.signed.signedAt.toISOString()).toBe("2026-12-05T14:00:00.000Z");
    expect(audioDelivery(new Date("2026-12-05T15:00:00Z")).signed.signedAt.toISOString()).toBe("2026-12-05T15:00:00.000Z");
  });

  it("caches the redirect only until the hour ends, and keeps the signed URL valid well past that", () => {
    const delivery = audioDelivery(new Date("2026-12-05T14:45:00Z"));
    expect(delivery.redirectCacheControl).toBe("private, max-age=900");
    const validUntil = delivery.signed.signedAt.getTime() + delivery.signed.expiresSeconds * 1000;
    expect(validUntil - new Date("2026-12-05T15:00:00Z").getTime()).toBe(3600 * 1000);
    expect(delivery.signed.cacheControl).toBe("private, max-age=7200, immutable");
  });
});
