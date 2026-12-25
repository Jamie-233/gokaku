import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { scoreMockExam } from "@/domain/jlptScore";
import { loadCloudMistakes } from "@/server/attempts";
import { resumeMockSession, saveExamCheckpoint, startMockSession, submitMockExam } from "@/server/mockActions";
import { loadMockExam, loadMockResult, type MockQuestionReview } from "@/server/mockContent";
import { grant, questionIds, resetLearnerData, seedMock, seedQuestions, seedUsers, swapMock } from "./mockFixtures";
import { asRole, createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const state = vi.hoisted(() => ({ user: null as { id: string; email: null } | null, service: null as unknown }));
vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/server/access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/access")>()),
  getSignedInUser: async () => state.user,
}));

const learner = "00000000-0000-4000-8000-0000000000a1";
const stranger = "00000000-0000-4000-8000-0000000000b2";
const paperA = questionIds("N2-GRA", 1, 12);
const paperB = [paperA[7], ...questionIds("N2-GRA", 101, 11)];
const shared = paperA[7];
const retired = paperA.slice(0, 3);
const insufficientPrivilege = { code: "42501" };

let db: PGlite;

function signIn(userId: string | null) {
  state.user = userId ? { id: userId, email: null } : null;
}

async function rows(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  return (await db.query<Record<string, unknown>>(sql, params)).rows;
}

async function paperKey(mockId: string): Promise<string> {
  const loaded = await loadMockExam(mockId);
  if (loaded.kind !== "ready") throw new Error(`expected ${mockId} to be ready, got ${loaded.kind}`);
  return loaded.paper.key;
}

async function start(mockId: string, mode: "study" | "exam") {
  const started = await startMockSession(mockId, mode, await paperKey(mockId));
  if (started.kind !== "started" || !started.clock.sessionId) throw new Error(`expected a recorded session, got ${started.kind}`);
  return { sessionId: started.clock.sessionId, ids: started.paper.parts.flatMap((part) => part.questions.map((question) => question.id)) };
}

async function submit(mockId: string, sessionId: string | null, answers: Record<string, number>, key: string | null = null) {
  return submitMockExam({ mockId, answers, mode: "study", locale: "en", sessionId, paperKey: key });
}

async function restoreBaseline() {
  await resetLearnerData(db);
  await db.query("update public.questions set is_active = true, answer = 2, stem = 'stem ' || id where id like 'N2-%'");
  await swapMock(db, "n2-01", paperA);
  await swapMock(db, "n2-02", questionIds("N2-GRA", 201, 4));
  signIn(learner);
}

type FaultyCall = { fail?: readonly string[]; beforeRpc?: (fn: string, args: Record<string, unknown>) => Promise<void> };

function faultyService({ fail = [], beforeRpc }: FaultyCall) {
  const real = pgliteServiceClient(db);
  const failure = { data: null, error: { message: "temporarily unavailable" } };
  const broken: unknown = new Proxy(() => broken, {
    get: (_, property) => (property === "then" ? (resolve: (value: unknown) => void) => resolve(failure) : broken),
    apply: () => broken,
  });
  return {
    from: (table: string) => (fail.includes(table) ? broken : real.from(table)),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fail.includes(fn)) return failure;
      await beforeRpc?.(fn, args);
      return real.rpc(fn, args);
    },
  };
}

const answered = (review: readonly MockQuestionReview[]) => review.filter((item) => item.choice !== null);

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, learner, stranger);
  const all = [...new Set([...paperA, ...paperB, ...questionIds("N2-GRA", 201, 4)])];
  await seedQuestions(db, all.map((id) => ({ id, level: "n2", section: "GRA", questionType: "grammar_form" })));
  await seedQuestions(db, [{ id: "TOEIC-REA-0001", exam: "toeic", level: "all", section: "REA", questionType: "toeic_incomplete_sentences" }]);
  await seedMock(db, "n2-01", "jlpt", "n2", paperA);
  await seedMock(db, "n2-02", "jlpt", "n2", questionIds("N2-GRA", 201, 4));
  await seedMock(db, "toeic-01", "toeic", "all", ["TOEIC-REA-0001"]);
  state.service = pgliteServiceClient(db);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  state.service = pgliteServiceClient(db);
  await restoreBaseline();
});

