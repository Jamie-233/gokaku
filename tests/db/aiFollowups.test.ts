import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-0000000000a1";
const userB = "00000000-0000-4000-8000-0000000000b1";
const userC = "00000000-0000-4000-8000-0000000000c1";
const userD = "00000000-0000-4000-8000-0000000000d1";
const dayStart = "2026-01-01T00:00:00Z";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.query("insert into auth.users (id) values ($1), ($2)", [userA, userB]);
  await db.exec(`
    insert into public.questions (id, level, section, question_type, stem, choices, answer)
      values ('N5-GRA-0001', 'n5', 'GRA', 'grammar_form', 'もんだい', array['あ', 'い', 'う', 'え'], 2);
  `);
}, 30_000);

afterAll(async () => {
  await db.close();
});

type Reserve = { status: string; id?: number; used?: number };

async function reserve(userId: string, limit: number, siteUsd = 5, prices: [number | null, number | null] = [0.1, 0.5], siteRequests = 1000, maxTurns = 1000): Promise<Reserve> {
  return asRole(db, "service_role", null, async (tx) => {
    const { rows } = await tx.query<{ result: Reserve }>(
      "select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'why?', 'model', $2, $8, $3, $5, $6, $4, $7) as result",
      [userId, limit, dayStart, siteUsd, prices[0], prices[1], siteRequests, maxTurns],
    );
    return rows[0].result;
  });
}

async function startNextDay(): Promise<string> {
  await db.query("update public.ai_followups set created_at = created_at - interval '1 day'");
  const { rows } = await db.query<{ at: string }>("select clock_timestamp()::text as at");
  return rows[0].at;
}

describe("ai_followups", () => {
  it("counts quota per user and refuses past the limit", async () => {
    await db.query(
      "insert into public.ai_followups (user_id, question_id, locale, question, model) values ($1, 'N5-GRA-0001', 'en', 'q', 'm'), ($1, 'N5-GRA-0001', 'en', 'q', 'm')",
      [userA],
    );
    expect((await reserve(userA, 3)).status).toBe("ok");
    expect(await reserve(userA, 2)).toMatchObject({ status: "quota", used: 2 });
    expect((await reserve(userB, 3)).status).toBe("ok");
  });

  it("refuses everyone once the site budget is spent", async () => {
    await db.query(
      "insert into public.ai_followups (user_id, question_id, locale, model, input_tokens, output_tokens) values ($1, 'N5-GRA-0001', 'en', 'm', 0, 20000000)",
      [userB],
    );
    expect((await reserve(userA, 30)).status).toBe("site_cap");
    expect((await reserve(userA, 30, 100)).status).toBe("ok");
  });

  it("caps by request count when prices are not configured", async () => {
    expect((await reserve(userA, 30, 5, [null, null], 3)).status).toBe("site_cap");
    expect((await reserve(userA, 30, 5, [null, null], 4)).status).toBe("ok");
  });

  it("counts unfinished rows toward the per-question turn limit under the lock", async () => {
    await db.query("insert into auth.users (id) values ($1)", [userC]);
    const results = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const { rows } = await db.query<{ result: Reserve }>(
          "select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'why?', 'model', 100, 3, $2, 0.1, 0.5, 1000, 1000) as result",
          [userC, dayStart],
        );
        return rows[0].result;
      }),
    );
    expect(results.filter((result) => result.status === "ok")).toHaveLength(3);
    expect(results.filter((result) => result.status === "turn_limit")).toHaveLength(3);
    const { rows } = await db.query<{ count: number }>("select count(*)::int as count from public.ai_followups where user_id = $1 and answer is null", [userC]);
    expect(rows).toEqual([{ count: 3 }]);
  });

  it("clears question text older than 90 days", async () => {
    await db.query(
      "insert into public.ai_followups (user_id, question_id, locale, question, answer, model, created_at) values ($1, 'N5-GRA-0001', 'en', 'old', 'old', 'm', now() - interval '91 days')",
      [userA],
    );
    await db.query("select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'new', 'm', 100, 1000, now(), 0.1, 0.5, 1000, 1000)", [userA]);
    const { rows } = await db.query<{ question: string | null }>("select question from public.ai_followups where created_at < now() - interval '90 days'");
    expect(rows).toEqual([{ question: null }]);
  });

  it("counts requests still being answered at their reserved cost", async () => {
    await db.query("insert into auth.users (id) values ($1)", [userD]);
    const start = await startNextDay();
    const reserveAt = async (siteUsd: number) => {
      const { rows } = await db.query<{ result: Reserve }>(
        "select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'why?', 'model', 100, 100, $2, 1, 1, $3, 1000, 400000, 600000) as result",
        [userD, start, siteUsd],
      );
      return rows[0].result;
    };
    expect((await reserveAt(0.9)).status).toBe("site_cap");
    const reserved = await reserveAt(1);
    expect(reserved.status).toBe("ok");
    const { rows } = await db.query("select input_tokens, output_tokens, answer from public.ai_followups where id = $1", [reserved.id]);
    expect(rows).toEqual([{ input_tokens: 400000, output_tokens: 600000, answer: null }]);
    expect((await reserveAt(1.9)).status).toBe("site_cap");
    await db.query("update public.ai_followups set answer = 'done', input_tokens = 1000, output_tokens = 1000 where id = $1", [reserved.id]);
    expect((await reserveAt(1.9)).status).toBe("ok");
  });

  it("admits only as many simultaneous requests as the site budget covers", async () => {
    const start = await startNextDay();
    const statuses = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const { rows } = await db.query<{ result: Reserve }>(
          "select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'why?', 'model', 100, 100, $2, 1, 1, 2, 1000, 0, 1000000) as result",
          [userD, start],
        );
        return rows[0].result.status;
      }),
    );
    expect(statuses.filter((status) => status === "ok")).toHaveLength(2);
    expect(statuses.filter((status) => status === "site_cap")).toHaveLength(3);
  });

  it("lets users read only their own rows and never write", async () => {
    const own = await asRole(db, "authenticated", userA, async (tx) => (await tx.query<{ user_id: string }>("select distinct user_id from public.ai_followups")).rows);
    expect(own).toEqual([{ user_id: userA }]);
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query("insert into public.ai_followups (user_id, question_id, locale, model) values ($1, 'N5-GRA-0001', 'en', 'm')", [userA]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("update public.ai_followups set flagged = true")),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query("select public.reserve_ai_followup($1, 'N5-GRA-0001', 'en', 'q', 'm', 100, 1000, now(), 0, 0, 100, 100)", [userA]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
