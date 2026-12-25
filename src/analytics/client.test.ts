import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYTICS_OPT_OUT_KEY, analyticsEnabled, excludeThisBrowser, reportDiagnosticFinish } from "./client";

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
}

describe("analytics opt-out", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_abc123");
    vi.stubGlobal("window", { localStorage: memoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is enabled with a key and no opt-out flag", () => {
    expect(analyticsEnabled()).toBe(true);
  });

  it("stays disabled in a browser that opened the admin console", () => {
    excludeThisBrowser();
    expect(window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY)).toBe("1");
    expect(analyticsEnabled()).toBe(false);
  });

  it("is disabled without a key", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    expect(analyticsEnabled()).toBe(false);
  });
});

describe("reportDiagnosticFinish", () => {
  const send = vi.fn(async () => new Response(null, { status: 204 }));

  beforeEach(() => {
    send.mockClear();
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("window", { localStorage: memoryStorage(), location: { search: "?utm_source=zhihu&utm_campaign=n2_trial_01" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends only the language and the campaign of the open page", () => {
    reportDiagnosticFinish("zh");
    expect(send).toHaveBeenCalledExactlyOnceWith("/api/diagnostic/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: "zh", campaign: "n2_trial_01" }),
      keepalive: true,
    });
  });

  it("does not report from the owner's browser and survives a failed request", async () => {
    send.mockRejectedValueOnce(new Error("offline"));
    reportDiagnosticFinish("vi");
    await Promise.resolve();
    excludeThisBrowser();
    reportDiagnosticFinish("vi");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