describe("a mock swapped mid-exam and swapped back", () => {
  it("keeps both sessions on their own paper and restores all 16 answers in history", async () => {
    const first = await start("n2-01", "exam");
    expect(first.ids).toEqual(paperA);
    expect(await rows("select exam, level from public.free_exam_runs")).toEqual([{ exam: "jlpt", level: "n2" }]);
    const firstAnswers = Object.fromEntries(paperA.slice(0, 8).map((id) => [id, id === paperA[1] ? 1 : 2]));
    expect(await saveExamCheckpoint({ mockId: "n2-01", sessionId: first.sessionId, answers: firstAnswers })).toEqual({ saved: true });

    await swapMock(db, "n2-01", paperB);
    await db.query("update public.questions set answer = 3, stem = 'revised stem' where id = $1", [shared]);
    await db.query("update public.questions set is_active = false where id = any($1)", [retired]);

    const resumed = await resumeMockSession("n2-01", first.sessionId);
    if (resumed.kind !== "open") throw new Error(`expected the session to resume, got ${resumed.kind}`);
    const resumedItems = resumed.paper.parts.flatMap((part) => part.questions);
    expect(resumedItems.map((item) => item.id)).toEqual(paperA);
    expect(resumedItems.filter((item) => item.retired).map((item) => item.id)).toEqual(retired);
    for (const item of resumedItems.filter((candidate) => candidate.retired)) {
      expect(item).toMatchObject({ stem: "", choices: [], passage: null, audioId: null, imageId: null });
    }
    expect(resumedItems.find((item) => item.id === shared)?.stem).toBe(`stem ${shared}`);
    expect(JSON.stringify(resumed)).not.toMatch(/"answer"|explanation N2/);
    expect(await startMockSession("n2-01", "exam", await paperKey("n2-01"))).toEqual({ kind: "denied" });

    const firstSubmit = await submit("n2-01", first.sessionId, firstAnswers);
    expect(firstSubmit).toMatchObject({ kind: "graded", sessionId: first.sessionId, tally: { correct: 7, wrong: 1, unanswered: 4 } });
    expect(await rows("select is_correct from public.attempts where question_id = $1", [shared])).toEqual([{ is_correct: true }]);

    const second = await start("n2-01", "study");
    expect(second.ids).toEqual(paperB);
    const secondAnswers = Object.fromEntries(paperB.slice(0, 8).map((id) => [id, id === shared ? 3 : 2]));
    expect(await submit("n2-01", second.sessionId, secondAnswers)).toMatchObject({ kind: "graded", tally: { correct: 8, unanswered: 4 } });

    await swapMock(db, "n2-01", paperA);

    const firstResult = await loadMockResult("n2-01", first.sessionId, "en");
    const secondResult = await loadMockResult("n2-01", second.sessionId, "en");
    if (!firstResult || !secondResult) throw new Error("expected both results");
    expect(firstResult.paper).toBe("snapshot");
    expect(firstResult.review.map((item) => item.questionId)).toEqual(paperA);
    expect(secondResult.review.map((item) => item.questionId)).toEqual(paperB);
    expect(answered(firstResult.review).length + answered(secondResult.review).length).toBe(16);
    expect(firstResult.tally).toEqual({ correct: 7, wrong: 1, unanswered: 4, unrecoverable: 0 });
    expect(secondResult.tally).toEqual({ correct: 8, wrong: 0, unanswered: 4, unrecoverable: 0 });

    const sharedInFirst = firstResult.review.find((item) => item.questionId === shared);
    expect(sharedInFirst).toMatchObject({ outcome: "correct", answer: 2, stem: `stem ${shared}`, withheld: null });
    const sharedInSecond = secondResult.review.find((item) => item.questionId === shared);
    expect(sharedInSecond).toMatchObject({ outcome: "correct", answer: 3, stem: "revised stem" });
    for (const item of firstResult.review.filter((candidate) => retired.includes(candidate.questionId))) {
      expect(item).toMatchObject({ withheld: "retired", stem: "", choices: [], answer: null, explanation: "", transcript: null });
      expect(item.choice).not.toBeNull();
    }
    expect(firstResult.review.find((item) => item.questionId === paperA[1])).toMatchObject({ outcome: "wrong", choice: 1, withheld: "retired" });

    const storedScore = (await rows("select score from public.mock_sessions where id = $1", [first.sessionId]))[0].score;
    expect(firstResult.grade.score).toEqual(storedScore);
    expect(firstSubmit?.kind === "graded" && firstSubmit.grade.score).toEqual(storedScore);
  });

  it("treats a repeated submit as already submitted without writing attempts twice", async () => {
    const session = await start("n2-01", "study");
    const answers = { [paperA[0]]: 2 };
    expect(await submit("n2-01", session.sessionId, answers)).toMatchObject({ kind: "graded" });
    expect(await submit("n2-01", session.sessionId, answers)).toEqual({ kind: "submitted", sessionId: session.sessionId });
    expect(await rows("select count(*)::int as count from public.attempts")).toEqual([{ count: 1 }]);
  });

  it("ignores client answers for questions outside the session paper", async () => {
    const session = await start("n2-01", "study");
    const graded = await submit("n2-01", session.sessionId, { [paperA[0]]: 2, [paperB[5]]: 2, "N3-GRA-0001": 2 });
    expect(graded).toMatchObject({ kind: "graded", tally: { correct: 1, unanswered: 11 } });
    expect(await rows("select question_id from public.attempts")).toEqual([{ question_id: paperA[0] }]);
  });
});

