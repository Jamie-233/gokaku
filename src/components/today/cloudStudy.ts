import { loadAttempts, loadCloudMistakes } from "@/server/attempts";
import { summarizeCloudStudy, type CloudStudy } from "./cloudStudyModel";

export async function loadCloudStudy(userId: string): Promise<CloudStudy | null> {
  const [attempts, book] = await Promise.all([loadAttempts(userId), loadCloudMistakes(userId)]);
  if (!attempts || !book) return null;
  const answered = attempts.map((row) => ({ questionId: row.question_id, answeredAt: Date.parse(row.answered_at) }));
  const mistakes = book.items.map(({ questionId, dueAt }) => ({ questionId, dueAt }));
  return summarizeCloudStudy(answered, mistakes, Date.now());
}
