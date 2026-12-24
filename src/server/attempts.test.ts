import { beforeEach, describe, expect, it, vi } from "vitest";
import { cloudMistakeItem, deriveCloudMistakes, mergeLocalAttempts, type DbQuestionRow } from "./attempts";

type StoredAttempt = { user_id: string; question_id: string; choice: number; is_correct: boolean };

const database = vi.hoisted(() => ({
  questions: [] as { id: string }[],
  attempts: [] as StoredAttempt[],
  failing: null as string | null,
  largestLookup: 0,
}));

vi.mock("./access", () => ({ hasAccess: vi.fn() }));
vi.mock("./admin", () => ({
  createServiceClient: () => ({
    from: (table: "questions" | "attempts") => ({
      select: () => {
        const filters: ((row: Record<string, unknown>) => boolean)[] = [];
        const query = {
          eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
          in: (column: string, values: unknown[]) => {
            database.largestLookup = Math.max(database.largestLookup, values.length);
            filters.push((row) => values.includes(row[column]));
            return query;
          },
          then: (resolve: (result: { data: unknown[] | null; error: { code: string } | null }) => unknown) =>
            resolve(
              database.failing === table
                ? { data: null, error: { code: "57014" } }
                : { data: database[table].filter((row) => filters.every((matches) => matches(row))), error: null },
            ),
        };
        return query;
      },
      insert: async (rows: StoredAttempt[]) => {
        database.attempts.push(...rows);
        return { error: null };
      },
    }),
  }),
}));

describe("mergeLocalAttempts", () => {
  beforeEach(() => {
    database.questions = [{ id: "N5-VOC-0001" }, { id: "N5-VOC-0002" }];
    database.attempts = [];
    database.failing = null;
    database.largestLookup = 0;
  });

  it("stores every answer when a guest brings more than one batch", async () => {
    const ids = Array.from({ length: 450 }, (_, index) => `N2-VOC-${String(index + 1).padStart(4, "0")}`);
    database.questions = ids.map((id) => ({ id }));
    const entries = ids.map((questionId) => ({ questionId, choice: 3, correct: false }));
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 450, ok: true });
    expect(new Set(database.attempts.map((row) => row.question_id)).size).toBe(450);
    expect(database.largestLookup).toBeLessThanOrEqual(200);
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 0, ok: true });
  });

  it.each(["questions", "attempts"])("reports failure and stores nothing when the %s lookup fails", async (table) => {
    database.failing = table;
    const entries = [{ questionId: "N5-VOC-0001", choice: 3, correct: false }];
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 0, ok: false });
    expect(database.attempts).toEqual([]);

    database.failing = null;
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 1, ok: true });
  });

  it("stores each local mistake once with the uploaded choice", async () => {
    const first = [{ questionId: "N5-VOC-0001", choice: 3, correct: false }];
    expect(await mergeLocalAttempts("guest", first)).toEqual({ synced: 1, ok: true });
    expect(database.attempts).toMatchObject([{ question_id: "N5-VOC-0001", choice: 3, is_correct: false }]);

    const grown = [...first, { questionId: "N5-VOC-0002", choice: 4, correct: false }];
    expect(await mergeLocalAttempts("guest", grown)).toEqual({ synced: 1, ok: true });
    expect(await mergeLocalAttempts("guest", grown)).toEqual({ synced: 0, ok: true });
    expect(database.attempts.map((row) => [row.question_id, row.choice])).toEqual([
      ["N5-VOC-0001", 3],
      ["N5-VOC-0002", 4],
    ]);
  });

  it("leaves an attempt uploaded earlier with a made-up choice alone", async () => {
    database.attempts = [{ user_id: "guest", question_id: "N5-VOC-0001", choice: 2, is_correct: false }];
    expect(await mergeLocalAttempts("guest", [{ questionId: "N5-VOC-0001", choice: 3, correct: false }])).toEqual({ synced: 0, ok: true });
    expect(database.attempts).toHaveLength(1);
  });
});

describe("deriveCloudMistakes", () => {
  it("keeps questions whose latest attempt is wrong and removes cleared ones", () => {
    const mistakes = deriveCloudMistakes([
      { question_id: "N3-VOC-0001", choice: 2, is_correct: false, answered_at: "2026-12-01T01:00:00Z" },
      { question_id: "N3-VOC-0001", choice: 1, is_correct: true, answered_at: "2026-12-02T01:00:00Z" },
      { question_id: "N3-VOC-0002", choice: 3, is_correct: false, answered_at: "2026-12-01T02:00:00Z" },
      { question_id: "N3-VOC-0002", choice: 4, is_correct: false, answered_at: "2026-12-03T02:00:00Z" },
      { question_id: "N3-GRA-0001", choice: 1, is_correct: true, answered_at: "2026-12-01T03:00:00Z" },
      { question_id: "N3-GRA-0001", choice: 2, is_correct: false, answered_at: "2026-12-04T03:00:00Z" },
    ]);

    expect(mistakes).toEqual([
      { questionId: "N3-GRA-0001", misses: 1, lastAnsweredAt: "2026-12-04T03:00:00Z" },
      { questionId: "N3-VOC-0002", misses: 2, lastAnsweredAt: "2026-12-03T02:00:00Z" },
    ]);
  });

  it("handles rows arriving in reverse chronological order", () => {
    const mistakes = deriveCloudMistakes([
      { question_id: "N5-VOC-0001", choice: 1, is_correct: true, answered_at: "2026-12-05T10:00:00Z" },
      { question_id: "N5-VOC-0001", choice: 2, is_correct: false, answered_at: "2026-12-04T10:00:00Z" },
    ]);
    expect(mistakes).toEqual([]);
  });
});

describe("cloudMistakeItem", () => {
  const summary = { questionId: "TOEIC-LIS-0085", misses: 1, lastAnsweredAt: "2026-12-15T00:00:00Z" };
  const scene = { id: "TOEIC-LIS-G049", body: "Photograph Scene: a woman examines a floor plan.", audio_id: "TOEIC-LIS-G049" };
  const row = (imageId: string | null): DbQuestionRow => ({
    id: "TOEIC-LIS-0085",
    exam: "toeic",
    level: "all",
    section: "LIS",
    question_type: "toeic_photographs",
    group_id: "TOEIC-LIS-G049",
    stem: "Look at the photograph scene and select the statement that best describes it.",
    choices: ["She is typing.", "She is looking over a blueprint.", "She is hanging drawings.", "She is rolling up papers."],
    audio_id: null,
    image_id: imageId,
    is_free: true,
    is_active: true,
  });

  it("re-asks a Part 1 picture question without its written scene or spoken statements", () => {
    const item = cloudMistakeItem(row("TOEIC-LIS-0085"), "toeic", scene, summary);
    expect(item).toMatchObject({ imageId: "TOEIC-LIS-0085", passage: null, choices: ["", "", "", ""], audioId: "TOEIC-LIS-G049" });
    expect(JSON.stringify(item)).not.toMatch(/floor plan|blueprint/);
  });

  it("keeps the written scene for rows imported before the picture", () => {
    const item = cloudMistakeItem(row(null), "toeic", scene, summary);
    expect(item).toMatchObject({ imageId: null, passage: scene.body, choices: row(null).choices });
  });
});
