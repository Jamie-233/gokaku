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
