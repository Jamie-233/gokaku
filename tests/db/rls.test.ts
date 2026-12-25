import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000000a";
const userB = "00000000-0000-4000-8000-00000000000b";
const adminUser = "00000000-0000-4000-8000-00000000000c";

const adminTables = ["schedule_defaults", "scheduled_tasks"];

const contentTables = [
  "passages",
  "questions",
  "question_explanations",
  "mocks",
  "mock_questions",
  "stripe_events",
  "textbooks",
  "vocab_entries",
  "grammar_entries",
  "app_settings",
  "sign_in_requests",
];
const userTables = ["profiles", "attempts", "mock_sessions", "entitlements", "user_study_progress"];

const insufficientPrivilege = { code: "42501" };
const checkViolation = { code: "23514" };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1), ($2), ($3)", [userA, userB, adminUser]);
  });
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [adminUser]);
  await db.exec(`
    insert into public.passages (id, level, section, body) values ('N5-REA-G001', 'n5', 'REA', 'ほんぶん');
    insert into public.questions (id, level, section, question_type, group_id, group_order, stem, choices, answer)
      values ('N5-REA-0001', 'n5', 'REA', 'short_passage', 'N5-REA-G001', 1, 'しつもん', array['あ', 'い', 'う', 'え'], 2);
    insert into public.question_explanations (question_id, language, body) values ('N5-REA-0001', 'vi', 'giải thích'), ('N5-REA-0001', 'en', 'explanation');
    insert into public.mocks (id, level) values ('n5-01', 'n5');
    insert into public.mock_questions (mock_id, position, question_id) values ('n5-01', 1, 'N5-REA-0001');
    insert into public.stripe_events (id, type) values ('evt_1', 'checkout.session.completed');
    insert into public.textbooks (slug, level_range, title) values ('minna-1', 'N5', '{"en":"Minna Companion 1"}'::jsonb);
    insert into public.vocab_entries (id, level, word, reading, part_of_speech, meaning)
      values ('N5-WORD-0001', 'n5', '思う', 'おもう', '他動詞', '{"en":"to think"}'::jsonb);
    insert into public.grammar_entries (id, level, pattern, connection, meaning)
      values ('N5-GRAM-0001', 'n5', '〜てもいいです', 'て形＋もいいです', '{"en":"may / allowed to"}'::jsonb);
    insert into public.app_settings (key, value)
      values ('practice_mix', '{"mode":"normal","lowerPercent":20,"upperPercent":0}'::jsonb);
    insert into public.scheduled_tasks (kind, scheduled_date, scheduled_at, title)
      values ('daily_question', '2026-12-08', '2026-12-08T03:00:00Z', 'JLPT N3 Daily');
  `);
  for (const [user, scope] of [
    [userA, "all"],
    [userB, "level:n5"],
  ]) {
    await db.query("insert into public.attempts (user_id, question_id, choice, is_correct) values ($1, 'N5-REA-0001', 2, true)", [user]);
    await db.query("insert into public.entitlements (user_id, scope) values ($1, $2)", [user, scope]);
    await db.query("insert into public.mock_sessions (user_id, mock_id) values ($1, 'n5-01')", [user]);
    await db.query("insert into public.user_study_progress (user_id, item_type, item_id, status) values ($1, 'vocab', 'N5-WORD-0001', 'mastered')", [user]);
  }
}, 30_000);

afterAll(async () => {
  await db?.close();
});

function userIdsOf(rows: unknown[]): unknown[] {
  return rows.map((row) => (row as { user_id: unknown }).user_id);
}

describe("profiles trigger", () => {
  it("creates a user profile for each new auth user", async () => {
    const { rows } = await db.query("select user_id, role, locale from public.profiles order by user_id");
    expect(rows).toEqual([
      { user_id: userA, role: "user", locale: null },
      { user_id: userB, role: "user", locale: null },
      { user_id: adminUser, role: "admin", locale: null },
    ]);
  });
});

