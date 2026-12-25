import { describe, expect, it } from "vitest";
import { campaignLabel, decodeDiagnosticFinish, encodeDiagnosticFinish, networkGroup } from "./diagnosticFinish";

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
  const finish = { finishedOn: "2026-12-26", campaign: "n2_trial_01", locale: "zh" } as const;

  it("holds only the date, campaign and language", () => {
    expect(JSON.parse(encodeDiagnosticFinish(finish))).toEqual({ finished: "2026-12-26", campaign: "n2_trial_01", locale: "zh" });
    expect(decodeDiagnosticFinish(encodeDiagnosticFinish(finish), now)).toEqual(finish);
  });

  it.each([
    undefined,
    "{broken",
    "null",
    JSON.stringify({ campaign: "n2_trial_01", locale: "zh" }),
    JSON.stringify({ finished: "2026-02-31", campaign: "n2_trial_01", locale: "zh" }),
    JSON.stringify({ finished: "2026-12-27", campaign: "n2_trial_01", locale: "zh" }),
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
