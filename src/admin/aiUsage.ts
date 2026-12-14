import { AI_FOLLOWUP_SITE_DAILY_REQUESTS, AI_FOLLOWUP_SITE_DAILY_USD, jstDayStart } from "@/ai/followup";

export const AI_USAGE_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type AiUsageRow = { created_at: string; input_tokens: number; output_tokens: number; flagged: boolean };
export type AiPrices = { input: number; output: number };
export type AiUsageCap = { kind: "usd"; limit: number } | { kind: "requests"; limit: number };

export type AiUsageDay = {
  day: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  flagged: number;
  capUsed: number;
};

export function aiUsageSince(now: Date): Date {
  return new Date(jstDayStart(now).getTime() - (AI_USAGE_DAYS - 1) * DAY_MS);
}

export function aiUsageCap(prices: AiPrices | null): AiUsageCap {
  return prices ? { kind: "usd", limit: AI_FOLLOWUP_SITE_DAILY_USD } : { kind: "requests", limit: AI_FOLLOWUP_SITE_DAILY_REQUESTS };
}

function dayKey(timestamp: number): string {
  return new Date(timestamp + JST_OFFSET_MS).toISOString().slice(0, 10);
}

export function summarizeAiUsage(rows: readonly AiUsageRow[], prices: AiPrices | null, now: Date): AiUsageDay[] {
  const start = aiUsageSince(now).getTime();
  const days = new Map<string, AiUsageDay>();
  for (let index = AI_USAGE_DAYS - 1; index >= 0; index -= 1) {
    const day = dayKey(start + index * DAY_MS);
    days.set(day, { day, requests: 0, inputTokens: 0, outputTokens: 0, costUsd: prices ? 0 : null, flagged: 0, capUsed: 0 });
  }
  for (const row of rows) {
    const entry = days.get(dayKey(Date.parse(row.created_at)));
    if (!entry) continue;
    entry.requests += 1;
    entry.inputTokens += row.input_tokens;
    entry.outputTokens += row.output_tokens;
    if (row.flagged) entry.flagged += 1;
  }
  const cap = aiUsageCap(prices);
  return [...days.values()].map((entry) => {
    const costUsd = prices ? (entry.inputTokens * prices.input + entry.outputTokens * prices.output) / 1_000_000 : null;
    return { ...entry, costUsd, capUsed: (costUsd ?? entry.requests) / cap.limit };
  });
}