describe("anon", () => {
  it.each([...contentTables, ...userTables, ...adminTables])("cannot read %s", async (table) => {
    await expect(asRole(db, "anon", null, (tx) => tx.query(`select * from public.${table}`))).rejects.toMatchObject(
      insufficientPrivilege,
    );
  });

  it("cannot write schedule tables", async () => {
    await expect(
      asRole(db, "anon", null, (tx) =>
        tx.query(
          "insert into public.scheduled_tasks (kind, scheduled_date, scheduled_at, title) values ('seo_index_check', '2026-12-09', '2026-12-09T00:30:00Z', 'SEO')",
        ),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("update public.schedule_defaults set enabled = false where kind = 'daily_question'")),
    ).rejects.toMatchObject(insufficientPrivilege);
  });
});

describe("authenticated", () => {
  it.each(contentTables)("cannot read %s", async (table) => {
    await expect(asRole(db, "authenticated", userA, (tx) => tx.query(`select * from public.${table}`))).rejects.toMatchObject(
      insufficientPrivilege,
    );
  });

  it.each(userTables)("sees only its own rows in %s", async (table) => {
    const rows = await asRole(db, "authenticated", userA, async (tx) => (await tx.query(`select user_id from public.${table}`)).rows);
    expect(userIdsOf(rows)).toEqual([userA]);
  });

  it("cannot insert attempts", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query("insert into public.attempts (user_id, question_id, choice, is_correct) values ($1, 'N5-REA-0001', 1, true)", [userA]),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it("cannot insert entitlements", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("insert into public.entitlements (user_id, scope) values ($1, 'all')", [userA])),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it("cannot insert mock sessions", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("insert into public.mock_sessions (user_id, mock_id) values ($1, 'n5-01')", [userA])),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it.each(["update public.entitlements set expires_at = null", "delete from public.entitlements", "delete from public.attempts"])(
    "cannot run %s",
    async (statement) => {
      await expect(asRole(db, "authenticated", userA, (tx) => tx.query(statement))).rejects.toMatchObject(insufficientPrivilege);
    },
  );

  it("can update its own locale and no one else's", async () => {
    const result = await asRole(db, "authenticated", userA, async (tx) => {
      const updated = await tx.query("update public.profiles set locale = 'vi'");
      const visible = await tx.query("select user_id, locale from public.profiles");
      await tx.query("reset role");
      const all = await tx.query("select user_id, locale from public.profiles order by user_id");
      return { affected: updated.affectedRows, visible: visible.rows, all: all.rows };
    });
    expect(result).toEqual({
      affected: 1,
      visible: [{ user_id: userA, locale: "vi" }],
      all: [
        { user_id: userA, locale: "vi" },
        { user_id: userB, locale: null },
        { user_id: adminUser, locale: null },
      ],
    });
  });

  it("cannot change its own role", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("update public.profiles set role = 'admin' where user_id = $1", [userA])),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it("can upsert its own study progress but not another user's", async () => {
    await asRole(db, "authenticated", userA, async (tx) => {
      await tx.query(
        "insert into public.user_study_progress (user_id, item_type, item_id, status) values ($1, 'grammar', 'N5-GRAM-0001', 'learning')",
        [userA],
      );
      await tx.query("delete from public.user_study_progress where user_id = $1 and item_id = 'N5-GRAM-0001'", [userA]);
    });
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query(
          "insert into public.user_study_progress (user_id, item_type, item_id, status) values ($1, 'grammar', 'N5-GRAM-0001', 'learning')",
          [userB],
        ),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it("cannot read or write schedule tables as a regular user", async () => {
    const readDefaults = await asRole(db, "authenticated", userA, async (tx) => (await tx.query("select * from public.schedule_defaults")).rows);
    const readTasks = await asRole(db, "authenticated", userA, async (tx) => (await tx.query("select * from public.scheduled_tasks")).rows);
    expect(readDefaults).toEqual([]);
    expect(readTasks).toEqual([]);

    const updatedDefaults = await asRole(db, "authenticated", userA, async (tx) => {
      const res = await tx.query("update public.schedule_defaults set enabled = false where kind = 'daily_question'");
      return res.affectedRows;
    });
    expect(updatedDefaults).toBe(0);

    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query(
          "insert into public.scheduled_tasks (kind, scheduled_date, scheduled_at, title) values ('seo_index_check', '2026-12-09', '2026-12-09T00:30:00Z', 'SEO')",
        ),
      ),
    ).rejects.toMatchObject(insufficientPrivilege);
  });

  it("allows admin authenticated users to read and write schedule tables", async () => {
    const result = await asRole(db, "authenticated", adminUser, async (tx) => {
      const defaults = await tx.query("select kind from public.schedule_defaults order by kind");
      const tasks = await tx.query("select kind, scheduled_date from public.scheduled_tasks");
      const updated = await tx.query("update public.schedule_defaults set notify_before_minutes = 90 where kind = 'daily_question'");
      const inserted = await tx.query(
        "insert into public.scheduled_tasks (kind, scheduled_date, scheduled_at, title) values ('seo_index_check', '2026-12-09', '2026-12-09T00:30:00Z', 'SEO') returning kind",
      );
      return {
        defaults: defaults.rows,
        tasks: tasks.rows,
        updated: updated.affectedRows,
        inserted: inserted.rows,
      };
    });
    expect(result).toEqual({
      defaults: [{ kind: "ai_mention_check" }, { kind: "daily_question" }, { kind: "seo_index_check" }],
      tasks: [{ kind: "daily_question", scheduled_date: "2026-12-08" }],
      updated: 1,
      inserted: [{ kind: "seo_index_check" }],
    });
  });
});

describe("service_role", () => {
  it("reads content and every user's rows", async () => {
    const counts = await asRole(db, "service_role", null, async (tx) => {
      const result: Record<string, number> = {};
      for (const table of [...contentTables, ...userTables, ...adminTables]) {
        const { rows } = await tx.query<{ count: number }>(`select count(*)::int as count from public.${table}`);
        result[table] = rows[0].count;
      }
      return result;
    });
    expect(counts).toEqual({
      passages: 1,
      questions: 1,
      question_explanations: 2,
      mocks: 1,
      mock_questions: 1,
      stripe_events: 1,
      textbooks: 1,
      vocab_entries: 1,
      grammar_entries: 1,
      app_settings: 3,
      sign_in_requests: 0,
      profiles: 3,
      attempts: 2,
      mock_sessions: 2,
      entitlements: 2,
      user_study_progress: 2,
      schedule_defaults: 3,
      scheduled_tasks: 1,
    });
  });

  it("writes attempts, entitlements, mock sessions, stripe events and roles", async () => {
    const written = await asRole(db, "service_role", null, async (tx) => {
      const session = await tx.query<{ id: string }>("insert into public.mock_sessions (user_id, mock_id) values ($1, 'n5-01') returning id", [userA]);
      await tx.query(
        "insert into public.attempts (user_id, question_id, choice, is_correct, mock_session_id) values ($1, 'N5-REA-0001', 3, false, $2)",
        [userA, session.rows[0].id],
      );
      await tx.query("update public.mock_sessions set status = 'submitted', submitted_at = now(), score = '{}' where id = $1", [session.rows[0].id]);
      await tx.query("insert into public.entitlements (user_id, scope, stripe_subscription_id) values ($1, 'mock:n5-01', 'sub_1')", [userB]);
      await tx.query("update public.entitlements set expires_at = now() where stripe_subscription_id = 'sub_1'");
      await tx.query("insert into public.stripe_events (id, type) values ('evt_2', 'invoice.paid')");
      await tx.query("update public.profiles set role = 'admin' where user_id = $1", [userB]);
      const { rows } = await tx.query<{ role: string }>("select role from public.profiles where user_id = $1", [userB]);
      return rows[0].role;
    });
    expect(written).toBe("admin");
  });

  it("records the mock mode and exam checkpoint answers on a session", async () => {
    const saved = await asRole(db, "service_role", null, async (tx) => {
      const session = await tx.query<{ id: string }>(
        "insert into public.mock_sessions (user_id, mock_id, mode) values ($1, 'n5-01', 'exam') returning id",
        [userA],
      );
      await tx.query("update public.mock_sessions set checkpoint_answers = $2 where id = $1", [
        session.rows[0].id,
        JSON.stringify({ "N5-REA-0001": 2 }),
      ]);
      const { rows } = await tx.query<{ mode: string; checkpoint_answers: unknown }>(
        "select mode, checkpoint_answers from public.mock_sessions where id = $1",
        [session.rows[0].id],
      );
      return rows[0];
    });
    expect(saved).toEqual({ mode: "exam", checkpoint_answers: { "N5-REA-0001": 2 } });
  });

  it("rejects unknown mock modes", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) =>
        tx.query("insert into public.mock_sessions (user_id, mock_id, mode) values ($1, 'n5-01', 'speedrun')", [userA]),
      ),
    ).rejects.toMatchObject({ code: "22P02" });
  });

  it("defaults attempt source to practice and validates allowed sources", async () => {
    const sources = await asRole(db, "service_role", null, async (tx) => {
      const { rows: defaultRows } = await tx.query<{ source: string }>(
        "insert into public.attempts (user_id, question_id, choice, is_correct) values ($1, 'N5-REA-0001', 1, true) returning source",
        [userA],
      );
      const { rows: omikujiRows } = await tx.query<{ source: string }>(
        "insert into public.attempts (user_id, question_id, choice, is_correct, source) values ($1, 'N5-REA-0001', 2, true, 'omikuji') returning source",
        [userA],
      );
      return [defaultRows[0].source, omikujiRows[0].source];
    });
    expect(sources).toEqual(["practice", "omikuji"]);

    await expect(
      asRole(db, "service_role", null, (tx) =>
        tx.query(
          "insert into public.attempts (user_id, question_id, choice, is_correct, source) values ($1, 'N5-REA-0001', 1, true, 'unknown')",
          [userA],
        ),
      ),
    ).rejects.toMatchObject(checkViolation);
  });

  it("upserts questions", async () => {
    const stem = await asRole(db, "service_role", null, async (tx) => {
      await tx.query(`
        insert into public.questions (id, level, section, question_type, stem, choices, answer)
        values ('N5-REA-0001', 'n5', 'REA', 'short_passage', 'あたらしい', array['あ', 'い', 'う'], 1)
        on conflict (id) do update set stem = excluded.stem, choices = excluded.choices, answer = excluded.answer
      `);
      const { rows } = await tx.query<{ stem: string }>("select stem from public.questions where id = 'N5-REA-0001'");
      return rows[0].stem;
    });
    expect(stem).toBe("あたらしい");
  });

  it.each(["questions", "question_explanations", "passages", "mocks", "mock_questions", "attempts", "entitlements"])("cannot delete from %s", async (table) => {
    await expect(asRole(db, "service_role", null, (tx) => tx.query(`delete from public.${table}`))).rejects.toMatchObject(
      insufficientPrivilege,
    );
  });
});