describe("isolation between users and exams", () => {
  it("refuses another user's session and a session addressed through another mock", async () => {
    const session = await start("n2-01", "study");
    const answers = { [paperA[0]]: 2 };

    signIn(stranger);
    expect(await resumeMockSession("n2-01", session.sessionId)).toEqual({ kind: "closed" });
    expect(await saveExamCheckpoint({ mockId: "n2-01", sessionId: session.sessionId, answers })).toEqual({ saved: false });
    expect(await submit("n2-01", session.sessionId, answers)).toBeNull();

    signIn(learner);
    expect(await resumeMockSession("toeic-01", session.sessionId)).toEqual({ kind: "closed" });
    expect(await resumeMockSession("n2-02", session.sessionId)).toEqual({ kind: "closed" });
    expect(await submit("n2-02", session.sessionId, answers)).toBeNull();
    expect(await rows("select status from public.mock_sessions")).toEqual([{ status: "in_progress" }]);
    expect(await rows("select id from public.attempts")).toEqual([]);

    expect(await submit("n2-01", session.sessionId, answers)).toMatchObject({ kind: "graded" });
    signIn(stranger);
    expect(await loadMockResult("n2-01", session.sessionId, "en")).toBeNull();
    signIn(learner);
    expect(await loadMockResult("toeic-01", session.sessionId, "en")).toBeNull();
    expect(await loadMockResult("n2-02", session.sessionId, "en")).toBeNull();
  });
});

describe("writes that fail", () => {
  it("keeps the session open and every answer when attempts cannot be written", async () => {
    const session = await start("n2-01", "study");
    const answers = Object.fromEntries(paperA.slice(0, 5).map((id) => [id, 2]));
    await db.exec(`
      create function public.fail_attempt_insert() returns trigger language plpgsql as $$
      begin raise exception 'attempts unavailable'; end; $$;
      create trigger fail_attempt_insert before insert on public.attempts for each row execute function public.fail_attempt_insert();
    `);
    try {
      expect(await submit("n2-01", session.sessionId, answers)).toBeNull();
    } finally {
      await db.exec("drop trigger fail_attempt_insert on public.attempts; drop function public.fail_attempt_insert();");
    }
    expect(await rows("select status, score from public.mock_sessions")).toEqual([{ status: "in_progress", score: null }]);
    expect(await rows("select id from public.attempts")).toEqual([]);

    expect(await submit("n2-01", session.sessionId, answers)).toMatchObject({ kind: "graded", tally: { correct: 5, unanswered: 7 } });
    expect(await rows("select count(*)::int as count from public.attempts")).toEqual([{ count: 5 }]);
  });
});

