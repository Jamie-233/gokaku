import { describe, expect, it } from "vitest";
import { AI_USAGE_DAYS, aiUsageCap, summarizeAiUsage } from "./aiUsage";

const now = new Date("2026-12-14T03:00:00Z");

function row(created_at: string, input_tokens: number, output_tokens: number, flagged = false) {
  return { created_at, input_tokens, output_tokens, flagged };
}

describe("summarizeAiUsage", () => {
  it("groups requests by JST day, newest first, with empty days kept", () => {
    const days = summarizeAiUsage(
      [row("2026-12-13T16:00:00Z", 100, 50), row("2026-12-14T02:00:00Z", 200, 100, true), row("2026-12-13T14:00:00Z", 10, 10)],
      null,
      now,
    );
    expect(days).toHaveLength(AI_USAGE_DAYS);
    expect(days[0]).toEqual({ day: "2026-12-14", requests: 2, inputTokens: 300, outputTokens: 150, costUsd: null, flagged: 1, capUsed: 2 / 200 });
    expect(days[1]).toMatchObject({ day: "2026-12-13", requests: 1, inputTokens: 10 });
    expect(days.at(-1)?.day).toBe("2026-12-01");
  });

  it("prices tokens and measures the dollar cap when prices are set", () => {
    const [today] = summarizeAiUsage([row("2026-12-14T01:00:00Z", 1_000_000, 500_000)], { input: 0.5, output: 2 }, now);
    expect(today.costUsd).toBeCloseTo(1.5);
    expect(today.capUsed).toBeCloseTo(0.3);
  });

  it("drops rows older than the window", () => {
    const days = summarizeAiUsage([row("2026-11-01T00:00:00Z", 1, 1)], null, now);
    expect(days.every((day) => day.requests === 0)).toBe(true);
  });
});

describe("aiUsageCap", () => {
  it("falls back to the request cap without prices", () => {
    expect(aiUsageCap(null)).toEqual({ kind: "requests", limit: 200 });
    expect(aiUsageCap({ input: 1, output: 1 })).toEqual({ kind: "usd", limit: 5 });
  });
});
