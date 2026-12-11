import { describe, expect, it, vi } from "vitest";
import { captureServerEvent, cleanProperties, posthogHosts, posthogKey, posthogRegion } from "./posthog";

const env = { NEXT_PUBLIC_POSTHOG_KEY: "phc_abc123" };

describe("posthog config", () => {
  it("accepts only project api keys", () => {
    expect(posthogKey({})).toBeNull();
    expect(posthogKey({ NEXT_PUBLIC_POSTHOG_KEY: "phx_secret" })).toBeNull();
    expect(posthogKey(env)).toBe("phc_abc123");
  });

  it("defaults to the us region", () => {
    expect(posthogRegion({})).toBe("us");
    expect(posthogRegion({ NEXT_PUBLIC_POSTHOG_REGION: "EU" })).toBe("eu");
    expect(posthogHosts("eu")).toEqual({
      ingest: "https://eu.i.posthog.com",
      assets: "https://eu-assets.i.posthog.com",
      ui: "https://eu.posthog.com",
    });
  });

  it("drops undefined and empty properties", () => {
    expect(cleanProperties({ a: 1, b: undefined, c: "", d: null, e: false })).toEqual({ a: 1, d: null, e: false });
  });
});

describe("captureServerEvent", () => {
  it("does nothing without a key", async () => {
    const fetchImpl = vi.fn();
    expect(await captureServerEvent("signed_up", "user-1", {}, fetchImpl as unknown as typeof fetch, {})).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts the event to the regional ingest host", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
    const ok = await captureServerEvent("purchase_completed", "user-1", { scope: "exam:jlpt", medium: undefined }, fetchImpl as unknown as typeof fetch, env);
    expect(ok).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://us.i.posthog.com/i/v0/e/");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      api_key: "phc_abc123",
      event: "purchase_completed",
      distinct_id: "user-1",
      properties: { scope: "exam:jlpt", $lib: "gokaku-server" },
    });
    expect(body.properties).not.toHaveProperty("medium");
  });

  it("reports failures without throwing", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await captureServerEvent("signed_up", "user-1", {}, failing as unknown as typeof fetch, env)).toBe(false);
    errors.mockRestore();
  });
});
