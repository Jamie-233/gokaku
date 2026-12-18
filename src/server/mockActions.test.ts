import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMS } from "@/domain/exams";
import { grant, resetLearnerData, seedMock, seedQuestions, seedUsers } from "../../tests/db/mockFixtures";
import { createTestDatabase } from "../../tests/db/pglite";
import { pgliteServiceClient } from "../../tests/db/serviceClient";
import { startMockSession } from "./mockActions";
import { gradeAndSaveMockExam, loadMockExam } from "./mockContent";

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string | null } | null,
  service: null as unknown,
}));

vi.mock("./admin", () => ({ createServiceClient: () => state.service }));
vi.mock("./access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./access")>()),
  getSignedInUser: async () => state.user,
}));

const freeUser = { id: "00000000-0000-4000-8000-00000000000a", email: null };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, freeUser.id);
  await seedQuestions(db, [
    { id: "N5-VOC-0001", level: "n5", section: "VOC", questionType: "kanji_reading" },
    { id: "N5-GRA-0001", level: "n5", section: "GRA", questionType: "grammar_form" },
    { id: "N5-VOC-0002", level: "n5", section: "VOC", questionType: "kanji_reading" },
    { id: "N5-GRA-0002", level: "n5", section: "GRA", questionType: "grammar_form" },
    { id: "TOEIC-REA-0001", exam: "toeic", level: "all", section: "REA", questionType: "toeic_incomplete_sentences" },
  ]);
  await seedMock(db, "n5-01", "jlpt", "n5", ["N5-VOC-0001", "N5-GRA-0001"]);
  await seedMock(db, "n5-02", "jlpt", "n5", ["N5-VOC-0002", "N5-GRA-0002"]);
  await seedMock(db, "toeic-01", "toeic", "all", ["TOEIC-REA-0001"]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await resetLearnerData(db);
  state.user = freeUser;
  state.service = pgliteServiceClient(db);
});

async function rows(sql: string): Promise<Record<string, unknown>[]> {
  return (await db.query<Record<string, unknown>>(sql)).rows;
}

const examSessions = () => rows("select id from public.mock_sessions where mode = 'exam'");
const freeRuns = () => rows("select exam, level from public.free_exam_runs order by started_at");

describe("startMockSession", () => {
  it("denies a free user every mode on set 02", async () => {
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
    expect(await startMockSession("n5-02", "exam")).toEqual({ kind: "denied" });
    expect(await rows("select id from public.mock_sessions")).toEqual([]);
  });

  it("gives a signed-in free user one exam run on set 01 and keeps study mode open", async () => {
    const first = await startMockSession("n5-01", "exam");
    expect(first.kind).toBe("started");
    expect(first.kind === "started" && first.clock.sessionId).toBeTruthy();
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "study")).kind).toBe("started");
    expect(await examSessions()).toHaveLength(1);
  });

  it("starts exactly one exam session from five parallel starts", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => startMockSession("n5-01", "exam")));
    expect(results.filter((result) => result.kind === "started")).toHaveLength(1);
    expect(results.filter((result) => result.kind === "denied")).toHaveLength(4);
    expect(await examSessions()).toHaveLength(1);
  });

  it("does not spend the free run on a paid set the user bought", async () => {
    await grant(db, freeUser.id, "mock:n5-02");
    expect((await startMockSession("n5-02", "exam")).kind).toBe("started");
    expect((await startMockSession("n5-02", "exam")).kind).toBe("started");
    expect((await startMockSession("n5-01", "exam")).kind).toBe("started");
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
  });

  it("gives an all-access pass holder unlimited exam runs", async () => {
    await grant(db, freeUser.id, "all");
    for (const mockId of ["n5-01", "n5-01", "n5-02"]) {
      expect((await startMockSession(mockId, "exam")).kind).toBe("started");
    }
    expect(await freeRuns()).toEqual([]);
  });

  it("keeps the free exam run when the session cannot be written, then lets the next start claim it", async () => {
    await db.exec(`
      create function public.fail_session_insert() returns trigger language plpgsql as $$
      begin raise exception 'sessions unavailable'; end; $$;
      create trigger fail_session_insert before insert on public.mock_sessions for each row execute function public.fail_session_insert();
    `);
    try {
      expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "failed" });
      expect(await freeRuns()).toEqual([]);
      expect(await examSessions()).toEqual([]);
    } finally {
      await db.exec("drop trigger fail_session_insert on public.mock_sessions; drop function public.fail_session_insert();");
    }
    expect((await startMockSession("n5-01", "exam")).kind).toBe("started");
    expect(await freeRuns()).toEqual([{ exam: "jlpt", level: "n5" }]);
  });

  it("keeps the free exam run when binding the paper fails", async () => {
    await db.exec(`
      create function public.fail_paper_insert() returns trigger language plpgsql as $$
      begin raise exception 'paper unavailable'; end; $$;
      create trigger fail_paper_insert before insert on public.mock_session_items for each row execute function public.fail_paper_insert();
    `);
    try {
      expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "failed" });
    } finally {
      await db.exec("drop trigger fail_paper_insert on public.mock_session_items; drop function public.fail_paper_insert();");
    }
    expect(await freeRuns()).toEqual([]);
    expect(await rows("select id from public.mock_sessions")).toEqual([]);
  });

  it("keeps the free exam run when the page shows an outdated paper", async () => {
    expect(await startMockSession("n5-01", "exam", "0".repeat(32))).toEqual({ kind: "paperChanged" });
    expect(await freeRuns()).toEqual([]);
    const loaded = await loadMockExam("n5-01");
    if (loaded.kind !== "ready") throw new Error("expected a ready mock");
    expect((await startMockSession("n5-01", "exam", loaded.paper.key)).kind).toBe("started");
    expect(await freeRuns()).toEqual([{ exam: "jlpt", level: "n5" }]);
  });

  it("denies the free exam run without a service client", async () => {
    state.service = null;
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "study")).kind).toBe("started");
  });

  it("asks an anonymous user to sign in for exam mode and lets them study set 01", async () => {
    state.user = null;
    const loaded = await loadMockExam("n5-01");
    expect(loaded.kind === "ready" && loaded.access.exam).toEqual({ kind: "signIn", total: 1 });
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    const study = await startMockSession("n5-01", "study");
    expect(study.kind === "started" && study.clock.sessionId).toBeNull();
    expect(await freeRuns()).toEqual([]);
    expect((await loadMockExam("n5-02")).kind).toBe("locked");
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
  });

  it("returns the session paper without answers, explanations or scripts", async () => {
    const started = await startMockSession("n5-01", "study");
    if (started.kind !== "started") throw new Error("expected a started session");
    const serialized = JSON.stringify(started);
    expect(serialized).not.toContain("explanation N5");
    expect(serialized).not.toContain('"answer"');
    expect(started.paper.parts.flatMap((part) => part.questions.map((question) => question.id))).toEqual(["N5-VOC-0001", "N5-GRA-0001"]);
  });
});

