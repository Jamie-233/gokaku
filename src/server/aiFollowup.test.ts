import { describe, expect, it, vi } from "vitest";
import { AI_FOLLOWUP_FREE_DAILY, AI_FOLLOWUP_MAX_OUTPUT_TOKENS, AI_FOLLOWUP_PASS_DAILY, jstDayStart } from "@/ai/followup";
import { handleFollowup, type FollowupDeps } from "./aiFollowup";


const SECRET_EXPLANATION = "the answer is 2 because of grammar";

function deps(overrides: Partial<FollowupDeps> = {}): FollowupDeps & { reserve: ReturnType<typeof vi.fn>; finish: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn> } {
  return {
    enabled: async () => true,
    getUser: async () => ({ id: "user-1" }),
    loadQuestion: async () => ({
      scope: "level:n5",
      isFree: true,
      context: { stem: "stem", passage: null, choices: ["a", "b", "c", "d"], answer: 2, explanation: SECRET_EXPLANATION },
    }),
    hasAccess: async () => false,
    hasAnswered: async () => true,
    history: async () => [],
    generate: async function* () {
      yield { type: "text", text: "Because " };
      yield { type: "text", text: "of grammar." };
      yield { type: "usage", usage: { inputTokens: 120, outputTokens: 30 } };
    },
    now: () => new Date("2026-12-14T16:00:00Z"),
    ...overrides,
    reserve: vi.fn(overrides.reserve ?? (async () => ({ status: "ok", id: 7 }) as const)),
    finish: vi.fn(overrides.finish ?? (async () => {})),
    release: vi.fn(overrides.release ?? (async () => {})),
  };
}

function post(body: unknown = { questionId: "N5-GRA-0001", question: "Why not 3?", locale: "en" }): Request {
  return new Request("http://localhost/api/ai/followup", { method: "POST", body: JSON.stringify(body) });
}

