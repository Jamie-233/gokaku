import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { createTranslator } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SIGN_IN_LIMITS, SIGN_IN_WINDOW_SECONDS } from "@/auth/signInLimits";
import { routing } from "@/i18n/routing";
import type enMessages from "../../messages/en.json";
import { asRole, createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

type Answer = { data: unknown; error: { message: string; code?: string } | null };

const holder = vi.hoisted(() => ({
  rpc: null as ((name: string, args: Record<string, unknown>) => Promise<unknown>) | null,
  address: null as string | null,
  forwardedFor: null as string | null,
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("@/server/admin", () => ({
  createServiceClient: () =>
    holder.rpc && {
      rpc: (name: string, args: Record<string, unknown>) => ({ abortSignal: () => holder.rpc?.(name, args) }),
    },
}));
vi.mock("@/auth/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/auth/config")>()),
  supabaseServiceConfig: () => ({ serviceRoleKey: "service-role-key" }),
}));
vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () => ({ auth: { signInWithOtp: holder.signInWithOtp, verifyOtp: holder.verifyOtp } }),
}));
vi.mock("next/headers", () => ({
  headers: async () => {
    const values = new Headers();
    if (holder.address) values.set("x-vercel-forwarded-for", holder.address);
    if (holder.forwardedFor) values.set("x-forwarded-for", holder.forwardedFor);
    return values;
  },
}));

import { sendCode, verifyCode } from "@/auth/actions";

const EMAIL = "learner@example.com";
const ADDRESS = "203.0.113.7";
const WINDOW_MINUTES = SIGN_IN_WINDOW_SECONDS / 60;
const limited = { ok: false, error: "tooManyRequests", retryMinutes: WINDOW_MINUTES };
const reserve = "select public.reserve_sign_in_request(array[repeat('a', 64)], array[1], 60) as result";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from public.sign_in_requests");
  const service = pgliteServiceClient(db);
  holder.rpc = (name, args) => service.rpc(name, args);
  holder.address = ADDRESS;
  holder.forwardedFor = null;
  holder.signInWithOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  holder.verifyOtp.mockReset().mockResolvedValue({ data: { user: null }, error: { status: 403, code: "otp_expired" } });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function rows(): Promise<{ key_hash: string; requests: number }[]> {
  return (await db.query<{ key_hash: string; requests: number }>("select key_hash, requests from public.sign_in_requests order by requests, key_hash")).rows;
}

async function repeat<T>(times: number, run: () => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let index = 0; index < times; index += 1) results.push(await run());
  return results;
}

