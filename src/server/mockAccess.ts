import { parseScope } from "@/domain/access";
import type { Level } from "@/domain/jlpt";
import { mockAccess, type MockAccess, type MockViewer } from "@/domain/mockAccess";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getSignedInUser>>>;

async function freeExamRunUsed(userId: string, level: Level): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return true;
  const { data, error } = await service
    .from("free_exam_runs")
    .select("user_id")
    .eq("user_id", userId)
    .eq("level", level)
    .maybeSingle();
  return error !== null || data !== null;
}

export async function claimFreeExamRun(userId: string, level: Level): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { data, error } = await service
    .from("free_exam_runs")
    .upsert({ user_id: userId, level }, { onConflict: "user_id,level", ignoreDuplicates: true })
    .select("user_id");
  return error === null && data?.length === 1;
}

async function viewerOf(user: SignedInUser | null, level: Level, mockId: string): Promise<MockViewer> {
  if (!user) return { kind: "guest" };
  const scope = parseScope(`mock:${mockId}`);
  if (scope && (await hasAccess(user, scope))) return { kind: "passHolder" };
  return { kind: "free", freeExamRunUsed: await freeExamRunUsed(user.id, level) };
}

export async function resolveMockAccess(
  level: Level,
  mockId: string,
): Promise<{ user: SignedInUser | null; access: MockAccess }> {
  const user = await getSignedInUser();
  return { user, access: mockAccess(mockId, await viewerOf(user, level, mockId)) };
}
