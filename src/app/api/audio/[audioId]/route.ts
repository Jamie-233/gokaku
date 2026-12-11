import { NextResponse } from "next/server";
import { audioObjectKey, parseAudioId, type AudioRef } from "@/audio/keys";
import { contentScope, parseScope } from "@/domain/access";
import { getSignedInUser, hasAccess } from "@/server/access";
import { createServiceClient } from "@/server/admin";
import { audioDelivery } from "@/server/audioCache";
import { examAudioGate, studyAudioGate, type AudioGate } from "@/server/audioAccess";
import { signR2GetUrl } from "@/server/r2Sign";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

async function readExamAudio(service: ServiceClient, audioId: string): Promise<{ gate: AudioGate; questionIds: string[] }> {
  const [{ data: directQuestions }, { data: matchingPassages }] = await Promise.all([
    service.from("questions").select("id, is_free").eq("audio_id", audioId).eq("is_active", true),
    service.from("passages").select("id").or(`audio_id.eq.${audioId},id.eq.${audioId}`),
  ]);

  const passageIds = (matchingPassages ?? []).map((row) => String(row.id));
  const { data: groupedQuestions } = passageIds.length
    ? await service.from("questions").select("id, is_free").in("group_id", passageIds).eq("is_active", true)
    : { data: [] };

  const linked = [
    ...((directQuestions ?? []) as { id: string; is_free: boolean }[]),
    ...((groupedQuestions ?? []) as { id: string; is_free: boolean }[]),
  ];
  return { gate: examAudioGate(linked), questionIds: [...new Set(linked.map((question) => question.id))] };
}

async function readStudyGate(service: ServiceClient, ref: Exclude<AudioRef, { kind: "exam" }>): Promise<AudioGate> {
  const table = ref.kind === "word" ? "vocab_entries" : ref.table;
  const { data } = await service
    .from(table)
    .select("is_free, examples")
    .eq("id", ref.entryId)
    .eq("is_active", true)
    .maybeSingle();
  return studyAudioGate(data as { is_free: boolean; examples: unknown } | null, ref.kind === "example" ? ref.exampleIndex : null);
}

async function ownsMockWith(service: ServiceClient, user: { id: string }, questionIds: string[]): Promise<boolean> {
  if (questionIds.length === 0) return false;
  const { data: mockRows } = await service.from("mock_questions").select("mock_id").in("question_id", questionIds);
  for (const mockId of new Set((mockRows ?? []).map((row) => String(row.mock_id)))) {
    const mockScope = parseScope(`mock:${mockId}`);
    if (mockScope && (await hasAccess(user, mockScope))) return true;
  }
  return false;
}

export async function GET(_request: Request, context: { params: Promise<{ audioId: string }> }) {
  const { audioId } = await context.params;
  const ref = parseAudioId(audioId);
  if (!ref) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  const { gate, questionIds } =
    ref.kind === "exam" ? await readExamAudio(service, audioId) : { gate: await readStudyGate(service, ref), questionIds: [] };
  if (gate === "missing") return NextResponse.json({ error: "not_found" }, { status: 404 });

  if (gate === "paid") {
    const user = await getSignedInUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const allowed = (await hasAccess(user, contentScope(ref))) || (await ownsMockWith(service, user, questionIds));
    if (!allowed) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const delivery = audioDelivery(new Date());
  const signedUrl = await signR2GetUrl(audioObjectKey(ref), delivery.signed);
  if (!signedUrl) return NextResponse.json({ error: "audio_unavailable" }, { status: 503 });
  return NextResponse.redirect(signedUrl, { status: 302, headers: { "Cache-Control": delivery.redirectCacheControl } });
}