describe("drafts without a session", () => {
  it("keeps the paper key when an import rewrites identical content and changes it when content changes", async () => {
    const before = await paperKey("n2-01");
    await db.query("update public.questions set updated_at = now() + interval '1 day', stem = stem where id like 'N2-%'");
    await db.query("update public.passages set updated_at = now() + interval '1 day'");
    await swapMock(db, "n2-01", paperA);
    expect(await paperKey("n2-01")).toBe(before);

    signIn(null);
    expect(await submit("n2-01", null, { [paperA[0]]: 2 }, before)).toMatchObject({ kind: "graded", sessionId: null });

    await db.query("update public.questions set answer = 4 where id = $1", [paperA[0]]);
    expect(await paperKey("n2-01")).not.toBe(before);
    expect(await submit("n2-01", null, { [paperA[0]]: 2 }, before)).toEqual({ kind: "paperChanged" });
    expect(await submit("n2-01", null, { [paperA[0]]: 2 }, null)).toEqual({ kind: "paperChanged" });
  });

  it("records a signed-in draft on the paper it was answered on, or refuses a stale one", async () => {
    const key = await paperKey("n2-01");
    const graded = await submit("n2-01", null, { [paperA[0]]: 2 }, key);
    if (graded?.kind !== "graded" || !graded.sessionId) throw new Error("expected a recorded submission");
    expect((await loadMockResult("n2-01", graded.sessionId, "en"))?.paper).toBe("snapshot");

    await swapMock(db, "n2-01", paperB);
    expect(await submit("n2-01", null, { [paperA[0]]: 2 }, key)).toEqual({ kind: "paperChanged" });
    expect(await rows("select count(*)::int as count from public.mock_sessions")).toEqual([{ count: 1 }]);
  });
});

