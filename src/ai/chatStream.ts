export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ChatUsage = { inputTokens: number; outputTokens: number };
export type ChatStreamEvent = { type: "text"; text: string } | { type: "usage"; usage: ChatUsage };

export type AiProviderConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  prices: { input: number; output: number } | null;
};

function parsePrice(value: string | undefined): number | null {
  if (!value) return null;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

export function aiProviderConfig(env: Record<string, string | undefined>): AiProviderConfig | null {
  const baseUrl = env.AI_API_BASE_URL?.trim();
  const apiKey = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  if (!baseUrl || !apiKey || !model) return null;
  const input = parsePrice(env.AI_INPUT_PRICE_PER_MTOK);
  const output = parsePrice(env.AI_OUTPUT_PRICE_PER_MTOK);
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiKey,
    model,
    prices: input !== null && output !== null ? { input, output } : null,
  };
}

function eventFromData(data: string): ChatStreamEvent[] {
  if (data === "[DONE]") return [];
  const payload = JSON.parse(data) as {
    choices?: { delta?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  };
  const events: ChatStreamEvent[] = [];
  const text = payload.choices?.[0]?.delta?.content;
  if (text) events.push({ type: "text", text });
  if (payload.usage) {
    events.push({
      type: "usage",
      usage: { inputTokens: payload.usage.prompt_tokens ?? 0, outputTokens: payload.usage.completion_tokens ?? 0 },
    });
  }
  return events;
}

export async function* parseChatStream(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (line.startsWith("data:")) yield* eventFromData(line.slice(5).trim());
    }
    if (done) return;
  }
}

export async function* streamChatCompletion(config: AiProviderConfig, messages: ChatMessage[], maxTokens: number): AsyncGenerator<ChatStreamEvent> {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      messages,
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    }),
  });
  if (!response.ok || !response.body) throw new Error(`chat completion failed: ${response.status}`);
  yield* parseChatStream(response.body);
}