describe("explanation constraints", () => {
  const insertExplanation = (language: string, body: string) =>
    asRole(db, "service_role", null, (tx) =>
      tx.query("insert into public.question_explanations (question_id, language, body) values ('N5-REA-0001', $1, $2)", [language, body]),
    );

  it("accepts any well-formed language code without a schema change", async () => {
    await expect(insertExplanation("ko", "설명")).resolves.toBeDefined();
    await expect(insertExplanation("pt-BR", "explicação")).resolves.toBeDefined();
  });

  it.each([["Vietnamese", "x"], ["vi", ""]])("rejects language %j with body %j", async (language, body) => {
    await expect(insertExplanation(language, body)).rejects.toThrow();
  });
});

describe("content constraints", () => {
  const insertQuestion = (id: string, choices: string[], answer: number) =>
    asRole(db, "service_role", null, (tx) =>
      tx.query(
        `insert into public.questions (id, level, section, question_type, stem, choices, answer)
         values ($1, 'n5', 'VOC', 'kanji_reading', 'もんだい', $2, $3)`,
        [id, choices, answer],
      ),
    );

  it("accepts a well-formed question", async () => {
    await expect(insertQuestion("N5-VOC-0001", ["あ", "い", "う"], 3)).resolves.toBeDefined();
  });

  it.each([
    ["N4-VOC-0001", "another level"],
    ["N5-GRA-0001", "another section"],
    ["N5-VOC-001", "a short number"],
  ])("rejects id %s from %s", async (id) => {
    await expect(insertQuestion(id, ["あ", "い", "う", "え"], 1)).rejects.toMatchObject(checkViolation);
  });

  it.each([
    [["あ", "い"], 1],
    [["あ", "い", "う", "え", "お"], 1],
    [["あ", "い", "う"], 4],
    [["あ", "い", "う", "え"], 0],
    [["あ", "", "う"], 1],
  ])("rejects choices %j with answer %i", async (choices, answer) => {
    await expect(insertQuestion("N5-VOC-0002", choices, answer)).rejects.toMatchObject(checkViolation);
  });

  it.each(["", "level:n6", "level:N3", "mock:n3-1", "mock:n3-01x", "all "])("rejects entitlement scope %j", async (scope) => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("insert into public.entitlements (user_id, scope) values ($1, $2)", [userA, scope])),
    ).rejects.toMatchObject(checkViolation);
  });

  it("swaps two mock positions in one upsert statement", async () => {
    const order = await asRole(db, "service_role", null, async (tx) => {
      await tx.query(`
        insert into public.questions (id, level, section, question_type, stem, choices, answer)
        values ('N5-VOC-0003', 'n5', 'VOC', 'kanji_reading', 'もんだい', array['あ', 'い', 'う'], 1)
      `);
      await tx.query("insert into public.mock_questions (mock_id, position, question_id) values ('n5-01', 2, 'N5-VOC-0003')");
      await tx.query(`
        insert into public.mock_questions (mock_id, position, question_id)
        values ('n5-01', 1, 'N5-VOC-0003'), ('n5-01', 2, 'N5-REA-0001')
        on conflict (mock_id, position) do update set question_id = excluded.question_id
      `);
      const { rows } = await tx.query<{ question_id: string }>("select question_id from public.mock_questions where mock_id = 'n5-01' order by position");
      return rows.map((row) => row.question_id);
    });
    expect(order).toEqual(["N5-VOC-0003", "N5-REA-0001"]);
  });

  it("swaps two group orders in one upsert statement", async () => {
    const order = await asRole(db, "service_role", null, async (tx) => {
      const upsert = (pairs: [string, number][]) =>
        tx.query(
          `insert into public.questions (id, level, section, question_type, group_id, group_order, stem, choices, answer)
           select id, 'n5', 'REA', 'short_passage', 'N5-REA-G001', group_order, 'もんだい', array['あ', 'い', 'う'], 1
           from unnest($1::text[], $2::int[]) as pair (id, group_order)
           on conflict (id) do update set group_order = excluded.group_order`,
          [pairs.map(([id]) => id), pairs.map(([, groupOrder]) => groupOrder)],
        );
      await upsert([["N5-REA-0002", 2]]);
      await upsert([
        ["N5-REA-0001", 2],
        ["N5-REA-0002", 1],
      ]);
      const { rows } = await tx.query<{ id: string }>("select id from public.questions where group_id = 'N5-REA-G001' order by group_order");
      return rows.map((row) => row.id);
    });
    expect(order).toEqual(["N5-REA-0002", "N5-REA-0001"]);
  });

  it("moves updated_at only when a row changes", async () => {
    const readUpdatedAt = async () =>
      (await db.query<{ updated_at: Date }>("select updated_at from public.passages where id = 'N5-REA-G001'")).rows[0].updated_at.getTime();
    const initial = await readUpdatedAt();
    await db.query("update public.passages set body = 'ほんぶん' where id = 'N5-REA-G001'");
    const afterNoop = await readUpdatedAt();
    await db.query("update public.passages set body = 'あたらしい ほんぶん' where id = 'N5-REA-G001'");
    const afterChange = await readUpdatedAt();
    expect(afterNoop).toBe(initial);
    expect(afterChange).toBeGreaterThan(initial);
  });
});

