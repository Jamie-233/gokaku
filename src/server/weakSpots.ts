import { contentScope } from "@/domain/access";
import { isFreeExam, parseContentId, type ExamId } from "@/domain/exams";
import { pickWeakSpots, tallyAttempts, visibleWeakSpots, WEAK_SPOT_WINDOW_DAYS, type WeakSpotsView } from "@/practice/weakSpots";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

async function loadQuestionTypes(service: ServiceClient, questionIds: readonly string[]): Promise<Map<string, string>> {
  const types = new Map<string, string>();
  const chunkSize = 500;
  for (let from = 0; from < questionIds.length; from += chunkSize) {
    const chunk = questionIds.slice(from, from + chunkSize);
    const { data, error } = await service.from("questions").select("id, question_type").in("id", chunk);
    if (error || !data) continue;
    for (const row of data as { id: string; question_type: string | null }[]) {
      if (row.question_type) types.set(row.id, row.question_type);
    }
  }
  return types;
}

export async function loadWeakSpots(now = Date.now(), examFilter?: ExamId): Promise<WeakSpotsView | null> {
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
  const scopedRows = examFilter ? rows.filter((row) => parseContentId(row.questionId)?.exam === examFilter) : rows;
  if (scopedRows.length === 0) return null;
  const toeicIds = [...new Set(scopedRows.filter((row) => parseContentId(row.questionId)?.exam === "toeic").map((row) => row.questionId))];
  const questionTypes = toeicIds.length > 0 ? await loadQuestionTypes(service, toeicIds) : new Map<string, string>();
  const enriched = scopedRows.map((row) => ({ ...row, questionType: questionTypes.get(row.questionId) ?? null }));
  const spots = pickWeakSpots(tallyAttempts(enriched));
  const access = await Promise.all(spots.map((spot) => (isFreeExam(spot.exam) ? true : hasAccess(user, contentScope(spot)))));
  return visibleWeakSpots(spots, access);
}
