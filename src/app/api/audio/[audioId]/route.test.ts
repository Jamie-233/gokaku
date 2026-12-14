import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  hasAccess: false,
  signedUrl: "https://r2.example/signed.mp3" as string | null,
  questions: [] as { id: string; is_free: boolean; audio_id: string | null; group_id: string | null; is_active: boolean }[],
  passages: [] as { id: string; audio_id: string | null }[],
  mockQuestions: [] as { question_id: string; mock_id: string; mock_is_active: boolean }[],
  mockActiveFilterSeen: false,
}));

vi.mock("@/server/access", () => ({
  getSignedInUser: async () => state.user,
  hasAccess: async () => state.hasAccess,
}));

vi.mock("@/server/r2Sign", () => ({
  signR2GetUrl: async () => state.signedUrl,
}));

vi.mock("@/server/admin", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === "questions") {
        let eqAudio: string | null = null;
        let inGroups: string[] | null = null;
        let onlyActive = false;
        const builder = {
          select: () => builder,
          eq: (column: string, value: unknown) => {
            if (column === "audio_id") eqAudio = String(value);
            if (column === "is_active") onlyActive = Boolean(value);
            return builder;
          },
          in: (column: string, values: string[]) => {
            if (column === "group_id") inGroups = values;
            return builder;
          },
          then: (resolve: (value: { data: { id: string; is_free: boolean }[] }) => void) => {
            const matched = state.questions.filter((q) => {
              if (onlyActive && !q.is_active) return false;
              if (eqAudio !== null && q.audio_id !== eqAudio) return false;
              if (inGroups !== null && (!q.group_id || !inGroups.includes(q.group_id))) return false;
              return true;
            });
            resolve({ data: matched.map(({ id, is_free }) => ({ id, is_free })) });
          },
        };
        return builder;
      }
      if (table === "passages") {
        let orClause = "";
        const builder = {
          select: () => builder,
          or: (clause: string) => {
            orClause = clause;
            return builder;
          },
          then: (resolve: (value: { data: { id: string }[] }) => void) => {
            const matched = state.passages.filter(
              (p) => orClause.includes(`id.eq.${p.id}`) || (p.audio_id !== null && orClause.includes(`audio_id.eq.${p.audio_id}`)),
            );
            resolve({ data: matched.map(({ id }) => ({ id })) });
          },
        };
        return builder;
      }
      if (table === "mock_questions") {
        let inQuestions: string[] = [];
        let onlyActiveMocks = false;
        const builder = {
          select: () => builder,
          in: (_column: string, values: string[]) => {
            inQuestions = values;
            return builder;
          },
          eq: (column: string, value: unknown) => {
            if (column === "mocks.is_active" && value === true) {
              onlyActiveMocks = true;
              state.mockActiveFilterSeen = true;
            }
            return builder;
          },
          then: (resolve: (value: { data: { mock_id: string }[] }) => void) => {
            const matched = state.mockQuestions.filter(
              (row) => inQuestions.includes(row.question_id) && (!onlyActiveMocks || row.mock_is_active),
            );
            resolve({ data: matched.map(({ mock_id }) => ({ mock_id })) });
          },
        };
        return builder;
      }
      throw new Error(`unexpected table ${table}`);
    },
  }),
}));

beforeEach(() => {
  state.user = null;
  state.hasAccess = false;
  state.signedUrl = "https://r2.example/signed.mp3";
  state.questions = [
    { id: "TOEIC-LIS-0050", is_free: false, audio_id: "TOEIC-LIS-0050", group_id: null, is_active: true },
  ];
  state.passages = [];
  state.mockQuestions = [];
  state.mockActiveFilterSeen = false;
});

describe("GET /api/audio/[audioId]", () => {
  it("allows guests to stream audio belonging to an active free mock", async () => {
    state.mockQuestions = [{ question_id: "TOEIC-LIS-0050", mock_id: "toeic-01", mock_is_active: true }];
    const res = await GET(new Request("https://gokaku.me/api/audio/TOEIC-LIS-0050"), {
      params: Promise.resolve({ audioId: "TOEIC-LIS-0050" }),
    });
    expect(state.mockActiveFilterSeen).toBe(true);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://r2.example/signed.mp3");
  });

  it("does not grant free audio access when the linked free mock is inactive", async () => {
    state.mockQuestions = [{ question_id: "TOEIC-LIS-0050", mock_id: "toeic-01", mock_is_active: false }];
    const guestRes = await GET(new Request("https://gokaku.me/api/audio/TOEIC-LIS-0050"), {
      params: Promise.resolve({ audioId: "TOEIC-LIS-0050" }),
    });
    expect(state.mockActiveFilterSeen).toBe(true);
    expect(guestRes.status).toBe(401);

    state.user = { id: "user-1" };
    state.hasAccess = false;
    const unpaidRes = await GET(new Request("https://gokaku.me/api/audio/TOEIC-LIS-0050"), {
      params: Promise.resolve({ audioId: "TOEIC-LIS-0050" }),
    });
    expect(unpaidRes.status).toBe(403);

    state.hasAccess = true;
    const paidRes = await GET(new Request("https://gokaku.me/api/audio/TOEIC-LIS-0050"), {
      params: Promise.resolve({ audioId: "TOEIC-LIS-0050" }),
    });
    expect(paidRes.status).toBe(302);
  });
});
