"use server";

import type { StudyStatus } from "@/study/model";
import { getSignedInUser } from "./access";
import { createServiceClient } from "./admin";

const VALID_ID = /^N[1-5]-(WORD|GRAM)-[0-9]{4}$/;

export async function setStudyItemStatus(
  itemType: unknown,
  itemId: unknown,
  status: unknown,
): Promise<{ ok: boolean }> {
  if (itemType !== "vocab" && itemType !== "grammar") return { ok: false };
  if (typeof itemId !== "string" || !VALID_ID.test(itemId)) return { ok: false };
  if (status !== "learning" && status !== "mastered" && status !== null) return { ok: false };

  const user = await getSignedInUser();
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
): Promise<{ ok: boolean; count: number }> {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, count: 0 };
  const user = await getSignedInUser();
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
