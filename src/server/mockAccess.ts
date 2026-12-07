import { parseScope } from "@/domain/access";
import type { Level } from "@/domain/jlpt";
import { FREE_EXAM_SESSIONS_PER_LEVEL, mockAccess, type MockAccess, type MockViewer } from "@/domain/mockAccess";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getSignedInUser>>>;

async function countExamSessions(userId: string, level: Level): Promise<number> {
  const service = createServiceClient();
  if (!service) return 0;
  const { count, error } = await service
    .from("mock_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("mode", "exam")
    .like("mock_id", `${level}-%`);
  return error || count === null ? FREE_EXAM_SESSIONS_PER_LEVEL : count;
}

async function viewerOf(user: SignedInUser | null, level: Level, mockId: string): Promise<MockViewer> {
  if (!user) return { kind: "guest" };
  const scope = parseScope(`mock:${mockId}`);
  if (scope && (await hasAccess(user, scope))) return { kind: "passHolder" };
  return { kind: "free", examSessionsUsed: await countExamSessions(user.id, level) };
}

export async function resolveMockAccess(
  level: Level,
  mockId: string,
): Promise<{ user: SignedInUser | null; access: MockAccess }> {
  const user = await getSignedInUser();
  return { user, access: mockAccess(mockId, await viewerOf(user, level, mockId)) };
}