describe("access to sign_in_requests", () => {
  it("has row level security enabled", async () => {
    const { rows: security } = await db.query("select relrowsecurity from pg_class where oid = 'public.sign_in_requests'::regclass");
    expect(security).toEqual([{ relrowsecurity: true }]);
  });

  it.each(["anon", "authenticated"] as const)("is closed to %s", async (role) => {
    for (const statement of [
      "select * from public.sign_in_requests",
      "insert into public.sign_in_requests (key_hash, requests, expires_at) values (repeat('a', 64), 0, now())",
      "update public.sign_in_requests set requests = 0",
      "delete from public.sign_in_requests",
      reserve,
    ]) {
      await expect(asRole(db, role, null, (tx) => tx.query(statement))).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("lets the service role reserve", async () => {
    const results = await asRole(db, "service_role", null, async (tx) => [
      (await tx.query<{ result: unknown }>(reserve)).rows[0].result,
      (await tx.query<{ result: unknown }>(reserve)).rows[0].result,
    ]);
    expect(results).toEqual([{ status: "ok" }, { status: "limited", retry_after: 60 }]);
  });

  it("accepts nothing but a hash as the key", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("select public.reserve_sign_in_request(array['learner@example.com'], array[1], 60)")),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("requesting a code", () => {
  it("stops at the limit for one email and says when to try again", async () => {
    const results = await repeat(SIGN_IN_LIMITS.send.perEmail + 1, () => sendCode(EMAIL));
    expect(results.slice(0, -1).every((result) => result.ok)).toBe(true);
    expect(results.at(-1)).toEqual(limited);
    expect(holder.signInWithOtp).toHaveBeenCalledTimes(SIGN_IN_LIMITS.send.perEmail);
  });

  it("counts one email across addresses and spellings", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmail, () => sendCode(EMAIL));
    holder.address = "198.51.100.9";
    expect(await sendCode(" Learner@Example.com ")).toEqual(limited);
  });

  it("admits exactly the limit when requests arrive together", async () => {
    const results = await Promise.all(Array.from({ length: SIGN_IN_LIMITS.send.perEmail + 3 }, () => sendCode(EMAIL)));
    expect(results.filter((result) => result.ok)).toHaveLength(SIGN_IN_LIMITS.send.perEmail);
    expect(holder.signInWithOtp).toHaveBeenCalledTimes(SIGN_IN_LIMITS.send.perEmail);
  });

  it("lets a class behind one address sign in, up to the address limit", async () => {
    for (let index = 0; index < SIGN_IN_LIMITS.send.perAddress; index += 1) {
      expect(await sendCode(`student${index}@example.com`)).toEqual({ ok: true });
    }
    expect(await sendCode("one-more@example.com")).toEqual(limited);
    holder.address = "198.51.100.9";
    expect(await sendCode("one-more@example.com")).toEqual({ ok: true });
  }, 30_000);

  it("ignores an address the visitor can choose", async () => {
    await sendCode(EMAIL);
    const before = await rows();
    holder.forwardedFor = "198.51.100.200";
    await sendCode(EMAIL);
    expect((await rows()).map(({ key_hash }) => key_hash).sort()).toEqual(before.map(({ key_hash }) => key_hash).sort());
  });

  it("still limits the email when there is no visitor address", async () => {
    holder.address = null;
    const results = await repeat(SIGN_IN_LIMITS.send.perEmail + 1, () => sendCode(EMAIL));
    expect(results.at(-1)).toEqual(limited);
    expect(await rows()).toHaveLength(1);
  });

  it("keeps the existing answer when the sign-in service asks to wait", async () => {
    holder.signInWithOtp.mockResolvedValue({ data: {}, error: { status: 429, code: "over_email_send_rate_limit" } });
    expect(await sendCode(EMAIL)).toEqual({ ok: false, error: "rateLimited" });
  });

  it("does not count an invalid email", async () => {
    expect(await sendCode("not-an-email")).toEqual({ ok: false, error: "invalidEmail" });
    expect(await rows()).toEqual([]);
  });
});

describe("checking a code", () => {
  it("stops at the limit for one email without asking the sign-in service", async () => {
    const results = await repeat(SIGN_IN_LIMITS.verify.perEmail + 1, () => verifyCode(EMAIL, "123456", "ja"));
    expect(results.slice(0, -1).every((result) => !result.ok && result.error === "invalidCode")).toBe(true);
    expect(results.at(-1)).toEqual(limited);
    expect(holder.verifyOtp).toHaveBeenCalledTimes(SIGN_IN_LIMITS.verify.perEmail);
  });

  it("counts separately from requesting codes", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmail + 1, () => sendCode(EMAIL));
    holder.verifyOtp.mockResolvedValue({ data: { user: null }, error: null });
    expect(await verifyCode(EMAIL, "123456", "ja")).toEqual({ ok: true });
  });

  it("stops at the address limit across emails", async () => {
    await verifyCode(EMAIL, "123456", "ja");
    await db.query("update public.sign_in_requests set requests = $1", [SIGN_IN_LIMITS.verify.perAddress]);
    expect(await verifyCode("other@example.com", "123456", "ja")).toEqual(limited);
    expect(holder.verifyOtp).toHaveBeenCalledTimes(1);
  });
});

describe("window and stored data", () => {
  it("does not extend the wait or spend the address allowance while limited", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmail, () => sendCode(EMAIL));
    await db.exec("update public.sign_in_requests set expires_at = now() + interval '90 seconds'");
    expect(await repeat(3, () => sendCode(EMAIL))).toEqual(Array(3).fill({ ...limited, retryMinutes: 2 }));
    expect((await rows()).map(({ requests }) => requests)).toEqual([SIGN_IN_LIMITS.send.perEmail, SIGN_IN_LIMITS.send.perEmail]);
  });

  it("starts again after the window and removes old rows", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmail, () => sendCode(EMAIL));
    await verifyCode(EMAIL, "123456", "ja");
    await db.exec("update public.sign_in_requests set expires_at = now() - interval '1 second'");
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
    expect((await rows()).map(({ requests }) => requests)).toEqual([1, 1]);
  });

  it("stores neither the email nor the address, nor a hash that can be made without the key", async () => {
    await sendCode(EMAIL);
    const stored = JSON.stringify((await db.query("select * from public.sign_in_requests")).rows);
    const guesses = [EMAIL, ADDRESS, `email:${EMAIL}`, `address:${ADDRESS}`, `send:email:${EMAIL}`, `send:address:${ADDRESS}`];
    for (const guess of guesses) {
      expect(stored).not.toContain(guess);
      expect(stored).not.toContain(createHash("sha256").update(guess).digest("hex"));
    }
    expect(await rows()).toHaveLength(2);
  });
});

describe("when the count cannot be reached", () => {
  it.each<[string, () => Promise<Answer>]>([
    ["answers with an error", async () => ({ data: null, error: { message: `failed for ${EMAIL} from ${ADDRESS}`, code: "PGRST202" } })],
    ["does not answer", async () => ({ data: null, error: { message: "TimeoutError", code: "" } })],
    ["throws", () => Promise.reject(new Error(`failed for ${EMAIL} from ${ADDRESS}`))],
    ["answers with something else", async () => ({ data: null, error: null })],
  ])("keeps sign-in open if it %s, and logs no personal information", async (_case, answer) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.rpc = answer;
    holder.verifyOtp.mockResolvedValue({ data: { user: null }, error: null });
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
    expect(await verifyCode(EMAIL, "123456", "ja")).toEqual({ ok: true });
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain(EMAIL);
    expect(JSON.stringify(log.mock.calls)).not.toContain(ADDRESS);
  });
});

describe("message", () => {
  it.each(routing.locales)("tells a %s reader how long to wait", (locale) => {
    const messages = JSON.parse(readFileSync(path.join(process.cwd(), "messages", `${locale}.json`), "utf8")) as typeof enMessages;
    const t = createTranslator({ locale, messages, namespace: "account.errors" });
    expect(t("tooManyRequests", { minutes: 12 })).toContain("12");
  });
});
