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
const STRANGER = "192.0.2.44";
const WINDOW_MINUTES = SIGN_IN_WINDOW_SECONDS / 60;
const limited = { ok: false, error: "tooManyRequests", retryMinutes: WINDOW_MINUTES };
const reserve = "select public.reserve_sign_in_request(array[repeat('a', 64)], array[1], 60) as result";
const giveBack = "select public.return_sign_in_request(jsonb_build_object(repeat('a', 64), now()))";
const refused = { data: {}, error: { status: 429, code: "over_email_send_rate_limit" } };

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

async function counts(): Promise<number[]> {
  return (await rows()).map(({ requests }) => requests);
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
      giveBack,
    ]) {
      await expect(asRole(db, role, null, (tx) => tx.query(statement))).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("lets the service role reserve", async () => {
    const results = await asRole(db, "service_role", null, async (tx) => [
      (await tx.query<{ result: unknown }>(reserve)).rows[0].result,
      (await tx.query<{ result: unknown }>(reserve)).rows[0].result,
    ]);
    expect(results).toEqual([
      { status: "ok", windows: { ["a".repeat(64)]: expect.any(String) } },
      { status: "limited", retry_after: 60 },
    ]);
  });

  it.each(["reserve_sign_in_request", "return_sign_in_request"])("does not let %s wait long for a lock", async (name) => {
    const { rows: settings } = await db.query<{ proconfig: string[] }>("select proconfig from pg_proc where proname = $1", [name]);
    expect(settings).toHaveLength(1);
    expect(settings[0].proconfig).toContain("lock_timeout=1s");
  });

  it("accepts nothing but a hash as the key", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("select public.reserve_sign_in_request(array['learner@example.com'], array[1], 60)")),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("requesting a code", () => {
  const { perEmailAndAddress, perEmail, perAddress } = SIGN_IN_LIMITS.send;

  it("stops one visitor at the limit for one email and says when to try again", async () => {
    const results = await repeat(perEmailAndAddress + 1, () => sendCode(EMAIL));
    expect(results.slice(0, -1).every((result) => result.ok)).toBe(true);
    expect(results.at(-1)).toEqual(limited);
    expect(await sendCode(" Learner@Example.com ")).toEqual(limited);
    expect(holder.signInWithOtp).toHaveBeenCalledTimes(perEmailAndAddress);
  });

  it("leaves the learner able to sign in after someone elsewhere used up their own limit", async () => {
    holder.address = STRANGER;
    expect((await repeat(perEmail * 2, () => sendCode(EMAIL))).at(-1)).toEqual(limited);
    holder.address = ADDRESS;
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
  });

  it("stops at the ceiling for one email across addresses", async () => {
    for (let index = 0; index < perEmail; index += 1) {
      holder.address = `198.51.100.${index}`;
      expect(await sendCode(EMAIL)).toEqual({ ok: true });
    }
    holder.address = ADDRESS;
    expect(await sendCode(EMAIL)).toEqual(limited);
    expect(await sendCode("other@example.com")).toEqual({ ok: true });
  });

  it("admits exactly the limit when requests arrive together", async () => {
    const results = await Promise.all(Array.from({ length: perEmailAndAddress + 3 }, () => sendCode(EMAIL)));
    expect(results.filter((result) => result.ok)).toHaveLength(perEmailAndAddress);
    expect(holder.signInWithOtp).toHaveBeenCalledTimes(perEmailAndAddress);
  });

  it("lets a class behind one address sign in, up to the address limit", async () => {
    for (let index = 0; index < perAddress; index += 1) {
      expect(await sendCode(`student${index}@example.com`)).toEqual({ ok: true });
    }
    expect(await sendCode("one-more@example.com")).toEqual(limited);
    holder.address = STRANGER;
    expect(await sendCode("one-more@example.com")).toEqual({ ok: true });
  }, 30_000);

  it("ignores an address the visitor can choose", async () => {
    await sendCode(EMAIL);
    const before = (await rows()).map(({ key_hash }) => key_hash).sort();
    holder.forwardedFor = "198.51.100.200";
    await sendCode(EMAIL);
    expect((await rows()).map(({ key_hash }) => key_hash).sort()).toEqual(before);
  });

  it("treats one IPv6 network as one visitor", async () => {
    holder.address = "2001:db8:1:2::1";
    await repeat(perEmailAndAddress, () => sendCode(EMAIL));
    holder.address = "2001:db8:1:2:ffff:ffff:ffff:ffff";
    expect(await sendCode(EMAIL)).toEqual(limited);
    holder.address = "2001:db8:1:3::1";
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
  });

  it.each([null, "unknown"])("keeps the strict limit for each email when the visitor address is %j", async (address) => {
    holder.address = address;
    const results = await repeat(perEmailAndAddress + 1, () => sendCode(EMAIL));
    expect(results.at(-1)).toEqual(limited);
    expect(await sendCode("other@example.com")).toEqual({ ok: true });
  });

  it("does not count an invalid email", async () => {
    expect(await sendCode("not-an-email")).toEqual({ ok: false, error: "invalidEmail" });
    expect(await rows()).toEqual([]);
  });
});

describe("a code that could not be sent", () => {
  const { perEmailAndAddress, perAddress } = SIGN_IN_LIMITS.send;

  it.each([
    ["is asked for too soon", refused, "rateLimited"],
    ["meets an outage", { data: {}, error: { status: 503, code: "unexpected_failure" } }, "failed"],
  ])("does not use up the email's allowance when it %s", async (_case, answer, error) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.signInWithOtp.mockResolvedValue(answer);
    const times = perEmailAndAddress + 2;
    expect(await repeat(times, () => sendCode(EMAIL))).toEqual(Array(times).fill({ ok: false, error }));
    expect(await counts()).toEqual([0, 0, times]);
    holder.signInWithOtp.mockResolvedValue({ data: {}, error: null });
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
    expect(await counts()).toEqual([1, 1, times + 1]);
  });

  it("still counts for the address, so refused requests cannot go on without end", async () => {
    holder.signInWithOtp.mockResolvedValue(refused);
    await repeat(perAddress, () => sendCode(EMAIL));
    expect(await sendCode(EMAIL)).toEqual(limited);
    expect(holder.signInWithOtp).toHaveBeenCalledTimes(perAddress);
  }, 30_000);

  it("stays counted when no address bounds the retries", async () => {
    holder.address = null;
    holder.signInWithOtp.mockResolvedValue(refused);
    await repeat(perEmailAndAddress, () => sendCode(EMAIL));
    expect(await sendCode(EMAIL)).toEqual(limited);
  });

  it("does not give back codes that were sent", async () => {
    await repeat(perEmailAndAddress - 1, () => sendCode(EMAIL));
    holder.signInWithOtp.mockResolvedValue(refused);
    await repeat(3, () => sendCode(EMAIL));
    holder.signInWithOtp.mockResolvedValue({ data: {}, error: null });
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
    expect(await sendCode(EMAIL)).toEqual(limited);
  });

  it.each([
    ["another window", "update public.sign_in_requests set requests = 3, expires_at = expires_at + interval '1 microsecond'", [3, 3, 3]],
    ["a count that is already zero", "update public.sign_in_requests set requests = 0", [0, 0, 0]],
    ["a row that is gone", "delete from public.sign_in_requests", []],
  ])("never takes from %s", async (_case, change, expected) => {
    holder.signInWithOtp.mockImplementation(async () => {
      await db.exec(change);
      return refused;
    });
    expect(await sendCode(EMAIL)).toEqual({ ok: false, error: "rateLimited" });
    expect(await counts()).toEqual(expected);
  });

  it("keeps its answer when the count cannot be given back, and logs no personal information", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const service = pgliteServiceClient(db);
    holder.signInWithOtp.mockResolvedValue(refused);
    for (const failure of [
      async () => ({ data: null, error: { message: `failed for ${EMAIL}`, code: "55P03" } }),
      () => Promise.reject(new Error(`failed for ${EMAIL}`)),
    ]) {
      holder.rpc = (name, args) => (name === "return_sign_in_request" ? failure() : service.rpc(name, args));
      expect(await sendCode(EMAIL)).toEqual({ ok: false, error: "rateLimited" });
    }
    expect(log.mock.calls).toEqual([
      ["sign-in request count not returned: 55P03"],
      ["sign-in request count not returned: no response"],
    ]);
  });
});

