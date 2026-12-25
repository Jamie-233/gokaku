import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REVIEW_INTERVALS, emptyProgress, recordAnswer } from "@/practice/progress";
import { cloudMistakeItem, deriveCloudMistakes, mergeLocalAttempts, type AttemptRow, type DbQuestionRow } from "./attempts";
import { syncLocalProgress } from "./practiceActions";

type StoredAttempt = { user_id: string; question_id: string; choice: number; is_correct: boolean; answered_at?: string };

const database = vi.hoisted(() => ({
  questions: [] as { id: string }[],
  attempts: [] as StoredAttempt[],
  failing: null as string | null,
  largestLookup: 0,
  user: { id: "guest" } as { id: string } | null,
}));

vi.mock("./access", () => ({ hasAccess: vi.fn(), getSignedInUser: async () => database.user }));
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
    database.user = { id: "guest" };
  });

  afterEach(() => {
    vi.useRealTimers();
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

  it("looks nothing up when the upload is larger than the whole question bank", async () => {
    const entries = Array.from({ length: 5001 }, (_, index) => ({ questionId: `N2-VOC-${index}`, choice: 1, correct: true }));
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 0, ok: false });
    expect(database.largestLookup).toBe(0);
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

  it("normalises valid answeredAt dates and rejects pre-launch, future or invalid dates", async () => {
    const nowIso = "2026-12-25T10:00:00.000Z";
    vi.useFakeTimers({ now: Date.parse(nowIso), toFake: ["Date"] });
    const ids = Array.from({ length: 8 }, (_, index) => `N5-VOC-${String(index + 1).padStart(4, "0")}`);
    database.questions = ids.map((id) => ({ id }));

    const entries = [
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: "2026-12-10T12:00:00+09:00" },
      { questionId: "N5-VOC-0002", choice: 1, correct: true, answeredAt: "2026-12-01T00:00:00Z" },
      { questionId: "N5-VOC-0003", choice: 1, correct: true, answeredAt: nowIso },
      { questionId: "N5-VOC-0004", choice: 2, correct: false },
      { questionId: "N5-VOC-0005", choice: 2, correct: false, answeredAt: "2026-11-30T23:59:59.999Z" },
      { questionId: "N5-VOC-0006", choice: 2, correct: false, answeredAt: "2026-12-25T10:00:00.001Z" },
      { questionId: "N5-VOC-0007", choice: 2, correct: false, answeredAt: "2099-01-01T00:00:00Z" },
      { questionId: "N5-VOC-0008", choice: 2, correct: false, answeredAt: "not-a-date" },
    ];
    expect(await mergeLocalAttempts("guest", entries)).toEqual({ synced: 8, ok: true });
    expect(database.attempts.map((row) => [row.question_id, row.answered_at])).toEqual([
      ["N5-VOC-0001", "2026-12-10T03:00:00.000Z"],
      ["N5-VOC-0002", "2026-12-01T00:00:00.000Z"],
      ["N5-VOC-0003", nowIso],
      ["N5-VOC-0004", nowIso],
      ["N5-VOC-0005", nowIso],
      ["N5-VOC-0006", nowIso],
      ["N5-VOC-0007", nowIso],
      ["N5-VOC-0008", nowIso],
    ]);
  });
});