describe("sessions recorded before paper snapshots", () => {
  it("keeps the stored score and verifiable answers and says what cannot be restored", async () => {
    const items = paperA.map((id, index) => ({ section: "GRA" as const, correct: index < 2 }));
    const score = scoreMockExam("n2", items);
    const [{ id: sessionId }] = await rows(
      `insert into public.mock_sessions (user_id, mock_id, mode, status, submitted_at, score)
       values ($1, 'n2-01', 'study', 'submitted', now(), $2) returning id`,
      [learner, JSON.stringify(score)],
    );
    await db.query("update public.questions set is_active = false where id = $1", [paperA[0]]);
    await db.query("update public.questions set answer = 4 where id = $1", [paperA[1]]);
    await db.query(
      `insert into public.attempts (user_id, question_id, choice, is_correct, mock_session_id, source) values
       ($1, $2, 2, true, $5, 'mock'), ($1, $3, 2, true, $5, 'mock'), ($1, $4, 1, false, $5, 'mock')`,
      [learner, paperA[0], paperA[1], paperA[2], sessionId],
    );
    await swapMock(db, "n2-01", paperB);

    const result = await loadMockResult("n2-01", String(sessionId), "en");
    if (!result) throw new Error("expected a legacy result");
    expect(result.paper).toBe("legacy");
    expect(result.grade.score).toEqual(score);
    expect(result.grade.breakdown).toEqual({ kind: "unavailable" });
    expect(result.tally).toEqual({ correct: 2, wrong: 1, unanswered: 0, unrecoverable: 9 });
    expect(result.review.map((item) => [item.questionId, item.position, item.outcome, item.withheld, item.currentVersion])).toEqual([
      [paperA[0], null, "correct", "retired", false],
      [paperA[1], null, "correct", "revised", false],
      [paperA[2], null, "wrong", null, true],
    ]);
    expect(result.review.some((item) => paperB.slice(1).includes(item.questionId))).toBe(false);
    expect(result.review[0]).toMatchObject({ stem: "", answer: null, explanation: "" });
    expect(result.review[1]).toMatchObject({ stem: "", answer: null, explanation: "" });
  });

  it("never grades an unbound open session against the current paper, even when its answers fit it", async () => {
    const [{ id: sessionId }] = await rows(
      "insert into public.mock_sessions (user_id, mock_id, mode, status) values ($1, 'n2-01', 'exam', 'in_progress') returning id",
      [learner],
    );
    await db.query("insert into public.free_exam_runs (user_id, exam, level) values ($1, 'jlpt', 'n2')", [learner]);
    await swapMock(db, "n2-01", [...paperA.slice(0, 8), ...paperB.slice(1, 5)]);
    await db.query("update public.questions set answer = 3 where id = $1", [paperA[0]]);
    const answers = Object.fromEntries(paperA.slice(0, 8).map((id) => [id, 2]));

    expect(await saveExamCheckpoint({ mockId: "n2-01", sessionId, answers })).toEqual({ saved: false });
    expect(await submit("n2-01", String(sessionId), answers)).toEqual({ kind: "voided", freeRunRestored: true });
    expect(await rows("select status, paper_size, score, voided_at is not null as voided from public.mock_sessions")).toEqual([
      { status: "in_progress", paper_size: null, score: null, voided: true },
    ]);
    expect(await rows("select id from public.attempts")).toEqual([]);
    expect(await rows("select user_id from public.free_exam_runs")).toEqual([]);

    expect(await resumeMockSession("n2-01", sessionId)).toEqual({ kind: "voided", freeRunRestored: false });
    expect(await loadMockResult("n2-01", String(sessionId), "en")).toBeNull();
    await expect(
      asRole(db, "service_role", null, (tx) =>
        tx.query("update public.mock_sessions set status = 'submitted', submitted_at = now(), score = '{}' where id = $1", [sessionId]),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);

    const restarted = await start("n2-01", "exam");
    expect(restarted.ids).toHaveLength(12);
    expect(await rows("select exam, level from public.free_exam_runs")).toEqual([{ exam: "jlpt", level: "n2" }]);
    expect(await startMockSession("n2-01", "exam", await paperKey("n2-01"))).toEqual({ kind: "denied" });
  });

  it("keeps the free run spent when another exam run of that level already counts", async () => {
    const session = await start("n2-01", "exam");
    expect(await submit("n2-01", session.sessionId, { [paperA[0]]: 2 })).toMatchObject({ kind: "graded" });
    const [{ id: legacyId }] = await rows(
      "insert into public.mock_sessions (user_id, mock_id, mode, status) values ($1, 'n2-01', 'exam', 'in_progress') returning id",
      [learner],
    );
    expect(await resumeMockSession("n2-01", legacyId)).toEqual({ kind: "voided", freeRunRestored: false });
    expect(await rows("select exam, level from public.free_exam_runs")).toEqual([{ exam: "jlpt", level: "n2" }]);
  });

  it("closes an unbound study session without touching the free run, and only for its owner", async () => {
    await db.query("insert into public.free_exam_runs (user_id, exam, level) values ($1, 'jlpt', 'n2')", [learner]);
    const [{ id: sessionId }] = await rows(
      "insert into public.mock_sessions (user_id, mock_id, mode, status) values ($1, 'n2-01', 'study', 'in_progress') returning id",
      [learner],
    );
    signIn(stranger);
    expect(await resumeMockSession("n2-01", sessionId)).toEqual({ kind: "closed" });
    expect(await rows("select voided_at from public.mock_sessions")).toEqual([{ voided_at: null }]);
    signIn(learner);
    expect(await resumeMockSession("n2-01", sessionId)).toEqual({ kind: "voided", freeRunRestored: false });
    expect(await rows("select exam from public.free_exam_runs")).toEqual([{ exam: "jlpt" }]);
  });
});

describe("paid access and retired questions", () => {
  it("hides content of a paid set after the pass lapses but keeps the result", async () => {
    await grant(db, learner, "mock:n2-02");
    const session = await start("n2-02", "study");
    const open = await start("n2-02", "study");
    expect(await submit("n2-02", session.sessionId, { "N2-GRA-0201": 2, "N2-GRA-0202": 1 })).toMatchObject({ kind: "graded" });

    await db.query("update public.entitlements set expires_at = now() - interval '1 day' where user_id = $1", [learner]);
    const result = await loadMockResult("n2-02", session.sessionId, "en");
    expect(result?.tally).toEqual({ correct: 1, wrong: 1, unanswered: 2, unrecoverable: 0 });
    expect(result?.review.every((item) => item.withheld === "locked" && item.stem === "" && item.answer === null)).toBe(true);
    expect(JSON.stringify(result)).not.toContain("explanation N2");
    expect(await resumeMockSession("n2-02", open.sessionId)).toEqual({ kind: "unavailable" });
    expect(await submit("n2-02", open.sessionId, { "N2-GRA-0201": 2 })).toBeNull();
    expect(await startMockSession("n2-02", "study")).toEqual({ kind: "denied" });
  });

  it("lists retired and locked mistakes apart from the ones that can still be reviewed", async () => {
    await grant(db, learner, "level:n2");
    const session = await start("n2-01", "study");
    await submit("n2-01", session.sessionId, { [paperA[0]]: 1, [paperA[5]]: 1, [paperA[6]]: 2 });
    await db.query("update public.questions set is_active = false where id = $1", [paperA[0]]);

    const book = await loadCloudMistakes(learner, "jlpt");
    expect(book?.items.map((item) => item.questionId)).toEqual([paperA[5]]);
    expect(book?.unavailable.map(({ questionId, reason }) => ({ questionId, reason }))).toEqual([{ questionId: paperA[0], reason: "retired" }]);
    expect(JSON.stringify(book?.unavailable)).not.toContain("stem");

    await db.query("delete from public.entitlements");
    const locked = await loadCloudMistakes(learner, "jlpt");
    expect(locked?.items).toEqual([]);
    expect(locked?.unavailable.map(({ reason }) => reason).sort()).toEqual(["locked", "retired"]);
  });

  it("keeps an account mistake scheduled until four due answers are correct, across more than one page of attempts", async () => {
    await grant(db, learner, "level:n2");
    const id = paperA[5];
    const day = 86_400_000;
    const missedAt = Date.now() - 30 * day;
    const add = (questionId: string, correct: boolean, at: number) =>
      db.query("insert into public.attempts (user_id, question_id, choice, is_correct, source, answered_at) values ($1, $2, 1, $3, 'practice', $4)", [
        learner,
        questionId,
        correct,
        new Date(at).toISOString(),
      ]);
    await add(id, false, missedAt);
    await db.query(
      "insert into public.attempts (user_id, question_id, choice, is_correct, source, answered_at) select $1, $2, 2, true, 'practice', now() from generate_series(1, 1100)",
      [learner, paperA[6]],
    );
    const steps = [day, 3 * day, 7 * day, 15 * day];
    for (const [stage, offset] of steps.entries()) {
      const book = await loadCloudMistakes(learner, "jlpt");
      expect(book?.items).toMatchObject([{ questionId: id, stage, misses: 1 }]);
      expect(JSON.stringify(book)).not.toMatch(/"answer"|explanation N2/);
      await add(id, true, missedAt + offset);
    }
    expect(await loadCloudMistakes(learner, "jlpt")).toEqual({ items: [], unavailable: [] });
  });
});

describe("database guards", () => {
  it("keeps snapshot tables and paper functions away from learners and anonymous users", async () => {
    await start("n2-01", "study");
    for (const role of ["anon", "authenticated"] as const) {
      const userId = role === "anon" ? null : learner;
      for (const statement of [
        "select * from public.mock_question_versions",
        "select * from public.mock_session_items",
        "select * from public.mock_paper_secrets",
        "select public.mock_paper('n2-01')",
        `select * from public.start_mock_session('${learner}', 'n2-01', 'study', null, false)`,
        `select * from public.submit_mock_session(gen_random_uuid(), '${learner}', 'n2-01', '{}', '{}', now())`,
        `select * from public.void_unbound_mock_session(gen_random_uuid(), '${learner}')`,
      ]) {
        await expect(asRole(db, role, userId, (tx) => tx.query(statement)), `${role}: ${statement}`).rejects.toMatchObject(insufficientPrivilege);
      }
    }
    const own = await asRole(db, "authenticated", learner, (tx) => tx.query("select paper_size from public.mock_sessions"));
    expect(own.rows).toEqual([{ paper_size: 12 }]);
  });

  it("lets the service role read snapshots but never write or rebind them directly", async () => {
    const session = await start("n2-01", "study");
    for (const statement of [
      "update public.mock_question_versions set answer = 4",
      "delete from public.mock_session_items",
      `insert into public.mock_session_items (session_id, position, question_id, version_id) select '${session.sessionId}', 99, question_id, id from public.mock_question_versions limit 1`,
      `select public.bind_mock_paper('${session.sessionId}', '{"items": []}')`,
      "select * from public.mock_paper_secrets",
    ]) {
      await expect(asRole(db, "service_role", null, (tx) => tx.query(statement)), statement).rejects.toMatchObject(insufficientPrivilege);
    }
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("update public.mock_sessions set paper_size = 3 where id = $1", [session.sessionId])),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(db.query("update public.mock_session_items set position = position + 100")).rejects.toMatchObject(insufficientPrivilege);
    const read = await asRole(db, "service_role", null, (tx) => tx.query("select count(*)::int as count from public.mock_session_items"));
    expect(read.rows).toEqual([{ count: 12 }]);
  });

  it("has row level security on every new table", async () => {
    const { rows: tables } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relname in ('mock_question_versions', 'mock_session_items', 'mock_paper_secrets') order by relname",
    );
    expect(tables).toEqual([
      { relname: "mock_paper_secrets", relrowsecurity: true },
      { relname: "mock_question_versions", relrowsecurity: true },
      { relname: "mock_session_items", relrowsecurity: true },
    ]);
  });
});

