import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkAnswer } from "./practiceActions";
import { loadStudySrsCards, saveStudySrsCard, setStudyItemStatus, syncLocalStudyProgress, syncLocalStudySrs } from "./studyActions";

type Query = Record<"select" | "delete" | "eq" | "not" | "upsert" | "insert" | "maybeSingle" | "then", (...args: never[]) => unknown>;

const learnerA = "00000000-0000-4000-8000-00000000000a";
const learnerB = "00000000-0000-4000-8000-00000000000b";

const database = vi.hoisted(() => ({ writes: [] as { table: string; user: unknown }[], reads: [] as string[] }));

vi.mock("./access", () => ({ getSignedInUser: async () => ({ id: "00000000-0000-4000-8000-00000000000b" }), hasAccess: async () => true }));
vi.mock("./admin", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      const question = { id: "N5-VOC-0001", exam: "jlpt", level: "n5", group_id: null, image_id: null, choices: ["a", "b"], answer: 1, is_free: true, is_active: true };
      const rows = table === "questions" ? [question] : table === "question_explanations" ? [{ language: "en", body: "Because." }] : [];
      const write = async (row: { user_id: unknown } | { user_id: unknown }[]) => {
        database.writes.push({ table, user: [row].flat()[0].user_id });
        return { error: null };
      };
      const query: Query = {
        select: () => {
          database.reads.push(table);
          return query;
        },
        delete: () => {
          database.writes.push({ table, user: null });
          return query;
        },
        eq: () => query,
        not: () => query,
        upsert: write as Query["upsert"],
        insert: write as Query["insert"],
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: ((resolve: (result: unknown) => unknown) => resolve({ data: rows, count: rows.length, error: null })) as Query["then"],
      };
      return query;
    },
  }),
}));

const card = { dueAt: 2_000, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, lastReviewedAt: 1_000 };

beforeEach(() => {
  database.writes = [];
  database.reads = [];
});

describe("study records arriving for another account", () => {
  it.each([learnerA, null, undefined])("are refused when they belong to %s", async (learnerId) => {
    expect(await setStudyItemStatus("vocab", "N5-WORD-0001", null, learnerId)).toEqual({ ok: false });
    expect(await syncLocalStudyProgress([{ itemType: "vocab", itemId: "N5-WORD-0001", status: "mastered" }], learnerId)).toEqual({ ok: false, count: 0 });
    expect(await loadStudySrsCards("vocab", learnerId)).toEqual({ ok: false, cards: {} });
    expect(await saveStudySrsCard("vocab", "N5-WORD-0001", card, "learning", learnerId)).toEqual({ ok: false });
    expect(await syncLocalStudySrs([{ itemType: "vocab", itemId: "N5-WORD-0001", card }], learnerId)).toEqual({ ok: false, count: 0 });
    expect(database).toEqual({ writes: [], reads: [] });
  });

  it("are stored for the signed-in account", async () => {
    expect(await syncLocalStudySrs([{ itemType: "vocab", itemId: "N5-WORD-0001", card }], learnerB)).toEqual({ ok: true, count: 1 });
    expect(database.writes).toEqual([{ table: "user_study_progress", user: learnerB }]);
  });
});

describe("an answer checked after the account changed", () => {
  it.each([learnerA, null])("is graded but not recorded for the new account when it belongs to %s", async (learnerId) => {
    expect(await checkAnswer("N5-VOC-0001", 1, "en", "practice", learnerId)).toMatchObject({ correct: true, answer: 1 });
    expect(database.writes).toEqual([]);
  });

  it("is recorded for the account that gave it", async () => {
    expect(await checkAnswer("N5-VOC-0001", 1, "en", "practice", learnerB)).toMatchObject({ correct: true });
    expect(database.writes).toEqual([{ table: "attempts", user: learnerB }]);
  });
});
