import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cron } from "./cron/study-reminder/route";
import { POST as unsubscribe } from "./reminders/unsubscribe/route";

const fetchSpy = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("RESEND_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function cronRequest(authorization?: string) {
  return new Request("https://gokaku.me/api/cron/study-reminder", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("study reminder cron", () => {
  it("refuses to run without a configured secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await cron(cronRequest("Bearer anything"));
    expect(response.status).toBe(503);
  });

  it("rejects a wrong or missing secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await cron(cronRequest())).status).toBe(401);
    expect((await cron(cronRequest("Bearer wrong"))).status).toBe(401);
  });

  it("reports the database as unavailable without sending", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const response = await cron(cronRequest("Bearer s3cret"));
    expect(response.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("unsubscribe endpoint", () => {
  it("redirects a malformed token to the invalid page", async () => {
    const response = await unsubscribe(
      new Request("https://gokaku.me/api/reminders/unsubscribe?token=nope&locale=vi", { method: "POST" }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://gokaku.me/vi/unsubscribe?status=invalid");
  });

  it("accepts the one-click form post", async () => {
    const body = new URLSearchParams({ "List-Unsubscribe": "One-Click" });
    const response = await unsubscribe(
      new Request("https://gokaku.me/api/reminders/unsubscribe?token=00000000-0000-4000-8000-000000000001&locale=en", {
        method: "POST",
        body,
      }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://gokaku.me/unsubscribe?status=unavailable");
  });
});
