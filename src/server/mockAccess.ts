import { parseScope } from "@/domain/access";
import { isFreeExam } from "@/domain/exams";
import { mockAccess, type MockAccess, type MockViewer } from "@/domain/mockAccess";
import type { MockTarget } from "@/domain/mockExam";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getSignedInUser>>>;

async function freeExamRunUsed(userId: string, { exam, level }: MockTarget): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return true;
  const { data, error } = await service
    .from("free_exam_runs")
    .select("user_id")
    .eq("user_id", userId)
    .eq("exam", exam)
    .eq("level", level)
    .maybeSingle();
  return error !== null || data !== null;
}

export async function claimFreeExamRun(userId: string, { exam, level }: MockTarget): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { data, error } = await service
    .from("free_exam_runs")
    .upsert({ user_id: userId, exam, level }, { onConflict: "user_id,exam,level", ignoreDuplicates: true })
    .select("user_id");
  return error === null && data?.length === 1;
}

async function viewerOf(user: SignedInUser | null, target: MockTarget): Promise<MockViewer> {
  if (!user) return { kind: "guest" };
  if (isFreeExam(target.exam)) return { kind: "passHolder" };
  const scope = parseScope(`mock:${target.mockId}`);
  if (scope && (await hasAccess(user, scope))) return { kind: "passHolder" };
  return { kind: "free", freeExamRunUsed: await freeExamRunUsed(user.id, target) };
}

export async function resolveMockAccess(target: MockTarget): Promise<{ user: SignedInUser | null; access: MockAccess }> {
  const user = await getSignedInUser();
  return { user, access: mockAccess(target.mockId, await viewerOf(user, target)) };
}
