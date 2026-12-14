import { contentScope } from "@/domain/access";
import { freeWeakSpots, pickWeakSpots, tallyAttempts, WEAK_SPOT_WINDOW_DAYS, type WeakSpotsView } from "@/practice/weakSpots";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

export async function loadWeakSpots(now = Date.now()): Promise<WeakSpotsView | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();
  if (!user || !service) return null;
  const since = new Date(now - WEAK_SPOT_WINDOW_DAYS * 86_400_000).toISOString();
  const { data, error } = await service
    .from("attempts")
    .select("question_id, is_correct")
    .eq("user_id", user.id)
    .gte("answered_at", since);
  if (error || !data || data.length === 0) return null;
  const rows = (data as { question_id: string; is_correct: boolean }[]).map((row) => ({
    questionId: row.question_id,
    correct: row.is_correct,
  }));
  const spots = pickWeakSpots(tallyAttempts(rows));
  const access = await Promise.all(spots.map((spot) => hasAccess(user, contentScope(spot))));
  const full = access.every(Boolean);
  return { spots: full ? spots : freeWeakSpots(spots), full };
}