describe("checking a code", () => {
  const { perEmailAndAddress, perEmail, perAddress } = SIGN_IN_LIMITS.verify;

  it("counts wrong codes for good and stops without asking the sign-in service", async () => {
    const results = await repeat(perEmailAndAddress + 1, () => verifyCode(EMAIL, "123456", "ja"));
    expect(results.slice(0, -1).every((result) => !result.ok && result.error === "invalidCode")).toBe(true);
    expect(results.at(-1)).toEqual(limited);
    expect(holder.verifyOtp).toHaveBeenCalledTimes(perEmailAndAddress);
  });

  it("leaves the learner able to sign in after someone elsewhere used up their own limit", async () => {
    holder.address = STRANGER;
    expect((await repeat(perEmail * 2, () => verifyCode(EMAIL, "123456", "ja"))).at(-1)).toEqual(limited);
    holder.address = ADDRESS;
    holder.verifyOtp.mockResolvedValue({ data: { user: null }, error: null });
    expect(await verifyCode(EMAIL, "123456", "ja")).toEqual({ ok: true });
  });

  it("stops at the ceiling for one email across addresses", async () => {
    for (let index = 0; index < perEmail; index += 1) {
      holder.address = `198.51.100.${index}`;
      expect(await verifyCode(EMAIL, "123456", "ja")).toEqual({ ok: false, error: "invalidCode" });
    }
    holder.address = ADDRESS;
    expect(await verifyCode(EMAIL, "123456", "ja")).toEqual(limited);
    expect(holder.verifyOtp).toHaveBeenCalledTimes(perEmail);
  });

  it("counts separately from requesting codes", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmailAndAddress + 1, () => sendCode(EMAIL));
    holder.verifyOtp.mockResolvedValue({ data: { user: null }, error: null });
    expect(await verifyCode(EMAIL, "123456", "ja")).toEqual({ ok: true });
  });

  it("stops at the address limit across emails", async () => {
    await verifyCode(EMAIL, "123456", "ja");
    await db.query("update public.sign_in_requests set requests = $1", [perAddress]);
    expect(await verifyCode("other@example.com", "123456", "ja")).toEqual(limited);
    expect(holder.verifyOtp).toHaveBeenCalledTimes(1);
  });
});