describe("syncLocalProgress", () => {
  beforeEach(() => {
    database.questions = Array.from({ length: 7 }, (_, index) => ({ id: `N5-VOC-${String(index + 1).padStart(4, "0")}` }));
    database.attempts = [];
    database.failing = null;
    database.largestLookup = 0;
    database.user = { id: "guest" };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("validates and normalises answeredAt from raw client input", async () => {
    const nowIso = "2026-12-25T10:00:00.000Z";
    vi.useFakeTimers({ now: Date.parse(nowIso), toFake: ["Date"] });
    const result = await syncLocalProgress([
      { questionId: "N5-VOC-0001", choice: 2, correct: false, answeredAt: "2026-12-10T12:00:00+09:00" },
      { questionId: "N5-VOC-0002", choice: 1, correct: true, answeredAt: "2020-01-01T00:00:00Z" },
      { questionId: "N5-VOC-0003", choice: 3, correct: false, answeredAt: "2099-01-01T00:00:00Z" },
      { questionId: "N5-VOC-0004", choice: 1, correct: true, answeredAt: "" },
      { questionId: "N5-VOC-0005", choice: 2, correct: false, answeredAt: 1796871600000 },
      { questionId: "N5-VOC-0006", choice: 2, correct: false, answeredAt: null },
      { questionId: "N5-VOC-0007", choice: 1, correct: true },
    ], "guest");
    expect(result).toEqual({ synced: 7, ok: true });
    expect(database.attempts.map((row) => [row.question_id, row.answered_at])).toEqual([
      ["N5-VOC-0001", "2026-12-10T03:00:00.000Z"],
      ["N5-VOC-0002", nowIso],
      ["N5-VOC-0003", nowIso],
      ["N5-VOC-0004", nowIso],
      ["N5-VOC-0005", nowIso],
      ["N5-VOC-0006", nowIso],
      ["N5-VOC-0007", nowIso],
    ]);
  });
});

describe("syncLocalProgress ownership", () => {
  beforeEach(() => {
    database.questions = [{ id: "N5-VOC-0001" }];
    database.attempts = [];
    database.failing = null;
    database.user = { id: "learner-b" };
  });

  it.each(["learner-a", null, undefined])("stores nothing when the answers belong to %s and another account is signed in", async (learnerId) => {
    expect(await syncLocalProgress([{ questionId: "N5-VOC-0001", choice: 2, correct: false }], learnerId)).toEqual({ synced: 0, ok: false });
    expect(database.attempts).toEqual([]);
  });

  it("stores the answers of the signed-in account", async () => {
    expect(await syncLocalProgress([{ questionId: "N5-VOC-0001", choice: 2, correct: false }], "learner-b")).toEqual({ synced: 1, ok: true });
    expect(database.attempts).toMatchObject([{ user_id: "learner-b", question_id: "N5-VOC-0001" }]);
  });
});

describe("deriveCloudMistakes", () => {
  const start = Date.parse("2026-12-01T00:00:00Z");
  const attempt = (questionId: string, at: number, correct: boolean): AttemptRow => ({
    question_id: questionId,
    choice: correct ? 1 : 2,
    is_correct: correct,
    answered_at: new Date(at).toISOString(),
  });

  it("walks a missed question through all four steps and then drops it", () => {
    const rows = [attempt("N3-VOC-0001", start, false)];
    let at = start;
    REVIEW_INTERVALS.forEach((interval, stage) => {
      expect(deriveCloudMistakes(rows)).toEqual([
        { questionId: "N3-VOC-0001", misses: 1, stage, dueAt: at + interval, lastAnsweredAt: new Date(at).toISOString() },
      ]);
      at += interval;
      rows.push(attempt("N3-VOC-0001", at, true));
    });
    expect(deriveCloudMistakes(rows)).toEqual([]);
  });

  it("ignores a correct answer given before the question is due", () => {
    const missed = attempt("N3-VOC-0001", start, false);
    const early = attempt("N3-VOC-0001", start + REVIEW_INTERVALS[0] - 1, true);
    expect(deriveCloudMistakes([missed, early])).toMatchObject([{ stage: 0, dueAt: start + REVIEW_INTERVALS[0], misses: 1 }]);
  });

  it("returns a question to the first step when it is missed again", () => {
    const again = start + REVIEW_INTERVALS[0] + 1;
    const rows = [attempt("N3-VOC-0001", start, false), attempt("N3-VOC-0001", start + REVIEW_INTERVALS[0], true), attempt("N3-VOC-0001", again, false)];
    expect(deriveCloudMistakes(rows)).toMatchObject([{ stage: 0, dueAt: again + REVIEW_INTERVALS[0], misses: 2 }]);
  });

  it("gives the same earliest-due-first result for rows in any order", () => {
    const rows = [
      attempt("N3-VOC-0001", start, false),
      attempt("N3-VOC-0001", start + REVIEW_INTERVALS[0], true),
      attempt("N3-VOC-0002", start, false),
      attempt("N3-GRA-0001", start + 1, false),
      attempt("N3-GRA-0002", start, true),
      attempt("N3-GRA-0003", start, false),
      attempt("N3-GRA-0003", start, true),
    ];
    const expected = deriveCloudMistakes(rows);
    expect(expected.map((item) => item.questionId)).toEqual(["N3-GRA-0003", "N3-VOC-0002", "N3-GRA-0001", "N3-VOC-0001"]);
    for (let shift = 0; shift < rows.length; shift += 1) {
      const rotated = [...rows.slice(shift), ...rows.slice(0, shift)];
      expect(deriveCloudMistakes(rotated)).toEqual(expected);
      expect(deriveCloudMistakes(rotated.reverse())).toEqual(expected);
    }
  });

  it("schedules exactly like the records kept in the browser", () => {
    const snapshot = { stem: "", choices: ["a", "b"], answer: 1, explanation: "", passage: null };
    const answers: [number, boolean][] = [[0, false], [1, true], [5, true], [20, true], [30, true], [31, false], [36, true], [70, true], [150, true]];
    const rows: AttemptRow[] = [];
    let progress = emptyProgress;
    for (const [hours, correct] of answers) {
      const at = start + hours * 60 * 60 * 1000;
      rows.push(attempt("N3-VOC-0001", at, correct));
      progress = recordAnswer(progress, { questionId: "N3-VOC-0001", level: "n3", section: "VOC", correct, snapshot }, at);
      const { stage, dueAt, misses } = progress.reviews["N3-VOC-0001"];
      expect(deriveCloudMistakes(rows)).toMatchObject([{ stage, dueAt, misses }]);
    }
  });
});

describe("cloudMistakeItem", () => {
  const summary = { questionId: "TOEIC-LIS-0085", misses: 1, stage: 2, dueAt: Date.parse("2026-12-18T00:00:00Z"), lastAnsweredAt: "2026-12-15T00:00:00Z" };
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
    expect(item).toMatchObject({ stage: 2, dueAt: summary.dueAt, imageId: "TOEIC-LIS-0085", passage: null, choices: ["", "", "", ""], audioId: "TOEIC-LIS-G049" });
    expect(JSON.stringify(item)).not.toMatch(/floor plan|blueprint/);
  });

  it("keeps the written scene for rows imported before the picture", () => {
    const item = cloudMistakeItem(row(null), "toeic", scene, summary);
    expect(item).toMatchObject({ imageId: null, passage: scene.body, choices: row(null).choices });
  });
});
