import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const session = vi.hoisted(() => ({ configured: true, error: null as { code: string } | null, recorded: [] as unknown[] }));

vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () =>
    session.configured
      ? {
          auth: {
            exchangeCodeForSession: async () =>
              session.error
                ? { data: { user: null }, error: session.error }
                : { data: { user: { id: "user-1", app_metadata: { provider: "google" } } }, error: null },
          },
        }
      : null,
}));
vi.mock("@/server/attribution", () => ({
  recordSignIn: async (...args: unknown[]) => {
    session.recorded.push(args);
  },
}));

const NEXT = "/zh/pricing?exam=jlpt&plan=cycle";

async function callback(params: Record<string, string | undefined>) {
  const url = new URL("https://gokaku.me/api/auth/callback");
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  const response = await GET(new NextRequest(url));
  return new URL(response.headers.get("location")!);
}

beforeEach(() => {
  session.configured = true;
  session.error = null;
  session.recorded = [];
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("return from a sign-in provider", () => {
  it("continues to the page the learner was going to", async () => {
    const target = await callback({ next: NEXT, code: "ok" });
    expect(target.href).toBe(`https://gokaku.me${NEXT}`);
    expect(session.recorded).toEqual([[{ id: "user-1", app_metadata: { provider: "google" } }, "google", "zh"]]);
  });

  it.each(["zh", "vi"])("returns the %s diagnostic learner to their mistakes after OAuth", async (locale) => {
    const next = `/${locale}/jlpt/mistakes`;
    const target = await callback({ next, code: "ok" });
    expect(target.pathname).toBe(next);
    expect(session.recorded).toEqual([[{ id: "user-1", app_metadata: { provider: "google" } }, "google", locale]]);
  });

  it.each([
    { reason: "the provider refused", params: { error: "access_denied" }, state: {} },
    { reason: "the code is rejected", params: { code: "used" }, state: { error: { code: "flow_state_expired" } } },
    { reason: "sign-in is not configured", params: { code: "ok" }, state: { configured: false } },
  ])("ends on the login page with the destination kept when $reason", async ({ params, state }) => {
    Object.assign(session, state);
    const target = await callback({ next: NEXT, ...params });
    expect(target.pathname).toBe("/zh/login");
    expect(target.searchParams.get("login")).toBe("failed");
    expect(target.searchParams.get("next")).toBe(NEXT);
    expect(session.recorded).toEqual([]);
  });

  it("never leaves the site", async () => {
    const target = await callback({ next: "//evil.example", error: "access_denied" });
    expect(target.origin).toBe("https://gokaku.me");
    expect(target.pathname).toBe("/login");
    expect(target.searchParams.get("next")).toBe("/account");
  });
});