describe("handleFollowup", () => {
  it("returns 404 when the flag is off", async () => {
    const d = deps({ enabled: async () => false });
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(404);
    expect(d.reserve).not.toHaveBeenCalled();
  });

  it("returns 401 for signed-out users", async () => {
    expect((await handleFollowup(post(), deps({ getUser: async () => null }))).status).toBe(401);
  });

  it("rejects empty and over-long questions", async () => {
    expect((await handleFollowup(post({ questionId: "N5-GRA-0001", question: " ", locale: "en" }), deps())).status).toBe(400);
    expect((await handleFollowup(post({ questionId: "N5-GRA-0001", question: "x".repeat(301), locale: "en" }), deps())).status).toBe(400);
  });

  it("returns 403 without the answer before the user has answered", async () => {
    const d = deps({ hasAnswered: async () => false });
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(403);
    const text = await response.text();
    expect(text).not.toContain(SECRET_EXPLANATION);
    expect(text).toContain("not_answered");
    expect(d.reserve).not.toHaveBeenCalled();
  });

  it("returns 403 for paid questions without a pass", async () => {
    const d = deps({
      loadQuestion: async () => ({ scope: "level:n3", isFree: false, context: { stem: "s", passage: null, choices: ["a"], answer: 1, explanation: "e" } }),
    });
    expect((await handleFollowup(post(), d)).status).toBe(403);
  });

  it("returns 402 when the free quota is used up", async () => {
    const d = deps({ reserve: async () => ({ status: "quota" }) });
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(402);
    expect(d.reserve).toHaveBeenCalledWith(expect.objectContaining({ limit: AI_FOLLOWUP_FREE_DAILY }));
  });

  it("returns 429 when a pass holder reaches the fair-use cap", async () => {
    const d = deps({ hasAccess: async () => true, reserve: async () => ({ status: "quota" }) });
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "fair_use" });
    expect(d.reserve).toHaveBeenCalledWith(expect.objectContaining({ limit: AI_FOLLOWUP_PASS_DAILY }));
  });

  it("returns 429 when the site-wide budget is spent", async () => {
    const response = await handleFollowup(post(), deps({ reserve: async () => ({ status: "site_cap" }) }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "site_cap" });
  });

  it("returns 429 when the reservation hits the per-question turn limit", async () => {
    const d = deps({ reserve: async () => ({ status: "turn_limit" }) });
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "turn_limit" });
    expect(d.reserve).toHaveBeenCalledWith(expect.objectContaining({ maxTurns: 3 }));
  });

  it("stops after three turns on one question", async () => {
    const turn = { question: "q", answer: "a" };
    expect((await handleFollowup(post(), deps({ history: async () => [turn, turn, turn] }))).status).toBe(429);
  });

  it("streams the answer and records token usage", async () => {
    const d = deps();
    const response = await handleFollowup(post(), d);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Followup-Id")).toBe("7");
    expect(await response.text()).toBe("Because of grammar.");
    expect(d.finish).toHaveBeenCalledWith(7, "Because of grammar.", { inputTokens: 120, outputTokens: 30 });
    expect(d.reserve).toHaveBeenCalledWith(expect.objectContaining({ dayStart: new Date("2026-12-14T15:00:00Z") }));
  });

  it("reserves the largest possible usage before asking the provider", async () => {
    const d = deps({ history: async () => [{ question: "なぜですか", answer: "文法です" }] });
    await (await handleFollowup(post(), d)).text();
    const { reservedUsage } = d.reserve.mock.calls[0][0];
    expect(reservedUsage.outputTokens).toBe(AI_FOLLOWUP_MAX_OUTPUT_TOKENS);
    expect(reservedUsage.inputTokens).toBeGreaterThan(Buffer.byteLength(`なぜですか文法です${SECRET_EXPLANATION}`));
  });

  it("releases the reservation when generation fails", async () => {
    const d = deps({
      generate: async function* () {
        yield* [];
        throw new Error("api down");
      },
    });
    const response = await handleFollowup(post(), d);
    await expect(response.text()).rejects.toThrow();
    expect(d.release).toHaveBeenCalledWith(7);
  });
});

describe("handleFollowup after the client disconnects", () => {
  it("keeps generating and records the full answer and usage", async () => {
    let resume = () => {};
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const d = deps({
      generate: async function* () {
        yield { type: "text", text: "Because " };
        await gate;
        yield { type: "text", text: "of grammar." };
        yield { type: "usage", usage: { inputTokens: 120, outputTokens: 30 } };
      },
    });
    const response = await handleFollowup(post(), d);
    const reader = response.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("Because ");
    await reader.cancel();
    resume();
    await vi.waitFor(() => expect(d.finish).toHaveBeenCalledWith(7, "Because of grammar.", { inputTokens: 120, outputTokens: 30 }));
    expect(d.release).not.toHaveBeenCalled();
  });

  it("keeps the row with an estimated usage when the provider fails after partial text", async () => {
    const d = deps({
      generate: async function* () {
        yield { type: "text", text: "Because " };
        throw new Error("connection reset");
      },
    });
    const response = await handleFollowup(post(), d);
    await expect(response.text()).rejects.toThrow();
    expect(d.release).not.toHaveBeenCalled();
    const [id, answer, usage] = d.finish.mock.calls[0];
    expect([id, answer]).toEqual([7, "Because "]);
    expect(usage.outputTokens).toBe("Because ".length);
    expect(usage.inputTokens).toBeGreaterThan(SECRET_EXPLANATION.length);
  });
});

describe("jstDayStart", () => {
  it("resets at midnight Japan time", () => {
    expect(jstDayStart(new Date("2026-12-14T14:59:59Z")).toISOString()).toBe("2026-12-13T15:00:00.000Z");
    expect(jstDayStart(new Date("2026-12-14T15:00:00Z")).toISOString()).toBe("2026-12-14T15:00:00.000Z");
  });
});
