import { NextResponse } from "next/server";
import { parseScope } from "@/domain/access";
import { parseLevel } from "@/domain/jlpt";
import { getSignedInUser, hasAccess } from "@/server/access";
import { createServiceClient } from "@/server/admin";
import { signR2GetUrl } from "@/server/r2Sign";

const QUESTION_AUDIO_PATTERN = /^N([1-5])-(VOC|GRA|REA|LIS)-([0-9]{4}|G[0-9]{3})$/;
const VOCAB_AUDIO_PATTERN = /^N([1-5])-WORD-[0-9]{4}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ audioId: string }> },
) {
  const { audioId } = await context.params;
  const vocabMatch = VOCAB_AUDIO_PATTERN.exec(audioId);
  const questionMatch = QUESTION_AUDIO_PATTERN.exec(audioId);
  if (!vocabMatch && !questionMatch) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const levelDigit = vocabMatch ? vocabMatch[1] : questionMatch![1];
  const level = parseLevel(`n${levelDigit}`);
  if (!level) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  if (vocabMatch) {
    const { data: vocabRow } = await service
      .from("vocab_entries")
      .select("id, is_free")
      .eq("audio_id", audioId)
      .eq("is_active", true)
      .maybeSingle();
    if (!vocabRow) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (!vocabRow.is_free) {
      const user = await getSignedInUser();
      if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      if (!(await hasAccess(user, `level:${level}`))) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
    }
    const signedUrl = await signR2GetUrl(`${audioId}.mp3`, 300);
    if (!signedUrl) {
      return NextResponse.json({ error: "audio_unavailable" }, { status: 503 });
    }
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const [{ data: directQuestions }, { data: matchingPassages }] = await Promise.all([
    service
      .from("questions")
      .select("id, is_free")
      .eq("audio_id", audioId)
      .eq("is_active", true),
    service
      .from("passages")
      .select("id")
      .eq("audio_id", audioId),
  ]);

  const passageIds = (matchingPassages ?? []).map((row) => String(row.id));
  const { data: groupedQuestions } = passageIds.length
    ? await service
        .from("questions")
        .select("id, is_free")
        .in("group_id", passageIds)
        .eq("is_active", true)
    : { data: [] };

  const linked = [
    ...((directQuestions ?? []) as { id: string; is_free: boolean }[]),
    ...((groupedQuestions ?? []) as { id: string; is_free: boolean }[]),
  ];
  if (linked.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const isFree = linked.some((question) => question.is_free === true);
  if (!isFree) {
    const user = await getSignedInUser();
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    let allowed = await hasAccess(user, `level:${level}`);
    if (!allowed) {
      const questionIds = [...new Set(linked.map((question) => question.id))];
      const { data: mockRows } = await service
        .from("mock_questions")
        .select("mock_id")
        .in("question_id", questionIds);
      const mockIds = [...new Set((mockRows ?? []).map((row) => String(row.mock_id)))];
      for (const mockId of mockIds) {
        const mockScope = parseScope(`mock:${mockId}`);
        if (mockScope && (await hasAccess(user, mockScope))) {
          allowed = true;
          break;
        }
      }
    }
    if (!allowed) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }

  const signedUrl = await signR2GetUrl(`${audioId}.mp3`, 300);
  if (!signedUrl) {
    return NextResponse.json({ error: "audio_unavailable" }, { status: 503 });
  }

  return NextResponse.redirect(signedUrl, {
    status: 302,
    headers: { "Cache-Control": "private, no-store" },
  });
}