describe("startMockSession for TOEIC", () => {
  const initialToeicPricing = EXAMS.toeic.pricing;

  afterEach(() => {
    EXAMS.toeic.pricing = initialToeicPricing;
  });

  it("shows guests the signed-in TOEIC allowance without granting anonymous timed access", async () => {
    state.user = null;
    for (const pricing of ["free", "paid"] as const) {
      EXAMS.toeic.pricing = pricing;
      const loaded = await loadMockExam("toeic-01");
      expect(loaded.kind === "ready" && loaded.access.exam).toEqual({
        kind: "signIn",
        total: pricing === "free" ? null : 1,
      });
      expect(await startMockSession("toeic-01", "exam")).toEqual({ kind: "denied" });
    }
  });

  it("gives signed-in users unlimited TOEIC exam runs while TOEIC is free", async () => {
    EXAMS.toeic.pricing = "free";
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(await freeRuns()).toEqual([]);
  });

  it("gives a free user one TOEIC exam run that does not use up the JLPT one when TOEIC is paid", async () => {
    EXAMS.toeic.pricing = "paid";
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(await startMockSession("toeic-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "exam")).kind).toBe("started");
    expect(await freeRuns()).toEqual([
      { exam: "toeic", level: "all" },
      { exam: "jlpt", level: "n5" },
    ]);
  });

  it("gives an exam:toeic pass holder unlimited TOEIC exam runs but not JLPT ones", async () => {
    EXAMS.toeic.pricing = "paid";
    await grant(db, freeUser.id, "exam:toeic");
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
  });
});

describe("gradeAndSaveMockExam without a session", () => {
  const grade = async (mockId: string) => {
    const loaded = await loadMockExam(mockId);
    return gradeAndSaveMockExam({
      mockId,
      answers: { [`N5-VOC-000${mockId.slice(-1)}`]: 2, [`N5-GRA-000${mockId.slice(-1)}`]: 1 },
      mode: "study",
      locale: "en",
      sessionId: null,
      paperKey: loaded.kind === "ready" ? loaded.paper.key : null,
    });
  };

  it("gives a signed-in free user the breakdown teaser and records a bound session", async () => {
    const graded = await grade("n5-01");
    if (graded?.kind !== "graded") throw new Error("expected a graded submission");
    expect(graded.grade.breakdown).toEqual({ kind: "teaser", typeCount: 2 });
    expect(graded.review.map((item) => item.correct)).toEqual([true, false]);
    expect(await rows("select status, paper_size from public.mock_sessions")).toEqual([{ status: "submitted", paper_size: 2 }]);
    expect(await rows("select question_id, is_correct from public.attempts order by question_id")).toEqual([
      { question_id: "N5-GRA-0001", is_correct: false },
      { question_id: "N5-VOC-0001", is_correct: true },
    ]);
  });

  it("gives a pass holder the breakdown by question type", async () => {
    await grant(db, freeUser.id, "level:n5");
    const graded = await grade("n5-02");
    if (graded?.kind !== "graded") throw new Error("expected a graded submission");
    expect(graded.grade.breakdown).toEqual({
      kind: "full",
      rows: [
        { type: "grammar_form", name: "文法形式の判断", section: "GRA", correct: 0, total: 1 },
        { type: "kanji_reading", name: "漢字読み", section: "VOC", correct: 1, total: 1 },
      ],
    });
  });

  it("refuses to grade set 02 for a free user", async () => {
    expect(await grade("n5-02")).toBeNull();
  });
});
