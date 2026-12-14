import { contentScope } from "@/domain/access";
import { pickWeakSpots, tallyAttempts, visibleWeakSpots, WEAK_SPOT_WINDOW_DAYS, type WeakSpotsView } from "@/practice/weakSpots";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

export async function loadWeakSpots(now = Date.now()): Promise<WeakSpotsView | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();
  if (!user || !service) return null;
  const since = new Date(now - WEAK_SPOT_WINDOW_DAYS * 86_400_000).toISOString();
  const pageSize = 1000;
  const rows: { questionId: string; correct: boolean }[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await service
      .from("attempts")
      .select("question_id, is_correct")
      .eq("user_id", user.id)
      .gte("answered_at", since)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data) return null;
    const batch = data as { question_id: string; is_correct: boolean }[];
    rows.push(...batch.map((row) => ({ questionId: row.question_id, correct: row.is_correct })));
    if (batch.length < pageSize) break;
  }
  if (rows.length === 0) return null;
  const spots = pickWeakSpots(tallyAttempts(rows));
  const access = await Promise.all(spots.map((spot) => hasAccess(user, contentScope(spot))));
  return visibleWeakSpots(spots, access);
}