describe("window and stored data", () => {
  it("does not extend the wait or spend the other allowances while limited", async () => {
    const { perEmailAndAddress } = SIGN_IN_LIMITS.send;
    await repeat(perEmailAndAddress, () => sendCode(EMAIL));
    await db.exec("update public.sign_in_requests set expires_at = now() + interval '90 seconds'");
    expect(await repeat(3, () => sendCode(EMAIL))).toEqual(Array(3).fill({ ...limited, retryMinutes: 2 }));
    expect(await counts()).toEqual([perEmailAndAddress, perEmailAndAddress, perEmailAndAddress]);
  });

  it("starts again after the window and removes old rows", async () => {
    await repeat(SIGN_IN_LIMITS.send.perEmailAndAddress, () => sendCode(EMAIL));
    await verifyCode(EMAIL, "123456", "ja");
    await db.exec("update public.sign_in_requests set expires_at = now() - interval '1 second'");
    expect(await sendCode(EMAIL)).toEqual({ ok: true });
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it("stores neither the email nor the address, nor a hash that can be made without the key", async () => {
    await sendCode(EMAIL);
    const stored = JSON.stringify((await db.query("select * from public.sign_in_requests")).rows);
    const guesses = [EMAIL, ADDRESS, `send email ${EMAIL}`, `send address ${ADDRESS}`];
    for (const guess of guesses) {
      expect(stored).not.toContain(guess);
      expect(stored).not.toContain(createHash("sha256").update(guess).digest("hex"));
    }
    expect(await rows()).toHaveLength(3);
  });
});

describe("when the count cannot be reached", () => {
  it.each<[string, () => Promise<Answer>]>([
    ["answers with an error", async () => ({ data: null, error: { message: `failed for ${EMAIL} from ${ADDRESS}`, code: "PGRST202" } })],
    ["waits too long for a lock", async () => ({ data: null, error: { message: "canceling statement due to lock timeout", code: "55P03" } })],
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
