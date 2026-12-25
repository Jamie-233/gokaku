"use server";

import type { StudyStatus } from "@/study/model";
import { sanitizeSrsCard, type SrsCardState, type SrsMap } from "@/study/srs";
import { getSignedInUser } from "./access";
import { createServiceClient } from "./admin";

const VALID_ID = /^N[1-5]-(WORD|GRAM)-[0-9]{4}$/;

async function signedInLearner(learnerId: unknown) {
  const user = await getSignedInUser();
  return user && user.id === learnerId ? user : null;
}

type DbSrsRow = {
  item_id: string;
  srs_due_at: string | null;
  srs_interval_days: number | null;
  srs_ease: number | string | null;
  srs_reps: number | null;
  srs_lapses: number | null;
  srs_last_reviewed_at: string | null;
};

function rowToSrsCard(row: DbSrsRow): SrsCardState | null {
  if (!row.srs_due_at || !row.srs_last_reviewed_at) return null;
  const dueAt = Date.parse(row.srs_due_at);
  const lastReviewedAt = Date.parse(row.srs_last_reviewed_at);
  return sanitizeSrsCard({
    dueAt,
    intervalDays: row.srs_interval_days ?? 0,
    ease: typeof row.srs_ease === "string" ? Number(row.srs_ease) : (row.srs_ease ?? 2.5),
    reps: row.srs_reps ?? 0,
    lapses: row.srs_lapses ?? 0,
    lastReviewedAt,
  });
}

function statusFromCard(card: SrsCardState): StudyStatus {
  if (card.reps === 0) return "learning";
  if (card.reps >= 2 && card.intervalDays >= 7) return "mastered";
  if (card.intervalDays >= 4 && card.reps === 1) return "mastered";
  return "learning";
}

export async function setStudyItemStatus(
  itemType: unknown,
  itemId: unknown,
  status: unknown,
  learnerId: unknown,
): Promise<{ ok: boolean }> {
  if (itemType !== "vocab" && itemType !== "grammar") return { ok: false };
  if (typeof itemId !== "string" || !VALID_ID.test(itemId)) return { ok: false };
  if (status !== "learning" && status !== "mastered" && status !== null) return { ok: false };

  const user = await signedInLearner(learnerId);
  const service = createServiceClient();
  if (!user || !service) return { ok: false };

  if (status === null) {
    const { error } = await service
      .from("user_study_progress")
      .delete()
      .eq("user_id", user.id)
      .eq("item_type", itemType)
      .eq("item_id", itemId);
    return { ok: !error };
  }

  const { error } = await service.from("user_study_progress").upsert(
    {
      user_id: user.id,
      item_type: itemType,
      item_id: itemId,
      status: status as StudyStatus,
    },
    { onConflict: "user_id,item_type,item_id" },
  );
  return { ok: !error };
}

export async function syncLocalStudyProgress(
  entries: unknown,
  learnerId: unknown,
): Promise<{ ok: boolean; count: number }> {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, count: 0 };
  const user = await signedInLearner(learnerId);
  const service = createServiceClient();
  if (!user || !service) return { ok: false, count: 0 };

  const rows: { user_id: string; item_type: "vocab" | "grammar"; item_id: string; status: StudyStatus }[] = [];
  for (const entry of entries.slice(0, 500)) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as { itemType?: unknown; itemId?: unknown; status?: unknown };
    if (candidate.itemType !== "vocab" && candidate.itemType !== "grammar") continue;
    if (typeof candidate.itemId !== "string" || !VALID_ID.test(candidate.itemId)) continue;
    if (candidate.status !== "learning" && candidate.status !== "mastered") continue;
    rows.push({
      user_id: user.id,
      item_type: candidate.itemType,
      item_id: candidate.itemId,
      status: candidate.status,
    });
  }
  if (rows.length === 0) return { ok: true, count: 0 };

  const { error } = await service
    .from("user_study_progress")
    .upsert(rows, { onConflict: "user_id,item_type,item_id" });
  return { ok: !error, count: error ? 0 : rows.length };
}

