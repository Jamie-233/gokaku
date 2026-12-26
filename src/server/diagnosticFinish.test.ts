import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  claimTokenDigest,
  decodeDiagnosticFinish,
  DIAGNOSTIC_FINISH_COOKIE,
  DIAGNOSTIC_FINISH_MAX_AGE_SECONDS,
} from "@/analytics/diagnosticFinish";
import { claimAccountDiagnostic, linkFinishedDiagnostic, retireDiagnosticFinish } from "./diagnosticFinish";

const state = vi.hoisted(() => ({
  cookie: null as string | null,
  expires: undefined as Date | undefined,
  createServiceClient: vi.fn(),
  rpc: vi.fn(),
  upsert: vi.fn(),
  writable: true,
}));

vi.mock("./admin", () => ({ createServiceClient: state.createServiceClient }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: state.cookie }),
    set: (name: string, value: string, options: { expires: Date }) => {
      expect(name).toBe(DIAGNOSTIC_FINISH_COOKIE);
      expect(state.writable).toBe(true);
      state.cookie = value;
      state.expires = options.expires;
    },
  }),
}));

const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
const now = Date.parse("2026-12-26T03:00:00Z");
const expiresAt = now / 1000 + DIAGNOSTIC_FINISH_MAX_AGE_SECONDS;
const claim = "abcdefghijklmnopqrstuvwxyz012345";
const finish = { finishedOn: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claimed: false, expiresAt, claim } as const;

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
  state.cookie = JSON.stringify({
    finished: finish.finishedOn,
    campaign: finish.campaign,
    locale: finish.locale,
    claimed: false,
    expiresAt,
    claim,
  });
  state.expires = undefined;
  state.writable = true;
  state.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  state.upsert.mockReset().mockResolvedValue({ error: null });
  state.createServiceClient.mockReset().mockReturnValue({
    rpc: state.rpc,
    from: () => ({ upsert: state.upsert }),
  });
  errorLog.mockClear();
});

describe("linking a diagnostic to an account", () => {
  it("sends only the digest, drops the token before response, keeps 90-day expiry, and blocks later claims", async () => {
    vi.setSystemTime(now + 86400000);
    await linkFinishedDiagnostic("user-1");
    state.writable = false;
    expect(state.rpc).toHaveBeenCalledExactlyOnceWith("claim_diagnostic_finish", {
      p_user_id: "user-1",
      p_claim_hash: claimTokenDigest(claim),
      p_finished_on: "2026-12-26",
      p_campaign: "n2_trial_01",
      p_locale: "zh",
    });
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({ ...finish, claimed: true, claim: null });
    expect(state.expires).toEqual(new Date(expiresAt * 1000));
    expect(state.cookie).not.toContain("user-1");
    expect(state.cookie).not.toContain(claim);
    await linkFinishedDiagnostic("user-2");
    expect(state.rpc).toHaveBeenCalledTimes(1);
  });

  it("retires the cookie when another tab already consumed the digest", async () => {
    state.rpc.mockResolvedValueOnce({ data: false, error: null });
    await linkFinishedDiagnostic("user-2");
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({ ...finish, claimed: true, claim: null });
    expect(state.cookie).not.toContain(claim);
  });

  it("leaves the token claimable after a failed save so the same account can retry", async () => {
    state.rpc.mockResolvedValueOnce({ data: null, error: { code: "57014" } });
    await linkFinishedDiagnostic("user-1");
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual(finish);
    await linkFinishedDiagnostic("user-1");
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({ ...finish, claimed: true, claim: null });
  });

  it("consumes the digest and retires the cookie on sign-out without renewing expiry", async () => {
    state.rpc.mockResolvedValueOnce({ data: null, error: { code: "57014" } });
    await linkFinishedDiagnostic("user-1");
    vi.setSystemTime(now + 86400000);
    await retireDiagnosticFinish();
    expect(state.upsert).toHaveBeenCalledExactlyOnceWith(
      { claim_hash: claimTokenDigest(claim), finished_on: "2026-12-26" },
      { onConflict: "claim_hash", ignoreDuplicates: true },
    );
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({ ...finish, claimed: true, claim: null });
    expect(state.expires).toEqual(new Date(expiresAt * 1000));
    await linkFinishedDiagnostic("user-2");
    expect(state.rpc).toHaveBeenCalledTimes(1);
  });

  it("still retires the cookie on sign-out when the database is unavailable", async () => {
    state.createServiceClient.mockReturnValue(null);
    await retireDiagnosticFinish();
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({ ...finish, claimed: true, claim: null });
    expect(state.expires).toEqual(new Date(expiresAt * 1000));
  });

  it("does not link a legacy cookie without a claim token", async () => {
    state.cookie = JSON.stringify({ finished: finish.finishedOn, campaign: finish.campaign, locale: finish.locale });
    expect(decodeDiagnosticFinish(state.cookie, new Date())).toEqual({
      finishedOn: "2026-12-26",
      campaign: "n2_trial_01",
      locale: "zh",
      claimed: true,
      expiresAt: Date.parse("2026-12-26T00:00:00+09:00") / 1000 + DIAGNOSTIC_FINISH_MAX_AGE_SECONDS,
      claim: null,
    });
    await linkFinishedDiagnostic("user-1");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("returns retry when the service throws and keeps identifiers and tokens out of logs", async () => {
    state.createServiceClient.mockImplementation(() => {
      throw new Error(`user-1 ${claim}`);
    });
    await expect(linkFinishedDiagnostic("user-1")).resolves.toBeUndefined();
    await expect(claimAccountDiagnostic("user-1", finish)).resolves.toBe("retry");
    const logged = errorLog.mock.calls.flat().join(" ");
    expect(logged).not.toContain("user-1");
    expect(logged).not.toContain(claim);
  });
});
