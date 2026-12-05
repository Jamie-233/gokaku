import type { SignedGet } from "./r2Sign.ts";

export const AUDIO_CACHE_WINDOW_SECONDS = 3600;

export type AudioDelivery = { signed: SignedGet; redirectCacheControl: string };

export function audioDelivery(now: Date, windowSeconds = AUDIO_CACHE_WINDOW_SECONDS): AudioDelivery {
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const windowStart = nowSeconds - (nowSeconds % windowSeconds);
  const lifetime = windowSeconds * 2;
  return {
    signed: {
      signedAt: new Date(windowStart * 1000),
      expiresSeconds: lifetime,
      cacheControl: `private, max-age=${lifetime}, immutable`,
    },
    redirectCacheControl: `private, max-age=${windowStart + windowSeconds - nowSeconds}`,
  };
}