describe("free_exam_runs", () => {
  const claim = "insert into public.free_exam_runs (user_id, level) values ($1, $2) on conflict do nothing returning user_id";

  it("lets the service role claim one free exam run per user and level", async () => {
    const claimed = await asRole(db, "service_role", null, async (tx) => {
      const results = [];
      for (const [user, level] of [
        [userA, "n5"],
        [userA, "n5"],
        [userA, "n4"],
        [userB, "n5"],
      ]) {
        results.push((await tx.query(claim, [user, level])).rows.length);
      }
      return results;
    });
    expect(claimed).toEqual([1, 0, 1, 1]);
  });

  it("rejects a second plain insert for the same user and level", async () => {
    await expect(
      asRole(db, "service_role", null, async (tx) => {
        await tx.query("insert into public.free_exam_runs (user_id, level) values ($1, 'n5')", [userA]);
        await tx.query("insert into public.free_exam_runs (user_id, level) values ($1, 'n5')", [userA]);
      }),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("keeps one free run per exam, so TOEIC and IT Passport do not share level all", async () => {
    const claimFor = "insert into public.free_exam_runs (user_id, exam, level) values ($1, $2, $3) on conflict do nothing returning user_id";
    const claimed = await asRole(db, "service_role", null, async (tx) => {
      const results = [];
      for (const [exam, level] of [
        ["toeic", "all"],
        ["toeic", "all"],
        ["itpassport", "all"],
        ["jlpt", "n5"],
      ]) {
        results.push((await tx.query(claimFor, [userA, exam, level])).rows.length);
      }
      results.push((await tx.query(claim, [userA, "n5"])).rows.length);
      return results;
    });
    expect(claimed).toEqual([1, 0, 1, 1, 0]);
  });

  it.each([
    ["toeic", "n5"],
    ["jlpt", "all"],
    ["gre", "all"],
  ])("rejects a %s run at level %s", async (exam, level) => {
    await expect(
      asRole(db, "service_role", null, (tx) =>
        tx.query("insert into public.free_exam_runs (user_id, exam, level) values ($1, $2, $3)", [userA, exam, level]),
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it.each([
    ["anon", null],
    ["authenticated", userA],
  ] as const)("is closed to %s", async (role, userId) => {
    await expect(asRole(db, role, userId, (tx) => tx.query("select * from public.free_exam_runs"))).rejects.toMatchObject(
      insufficientPrivilege,
    );
    await expect(asRole(db, role, userId, (tx) => tx.query(claim, [userA, "n3"]))).rejects.toMatchObject(insufficientPrivilege);
  });

  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where oid = 'public.free_exam_runs'::regclass",
    );
    expect(rows[0].relrowsecurity).toBe(true);
  });

  it("cannot be deleted by the service role", async () => {
    await expect(asRole(db, "service_role", null, (tx) => tx.query("delete from public.free_exam_runs"))).rejects.toMatchObject(
      insufficientPrivilege,
    );
  });
});
