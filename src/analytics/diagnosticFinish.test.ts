import { describe, expect, it } from "vitest";
import {
  campaignLabel,
  claimTokenDigest,
  createClaimToken,
  decodeDiagnosticFinish,
  DIAGNOSTIC_FINISH_MAX_AGE_SECONDS,
  encodeDiagnosticFinish,
  networkGroup,
} from "./diagnosticFinish";

const now = new Date("2026-12-26T03:00:00Z");

describe("campaignLabel", () => {
  it("keeps plain campaign names in lower case", () => {
    expect(campaignLabel(" N2_Trial_01 ")).toBe("n2_trial_01");
  });

  it("groups missing and unusual names so nothing personal is stored", () => {
    expect(campaignLabel(null)).toBe("none");
    expect(campaignLabel("  ")).toBe("none");
    expect(campaignLabel("someone@example.com")).toBe("other");
    expect(campaignLabel("a".repeat(61))).toBe("other");
  });
});

describe("diagnostic finish cookie", () => {
  const expiresAt = Date.parse("2027-03-25T15:00:00Z") / 1000;
  const claim = "abcdefghijklmnopqrstuvwxyz012345";
  const finish = { finishedOn: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claimed: false, expiresAt, claim } as const;

  it("creates unique random claim tokens and 64-hex digests", () => {
    const first = createClaimToken();
    const second = createClaimToken();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{32,64}$/);
    expect(claimTokenDigest(first)).toMatch(/^[0-9a-f]{64}$/);
    expect(claimTokenDigest(first)).not.toContain(first);
  });

  it("keeps the one-time claim token only while unclaimed and strips it once claimed", () => {
    expect(JSON.parse(encodeDiagnosticFinish(finish))).toEqual({
      finished: "2026-12-26",
      campaign: "n2_trial_01",
      locale: "zh",
      claimed: false,
      expiresAt,
      claim,
    });
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(finish), now)).toEqual(finish);
    expect(JSON.parse(encodeDiagnosticFinish({ ...finish, claimed: true }))).toEqual({
      finished: "2026-12-26",
      campaign: "n2_trial_01",
      locale: "zh",
      claimed: true,
      expiresAt,
    });
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish({ ...finish, claimed: true }), now)).toEqual({
      ...finish,
      claimed: true,
      claim: null,
    });
  });

  it("treats legacy cookies without a claim token conservatively as already claimed with conservative expiry", () => {
    expect(decodeDiagnosticFinish(JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh" }), now)).toEqual({
      ...finish,
      claimed: true,
      claim: null,
    });
    expect(
      decodeDiagnosticFinish(
        JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claimed: false, expiresAt }),
        now,
      ),
    ).toEqual({
      ...finish,
      claimed: true,
      claim: null,
    });
  });

  it("ignores expired markers and invalid expiry dates", () => {
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(finish), new Date(expiresAt * 1000))).toBeNull();
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish({ ...finish, expiresAt: expiresAt + 86400 }), now)).toBeNull();
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish({ ...finish, expiresAt: expiresAt - 1 }), now)).toBeNull();
  });

  it("keeps a marker written on the afternoon of its finish date", () => {
    const laterNow = new Date("2026-12-26T23:59:59+09:00");
    const written = { ...finish, expiresAt: laterNow.getTime() / 1000 + DIAGNOSTIC_FINISH_MAX_AGE_SECONDS };
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(written), laterNow)).toEqual(written);
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(written), new Date("2027-03-26T23:59:58+09:00"))).toEqual(written);
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(written), new Date("2027-03-26T23:59:59+09:00"))).toBeNull();
  });

  it.each([
    undefined,
    "{broken",
    "null",
    JSON.stringify({ campaign: "n2_trial_01", locale: "zh" }),
    JSON.stringify({ finished: "2026-02-31", campaign: "n2_trial_01", locale: "zh" }),
    JSON.stringify({ finished: "2026-12-27", campaign: "n2_trial_01", locale: "zh" }),
    JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claimed: "user-id" }),
    JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claim: "too-short" }),
    JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh", claim: 12345 }),
    JSON.stringify({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "xx" }),
  ])("ignores %s", (raw) => {
    expect(decodeDiagnosticFinish(raw, now)).toBeNull();
  });
});

describe("networkGroup", () => {
  it("puts an address in one of 64 groups that change every day", () => {
    const groups = Array.from({ length: 30 }, (_, index) => networkGroup("203.0.113.7", `2026-12-${String(index + 1).padStart(2, "0")}`));
    for (const group of groups) {
      expect(group).toBeGreaterThanOrEqual(1);
      expect(group).toBeLessThanOrEqual(64);
    }
    expect(new Set(groups).size).toBeGreaterThan(5);
    expect(networkGroup("203.0.113.7", "2026-12-26")).toBe(networkGroup(" 203.0.113.7 ", "2026-12-26"));
  });

  it("keeps the addresses of one IPv6 customer together", () => {
    expect(networkGroup("2001:db8:1:2::1", "2026-12-26")).toBe(networkGroup("2001:db8:1:ffff::9", "2026-12-26"));
  });

  it("still returns a group without an address", () => {
    expect(networkGroup(null, "2026-12-26")).toBe(networkGroup("", "2026-12-26"));
  });
});
