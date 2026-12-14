import { getSignedInUser } from "@/server/access";
import { flagAiFollowup, handleFollowup, isAiFollowupEnabled, liveFollowupDeps } from "@/server/aiFollowup";

export async function POST(request: Request) {
  return handleFollowup(request, liveFollowupDeps());
}

export async function PATCH(request: Request) {
  if (!(await isAiFollowupEnabled())) return Response.json({ error: "not_found" }, { status: 404 });
  const user = await getSignedInUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== "number" || !Number.isInteger(body.id)) return Response.json({ error: "invalid" }, { status: 400 });
  const ok = await flagAiFollowup(user.id, body.id);
  return Response.json({ ok }, { status: ok ? 200 : 404 });
}
