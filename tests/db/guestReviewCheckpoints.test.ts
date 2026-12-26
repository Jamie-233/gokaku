import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLocalSyncEntries } from "@/practice/localSync";
import { emptyProgress, recordAnswer, REVIEW_INTERVALS, type AnsweredQuestion } from "@/practice/progress";
import { loadCloudMistakes, loadReviewCheckpoints } from "@/server/attempts";
import { syncLocalProgress } from "@/server/practiceActions";
import { questionIds, seedQuestions, seedUsers } from "./mockFixtures";
import { asRole, createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const state = vi.hoisted(() => ({ user: null as { id: string; email: null } | null, service: null as unknown, hasAccess: true }));
vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/server/access", () => ({ hasAccess: async () => state.hasAccess, getSignedInUser: async () => state.user }));

const userA = "00000000-0000-4000-8000-00000000020a";
const userB = "00000000-0000-4000-8000-00000000020b";
const questionId = "N5-VOC-0001";
const start = Date.parse("2026-12-10T00:00:00Z");
const iso = (at: number) => new Date(at).toISOString();
const insufficientPrivilege = { code: "42501" };

let db: PGlite | undefined;

function database(): PGlite {
  if (!db) throw new Error("test database not initialized");
  return db;
}

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, userA, userB);
  await seedQuestions(db, questionIds("N5-VOC", 1, 3).map((id) => ({ id, level: "n5", section: "VOC", questionType: "kanji_reading", answer: 1 })));
}, 30_000);

afterAll(async () => {
  await db?.close();
});
afterEach(() => vi.useRealTimers());

beforeEach(async () => {
  const client = database();
  await client.exec("truncate public.attempts, public.review_checkpoints, public.free_exam_runs;");
  state.service = pgliteServiceClient(client);
  state.user = { id: userA, email: null };
  state.hasAccess = true;
});

function stageReached(stage: number) {
  return REVIEW_INTERVALS.slice(0, stage).reduce((at, interval) => at + interval, start);
}

function entry(at = stageReached(1), targetStage = 1) {
  return {
    questionId,
    choice: 2,
    correct: false,
    answeredAt: iso(start),
    checkpoint: {
      stage: targetStage,
      dueAt: iso(at + REVIEW_INTERVALS[targetStage]),
      misses: 1,
      progressedAt: iso(at),
    },
  };
}

async function insertAttempt(at: number, correct: boolean, userId = userA, id = questionId) {
  await database().query("insert into public.attempts (user_id, question_id, choice, is_correct, source, answered_at) values ($1, $2, 1, $3, 'practice', $4)", [
    userId,
    id,
    correct,
    iso(at),
  ]);
}