describe("starting without a second read", () => {
  const snapshotTables = ["mock_sessions", "mock_session_items", "mock_question_versions", "questions"];

  it("hands over the session and paper even when every read after the start fails", async () => {
    const key = await paperKey("n2-01");
    state.service = faultyService({ fail: snapshotTables });
    const started = await startMockSession("n2-01", "exam", key);
    if (started.kind !== "started" || !started.clock.sessionId) throw new Error(`expected a recorded session, got ${started.kind}`);
    expect(started.paper.key).toBe(`session:${started.clock.sessionId}`);
    expect(JSON.stringify(started)).not.toMatch(/"answer"|"transcript"|"explanations"|explanation N2/);
    expect(await rows("select exam, level from public.free_exam_runs")).toEqual([{ exam: "jlpt", level: "n2" }]);

    state.service = pgliteServiceClient(db);
    const resumed = await resumeMockSession("n2-01", started.clock.sessionId);
    expect(resumed.kind === "open" && resumed.paper).toEqual(started.paper);
  });

  it.each([
    ["retired", "update public.questions set is_active = false where id = $1"],
    ["given another answer", "update public.questions set answer = 4 where id = $1"],
  ])("keeps the free run when a question is %s before or during the start", async (_, change) => {
    const key = await paperKey("n2-01");
    const expectedKeys: unknown[] = [];
    const changeDuringStart = faultyService({
      beforeRpc: async (fn, args) => {
        if (fn !== "start_mock_session") return;
        expectedKeys.push(args.p_expected_key);
        await db.query(change, [paperA[0]]);
      },
    });
    for (const clientKey of [key, undefined]) {
      await restoreBaseline();
      state.service = changeDuringStart;
      expect(await startMockSession("n2-01", "exam", clientKey)).toEqual({ kind: "paperChanged" });
    }
    expect(expectedKeys).toEqual([key, key]);

    state.service = pgliteServiceClient(db);
    expect(await startMockSession("n2-01", "exam", key)).toEqual({ kind: "paperChanged" });
    expect(await startMockSession("n2-01", "exam", "not-a-key")).toEqual({ kind: "paperChanged" });
    expect(await rows("select user_id from public.free_exam_runs")).toEqual([]);
    expect(await rows("select id from public.mock_sessions")).toEqual([]);
  });

  it("keeps sign-in and pass checks in front of the paper check", async () => {
    expect(await startMockSession("n2-02", "exam", "0".repeat(32))).toEqual({ kind: "denied" });
    signIn(null);
    expect(await startMockSession("n2-01", "exam", await paperKey("n2-01"))).toEqual({ kind: "denied" });
    expect(await startMockSession("n2-02", "study")).toEqual({ kind: "denied" });
    expect(await rows("select id from public.mock_sessions")).toEqual([]);
  });
});

