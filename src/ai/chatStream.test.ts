import { describe, expect, it } from "vitest";
import { aiProviderConfig, parseChatStream, type ChatStreamEvent } from "./chatStream";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe("aiProviderConfig", () => {
  const complete = { AI_API_BASE_URL: "https://llm.example/v1/", AI_API_KEY: "k", AI_MODEL: "m" };

  it("is off when any connection setting is missing", () => {
    expect(aiProviderConfig({})).toBeNull();
    expect(aiProviderConfig({ ...complete, AI_API_KEY: "" })).toBeNull();
    expect(aiProviderConfig({ ...complete, AI_MODEL: undefined })).toBeNull();
  });

  it("falls back to a request-count cap when prices are unset", () => {
    expect(aiProviderConfig(complete)).toEqual({ baseUrl: "https://llm.example/v1", apiKey: "k", model: "m", prices: null });
    expect(aiProviderConfig({ ...complete, AI_INPUT_PRICE_PER_MTOK: "0.1", AI_OUTPUT_PRICE_PER_MTOK: "0.5" })?.prices).toEqual({ input: 0.1, output: 0.5 });
    expect(aiProviderConfig({ ...complete, AI_INPUT_PRICE_PER_MTOK: "0.1" })?.prices).toBeNull();
  });
});

describe("parseChatStream", () => {
  it("yields text deltas and the final usage across chunk boundaries", async () => {
    const events: ChatStreamEvent[] = [];
    const body = streamOf([
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"de',
      'lta":{"content":"lo"}}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":3}}\n\ndata: [DONE]\n\n',
    ]);
    for await (const event of parseChatStream(body)) events.push(event);
    expect(events).toEqual([
      { type: "text", text: "Hel" },
      { type: "text", text: "lo" },
      { type: "usage", usage: { inputTokens: 12, outputTokens: 3 } },
    ]);
  });
});