describe("guest review checkpoints", () => {
  it("ignores a stale first checkpoint after the cloud has solved the question", async () => {
    await insertAttempt(start + 6 * 3600000, true);
    await syncLocalProgress([entry(start + 4 * 3600000, 1)], userA);
    expect((await loadCloudMistakes(userA))?.items).toEqual([]);
    expect(await loadReviewCheckpoints(userA)).toEqual([]);
  });

  it("ignores a guest checkpoint at the exact timestamp of a cloud solve, miss, or higher stage", async () => {
    const at = stageReached(2);
    await insertAttempt(start, false);
    await insertAttempt(stageReached(1), true);
    await insertAttempt(at, true);
    expect(await syncLocalProgress([entry(at, 1)], userA)).toEqual({ synced: 0, ok: true });
    expect(await loadReviewCheckpoints(userA)).toEqual([]);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 2, dueAt: at + REVIEW_INTERVALS[2] }]);

    const solvedId = "N5-VOC-0002";
    await insertAttempt(at, true, userA, solvedId);
    expect(await syncLocalProgress([{ ...entry(at, 1), questionId: solvedId }], userA)).toEqual({ synced: 0, ok: true });
    expect((await loadCloudMistakes(userA))?.items.find((item) => item.questionId === solvedId)).toBeUndefined();

    const missedId = "N5-VOC-0003";
    await insertAttempt(at, false, userA, missedId);
    expect(await syncLocalProgress([{ ...entry(at, 1), questionId: missedId }], userA)).toEqual({ synced: 0, ok: true });
    expect((await loadCloudMistakes(userA))?.items.find((item) => item.questionId === missedId)).toMatchObject({ stage: 0, dueAt: at + REVIEW_INTERVALS[0] });
  });

  it("replays a same-timestamp cloud miss after a checkpoint without double-advancing on a same-timestamp correct answer", async () => {
    const at = stageReached(1);
    await syncLocalProgress([entry(at, 1)], userA);
    await insertAttempt(at, true);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 1, dueAt: at + REVIEW_INTERVALS[1], misses: 1 }]);

    const missedId = "N5-VOC-0002";
    await syncLocalProgress([{ ...entry(at, 1), questionId: missedId }], userA);
    await insertAttempt(at, false, userA, missedId);
    expect((await loadCloudMistakes(userA))?.items.find((item) => item.questionId === missedId)).toMatchObject({
      stage: 0,
      dueAt: at + REVIEW_INTERVALS[0],
      misses: 2,
    });
  });

  it("does not reset an older client checkpoint missing the original mistake timestamp", async () => {
    expect(await syncLocalProgress([{ ...entry(), answeredAt: undefined }], userA)).toEqual({ synced: 1, ok: true });
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 1 }]);
    expect((await database().query("select id from public.attempts")).rows).toEqual([]);
  });

  it("rejects a checkpoint paired with an invalid answeredAt instead of skipping elapsed-time checks", async () => {
    expect(await syncLocalProgress([{ ...entry(), answeredAt: "2099-01-01T00:00:00Z" }], userA)).toEqual({ synced: 0, ok: true });
    expect(await loadReviewCheckpoints(userA)).toEqual([]);
    expect((await database().query("select id from public.attempts")).rows).toEqual([]);
  });

  it("same-time retry cannot regress the last stage", async () => {
    const progressedAt = start + 6 * 86400000;
    await syncLocalProgress([entry(progressedAt, 3)], userA);
    await syncLocalProgress([entry(progressedAt, 1)], userA);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 3 }]);
  });

  it.each([1, 2, 3])("preserves stage %i and its due time on another device without making up attempts", async (stage) => {
    const progressedAt = stageReached(stage);
    const uploaded = entry(progressedAt, stage);
    vi.useFakeTimers({ now: progressedAt + 1000, toFake: ["Date"] });
    expect(await syncLocalProgress([uploaded], userA)).toEqual({ synced: 1, ok: true });
    expect(await syncLocalProgress([uploaded], userA)).toEqual({ synced: 0, ok: true });

    const book = await loadCloudMistakes(userA);
    expect(book?.items).toMatchObject([{ questionId, stage, dueAt: Date.parse(uploaded.checkpoint.dueAt), misses: 1 }]);
    expect((await database().query("select count(*)::int as count from public.attempts")).rows[0]).toEqual({ count: 1 });
    expect((await database().query("select count(*)::int as count from public.review_checkpoints")).rows[0]).toEqual({ count: 1 });
    expect((await database().query("select count(*)::int as count from public.free_exam_runs")).rows[0]).toEqual({ count: 0 });
  });

  it("replays later real answers to advance, reset and graduate from the saved starting point", async () => {
    await syncLocalProgress([entry()], userA);
    const secondDue = stageReached(2);
    await insertAttempt(secondDue, true);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 2, dueAt: secondDue + REVIEW_INTERVALS[2], misses: 1 }]);
    await insertAttempt(secondDue + 1, true);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 2, dueAt: secondDue + REVIEW_INTERVALS[2], misses: 1 }]);

    const missedAgain = secondDue + REVIEW_INTERVALS[2];
    await insertAttempt(missedAgain, false);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 0, dueAt: missedAgain + REVIEW_INTERVALS[0], misses: 2 }]);

    let at = missedAgain;
    for (const interval of REVIEW_INTERVALS) {
      at += interval;
      await insertAttempt(at, true);
    }
    expect((await loadCloudMistakes(userA))?.items).toEqual([]);
    expect((await database().query("select count(*)::int as count from public.attempts")).rows[0]).toEqual({ count: 8 });
  });

  it("keeps the due date of locally advanced reviews after early recall and without solvedAt", async () => {
    const answer: AnsweredQuestion = {
      questionId, level: "n5", section: "VOC", correct: false, choice: 2,
      snapshot: { stem: "", choices: ["a", "b"], answer: 1, explanation: "", passage: null },
    };
    const correct = { ...answer, correct: true, choice: 1 };
    const missed = recordAnswer(emptyProgress, answer, start);
    const advanced = recordAnswer(missed, correct, stageReached(1));
    const answeredEarly = recordAnswer(advanced, correct, stageReached(1) + 1);
    const legacy = { ...answeredEarly, solvedAt: undefined };
    expect(await syncLocalProgress(buildLocalSyncEntries(legacy), userA)).toEqual({ synced: 1, ok: true });
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 1, dueAt: stageReached(2) }]);
    expect((await database().query("select choice, is_correct from public.attempts")).rows).toEqual([{ choice: 2, is_correct: false }]);
  });

  it("merges uploads from two tabs without duplicating attempts or regressing the stage", async () => {
    const at = stageReached(3);
    await Promise.all([
      syncLocalProgress([entry(at, 3)], userA),
      syncLocalProgress([entry(at, 1)], userA),
    ]);
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 3 }]);
    expect((await database().query("select id from public.attempts")).rows).toHaveLength(1);
  });

  it("rolls back the entire batch on a write failure and retries without duplicating attempts", async () => {
    const service = pgliteServiceClient(database());
    const uploads = [entry(), { ...entry(), questionId: "N5-VOC-0002" }];
    state.service = {
      ...service,
      rpc: async (name: string, args: { p_user_id: string; p_entries: { choice: number }[] }) => {
        const rows = args.p_entries.map((row, index) => index === 1 ? { ...row, choice: 5 } : row);
        return service.rpc(name, { ...args, p_entries: rows });
      },
    };
    expect(await syncLocalProgress(uploads, userA)).toEqual({ synced: 0, ok: false });
    expect(await loadReviewCheckpoints(userA)).toEqual([]);
    expect((await database().query("select id from public.attempts")).rows).toEqual([]);

    state.service = service;
    expect(await syncLocalProgress(uploads, userA)).toEqual({ synced: 2, ok: true });
    expect(await syncLocalProgress(uploads, userA)).toEqual({ synced: 0, ok: true });
    expect(await loadReviewCheckpoints(userA)).toHaveLength(2);
    expect((await database().query("select id from public.attempts")).rows).toHaveLength(2);
  });

  it("keeps legacy reads available before the migration and upgrades an existing imported mistake", async () => {
    await insertAttempt(start, false);
    await database().exec("alter table public.review_checkpoints rename to unavailable_checkpoints");
    try {
      expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 0 }]);
      expect(await syncLocalProgress([entry()], userA)).toEqual({ synced: 0, ok: false });
    } finally {
      await database().exec("alter table public.unavailable_checkpoints rename to review_checkpoints");
    }
    expect(await syncLocalProgress([entry()], userA)).toEqual({ synced: 1, ok: true });
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 1, dueAt: stageReached(2) }]);
    expect((await database().query("select id from public.attempts")).rows).toHaveLength(1);
  });

  it("retains the access checks for paid mistake content and cannot create timed exam records", async () => {
    state.hasAccess = false;
    await syncLocalProgress([{ ...entry(), source: "mock" }], userA);
    expect(await loadCloudMistakes(userA)).toMatchObject({ items: [], unavailable: [{ questionId, reason: "locked" }] });
    expect((await database().query("select source, mock_session_id from public.attempts")).rows).toEqual([
      { source: "practice", mock_session_id: null },
    ]);
    expect((await database().query("select * from public.free_exam_runs")).rows).toEqual([]);
    expect((await database().query("select * from public.mock_sessions")).rows).toEqual([]);
  });

  it("reads every checkpoint in question order across the page boundary", async () => {
    await database().query(`
      insert into public.questions (id, exam, level, section, question_type, stem, choices, answer)
      select 'N5-VOC-' || lpad(n::text, 4, '0'), 'jlpt', 'n5', 'VOC', 'kanji_reading', 'stem', array['a', 'b', 'c', 'd'], 1
      from generate_series(4, 1004) as n
    `);
    await database().query(`
      insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at)
      select $1, id, 1, $2, 1, $3 from public.questions order by id desc
    `, [userA, iso(stageReached(2)), iso(stageReached(1))]);
    const checkpoints = await loadReviewCheckpoints(userA);
    expect(checkpoints?.map(({ question_id }) => question_id)).toEqual(questionIds("N5-VOC", 1, 1004));
  });

  it("does not revive a graduated mistake or overwrite a newer cloud checkpoint when an old device retries", async () => {
    await syncLocalProgress([entry(stageReached(2), 2)], userA);
    await syncLocalProgress([entry(stageReached(3), 3)], userA);
    expect(await syncLocalProgress([entry()], userA)).toEqual({ synced: 0, ok: true });
    const finalDue = stageReached(3) + REVIEW_INTERVALS[3];
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 3, dueAt: finalDue }]);

    await insertAttempt(finalDue, true);
    expect((await loadCloudMistakes(userA))?.items).toEqual([]);
    expect(await syncLocalProgress([entry()], userA)).toEqual({ synced: 0, ok: true });
    expect((await loadCloudMistakes(userA))?.items).toEqual([]);
  });

  it.each([
    { ...entry().checkpoint, stage: 4 },
    { ...entry().checkpoint, misses: 0 },
    { ...entry().checkpoint, misses: 1.5 },
    { ...entry().checkpoint, progressedAt: iso(Date.now() + 60_000) },
    { ...entry().checkpoint, dueAt: iso(stageReached(2) + 1) },
    entry(start + 1).checkpoint,
  ])("rejects a malformed checkpoint without changing the cloud schedule", async (checkpoint) => {
    await syncLocalProgress([{ ...entry(), checkpoint }], userA);
    expect((await database().query("select count(*)::int as count from public.review_checkpoints")).rows[0]).toEqual({ count: 0 });
    expect((await database().query("select count(*)::int as count from public.attempts")).rows[0]).toEqual({ count: 1 });
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([{ stage: 0 }]);
  });

  it("isolates accounts and grants authenticated users only their own reads", async () => {
    const client = database();
    const { rows: rls } = await client.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where oid = 'public.review_checkpoints'::regclass",
    );
    expect(rls[0].relrowsecurity).toBe(true);

    await syncLocalProgress([entry()], userA);
    const seenByA = await asRole(client, "authenticated", userA, async (tx) => (await tx.query("select user_id from public.review_checkpoints")).rows);
    const seenByB = await asRole(client, "authenticated", userB, async (tx) => (await tx.query("select user_id from public.review_checkpoints")).rows);
    expect(seenByA).toEqual([{ user_id: userA }]);
    expect(seenByB).toEqual([]);
    await expect(asRole(client, "anon", null, (tx) => tx.query("select * from public.review_checkpoints"))).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(client, "anon", null, (tx) => tx.query("select public.merge_guest_progress($1, $2)", [userA, "[]"])),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(client, "authenticated", userA, (tx) =>
        tx.query(
          "insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at) values ($1, 'N5-VOC-0002', 1, now() + interval '1 day', 1, now())",
          [userA],
        ),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(client, "authenticated", userA, (tx) => tx.query("update public.review_checkpoints set stage = 1")),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(client, "authenticated", userA, (tx) => tx.query("delete from public.review_checkpoints")),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(client, "authenticated", userA, (tx) =>
        tx.query("select public.merge_guest_progress($1, $2)", [userA, "[]"]),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);

    state.user = { id: userB, email: null };
    expect(await syncLocalProgress([entry()], userA)).toEqual({ synced: 0, ok: false });
    expect((await client.query("select count(*)::int as count from public.review_checkpoints")).rows[0]).toEqual({ count: 1 });
  });

  it("keeps guest-to-A, sign-out-to-B, and re-login-to-A cloud checkpoints isolated per account", async () => {
    const guestA = entry(stageReached(2), 2);
    expect(await syncLocalProgress([guestA], userA)).toEqual({ synced: 1, ok: true });

    state.user = null;
    expect(await syncLocalProgress([guestA], userA)).toEqual({ synced: 0, ok: false });

    state.user = { id: userB, email: null };
    const guestB = { ...entry(stageReached(3), 3), questionId: "N5-VOC-0002" };
    expect(await syncLocalProgress([guestB], userB)).toEqual({ synced: 1, ok: true });
    expect((await loadCloudMistakes(userB))?.items).toMatchObject([
      { questionId: "N5-VOC-0002", stage: 3, dueAt: Date.parse(guestB.checkpoint.dueAt) },
    ]);

    state.user = { id: userA, email: null };
    expect((await loadCloudMistakes(userA))?.items).toMatchObject([
      { questionId, stage: 2, dueAt: Date.parse(guestA.checkpoint.dueAt) },
    ]);
    expect(await syncLocalProgress([guestA], userA)).toEqual({ synced: 0, ok: true });
  });

  it("allows only the service role to write valid checkpoints", async () => {
    const client = database();
    await expect(
      client.query(
        "insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at) values ($1, $2, 0, now() + interval '4 hours', 1, now())",
        [userA, questionId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      client.query(
        "insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at) values ($1, $2, 4, now() + interval '1 day', 1, now())",
        [userA, questionId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      client.query(
        "insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at) values ($1, $2, 1, now(), 1, now())",
        [userA, questionId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await asRole(client, "service_role", null, async (tx) => {
      await tx.query(
        "insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at) values ($1, $2, 2, now() + interval '3 days', 1, now())",
        [userA, questionId],
      );
      const result = await tx.query<{ stage: number }>("select stage from public.review_checkpoints");
      expect(result.rows).toEqual([{ stage: 2 }]);
    });
    await expect(asRole(client, "service_role", null, (tx) => tx.query("delete from public.review_checkpoints"))).rejects.toMatchObject(insufficientPrivilege);
  });
});