describe("temporary failures while a draft exists", () => {
  it.each(["mock_sessions", "mock_session_items", "mock_question_versions", "questions"])(
    "reports a failed %s read as unavailable and never as a closed session",
    async (table) => {
      const session = await start("n2-01", "exam");
      const answers = { [paperA[0]]: 2 };
      state.service = faultyService({ fail: [table] });
      expect(await resumeMockSession("n2-01", session.sessionId)).toEqual({ kind: "unavailable" });
      expect(await submit("n2-01", session.sessionId, answers)).toBeNull();

      state.service = pgliteServiceClient(db);
      expect(await rows("select status from public.mock_sessions")).toEqual([{ status: "in_progress" }]);
      expect((await resumeMockSession("n2-01", session.sessionId)).kind).toBe("open");
      expect(await submit("n2-01", session.sessionId, answers)).toMatchObject({ kind: "graded", tally: { correct: 1 } });
    },
  );

  it("does not trust or close a session whose snapshot is incomplete", async () => {
    const session = await start("n2-01", "study");
    await db.query("delete from public.mock_session_items where session_id = $1 and position = 12", [session.sessionId]);
    expect(await resumeMockSession("n2-01", session.sessionId)).toEqual({ kind: "unavailable" });
    expect(await submit("n2-01", session.sessionId, { [paperA[0]]: 2 })).toBeNull();
    expect(await rows("select id from public.attempts")).toEqual([]);
  });

  it("keeps an unbound session open when closing it fails", async () => {
    const [{ id: sessionId }] = await rows(
      "insert into public.mock_sessions (user_id, mock_id, mode, status) values ($1, 'n2-01', 'study', 'in_progress') returning id",
      [learner],
    );
    state.service = faultyService({ fail: ["void_unbound_mock_session"] });
    expect(await resumeMockSession("n2-01", sessionId)).toEqual({ kind: "unavailable" });
    expect(await submit("n2-01", String(sessionId), { [paperA[0]]: 2 })).toBeNull();
  });

  it("asks a signed-out learner to sign in instead of closing the session", async () => {
    const session = await start("n2-01", "exam");
    signIn(null);
    expect(await resumeMockSession("n2-01", session.sessionId)).toEqual({ kind: "signIn" });
    expect(await submit("n2-01", session.sessionId, { [paperA[0]]: 2 })).toBeNull();
    signIn(learner);
    expect((await resumeMockSession("n2-01", session.sessionId)).kind).toBe("open");
  });

  it("never falls back to the sample paper when the database paper cannot be read", async () => {
    const key = await paperKey("n2-01");
    state.service = faultyService({ fail: ["mock_paper"] });
    expect(await loadMockExam("n2-01")).toEqual({ kind: "unavailable" });
    expect(await loadMockExam("n5-01")).toEqual({ kind: "unavailable" });
    expect(await startMockSession("n2-01", "exam", key)).toEqual({ kind: "failed" });
    expect(await submit("n2-01", null, { [paperA[0]]: 2 }, key)).toBeNull();
    expect(await rows("select user_id from public.free_exam_runs")).toEqual([]);
  });
});