export async function loadStudySrsCards(
  itemType: unknown,
  learnerId: unknown,
): Promise<{ ok: boolean; cards: SrsMap }> {
  if (itemType !== "vocab" && itemType !== "grammar") return { ok: false, cards: {} };
  const user = await signedInLearner(learnerId);
  const service = createServiceClient();
  if (!user || !service) return { ok: false, cards: {} };

  const { data, error } = await service
    .from("user_study_progress")
    .select("item_id, srs_due_at, srs_interval_days, srs_ease, srs_reps, srs_lapses, srs_last_reviewed_at")
    .eq("user_id", user.id)
    .eq("item_type", itemType)
    .not("srs_due_at", "is", null);

  if (error || !data) return { ok: false, cards: {} };

  const cards: SrsMap = {};
  for (const row of data as DbSrsRow[]) {
    const card = rowToSrsCard(row);
    if (card) cards[row.item_id] = card;
  }
  return { ok: true, cards };
}

export async function saveStudySrsCard(
  itemType: unknown,
  itemId: unknown,
  rawCard: unknown,
  status: unknown,
  learnerId: unknown,
): Promise<{ ok: boolean }> {
  if (itemType !== "vocab" && itemType !== "grammar") return { ok: false };
  if (typeof itemId !== "string" || !VALID_ID.test(itemId)) return { ok: false };
  const card = sanitizeSrsCard(rawCard);
  if (!card) return { ok: false };

  const user = await signedInLearner(learnerId);
  const service = createServiceClient();
  if (!user || !service) return { ok: false };

  const resolvedStatus: StudyStatus =
    status === "learning" || status === "mastered" ? status : statusFromCard(card);

  const { error } = await service.from("user_study_progress").upsert(
    {
      user_id: user.id,
      item_type: itemType,
      item_id: itemId,
      status: resolvedStatus,
      srs_due_at: new Date(card.dueAt).toISOString(),
      srs_interval_days: card.intervalDays,
      srs_ease: card.ease,
      srs_reps: card.reps,
      srs_lapses: card.lapses,
      srs_last_reviewed_at: new Date(card.lastReviewedAt).toISOString(),
    },
    { onConflict: "user_id,item_type,item_id" },
  );

  if (error) {
    const fallback = await service.from("user_study_progress").upsert(
      {
        user_id: user.id,
        item_type: itemType,
        item_id: itemId,
        status: resolvedStatus,
      },
      { onConflict: "user_id,item_type,item_id" },
    );
    return { ok: !fallback.error };
  }

  return { ok: true };
}

export async function syncLocalStudySrs(
  entries: unknown,
  learnerId: unknown,
): Promise<{ ok: boolean; count: number }> {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, count: 0 };
  const user = await signedInLearner(learnerId);
  const service = createServiceClient();
  if (!user || !service) return { ok: false, count: 0 };

  const rows: Array<{
    user_id: string;
    item_type: "vocab" | "grammar";
    item_id: string;
    status: StudyStatus;
    srs_due_at: string;
    srs_interval_days: number;
    srs_ease: number;
    srs_reps: number;
    srs_lapses: number;
    srs_last_reviewed_at: string;
  }> = [];

  for (const entry of entries.slice(0, 500)) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as { itemType?: unknown; itemId?: unknown; card?: unknown; status?: unknown };
    if (candidate.itemType !== "vocab" && candidate.itemType !== "grammar") continue;
    if (typeof candidate.itemId !== "string" || !VALID_ID.test(candidate.itemId)) continue;
    const card = sanitizeSrsCard(candidate.card);
    if (!card) continue;
    const status: StudyStatus =
      candidate.status === "learning" || candidate.status === "mastered"
        ? candidate.status
        : statusFromCard(card);
    rows.push({
      user_id: user.id,
      item_type: candidate.itemType,
      item_id: candidate.itemId,
      status,
      srs_due_at: new Date(card.dueAt).toISOString(),
      srs_interval_days: card.intervalDays,
      srs_ease: card.ease,
      srs_reps: card.reps,
      srs_lapses: card.lapses,
      srs_last_reviewed_at: new Date(card.lastReviewedAt).toISOString(),
    });
  }

  if (rows.length === 0) return { ok: true, count: 0 };

  const { error } = await service
    .from("user_study_progress")
    .upsert(rows, { onConflict: "user_id,item_type,item_id" });
  return { ok: !error, count: error ? 0 : rows.length };
}
