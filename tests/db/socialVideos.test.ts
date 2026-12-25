import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const user = "00000000-0000-4000-8000-00000000000a";
const admin = "00000000-0000-4000-8000-00000000000b";

const insertVideo = `insert into public.social_videos (post_date, edition, question_id, video_key, seconds)
  values ('2026-12-26', 'en', 'N2-VOC-0114', 'social/2026-12-26/munch/en-N2-VOC-0114.mp4', 15.4)`;

const insufficientPrivilege = { code: "42501" };
const checkViolation = { code: "23514" };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1), ($2)", [user, admin]);
  });
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [admin]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("social_videos", () => {
  it("has row level security", async () => {
    const { rows } = await db.query("select relrowsecurity from pg_class where oid = 'public.social_videos'::regclass");
    expect(rows).toEqual([{ relrowsecurity: true }]);
  });

  it.each([
    ["anon", null],
    ["authenticated", user],
    ["authenticated", admin],
  ] as const)("cannot be read or written by %s %s", async (role, id) => {
    await expect(asRole(db, role, id, (tx) => tx.query("select * from public.social_videos"))).rejects.toMatchObject(insufficientPrivilege);
    await expect(asRole(db, role, id, (tx) => tx.query(insertVideo))).rejects.toMatchObject(insufficientPrivilege);
  });

  it("lets the service role store a day again without a duplicate", async () => {
    const rows = await asRole(db, "service_role", null, async (tx) => {
      await tx.query(insertVideo);
      await tx.query(`${insertVideo} on conflict (post_date, edition) do update set seconds = 16`);
      return (await tx.query("select edition, seconds::float as seconds from public.social_videos")).rows;
    });
    expect(rows).toEqual([{ edition: "en", seconds: 16 }]);
  });

  it("only accepts files in the social folder", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query(insertVideo.replace("'social/", "'audio/"))),
    ).rejects.toMatchObject(checkViolation);
  });
});
