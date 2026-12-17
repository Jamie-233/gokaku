import path from "node:path";
import { cache } from "react";
import type { Locale } from "next-intl";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import type { Content } from "@/content/model";
import { parseQuestionType, type QuestionType } from "@/content/questionTypes";
import { validateContent } from "@/content/validate";
import { preAnswerImage, withheldChoices } from "@/content/localImages";
import { isFreeMock, type MockAccess } from "@/domain/mockAccess";
import {
  gradeMock,
  mockMinutes,
  mockParts,
  parseMockTarget,
  type MockExamId,
  type MockGrade,
  type MockPartKey,
  type MockTarget,
} from "@/domain/mockExam";
import { answersCountedAtSubmit, parseMockMode, type MockMode, type TimedSession } from "@/domain/mockMode";
import { isLanguageCode, pickExplanation, type Explanations, type LanguageCode } from "@/i18n/languages";
import { createServiceClient } from "./admin";
import { resolveMockAccess } from "./mockAccess";

export type MockSummary = {
  mockId: string;
  level: string;
  questionCount: number;
  totalMinutes: number;
  isFree: boolean;
  source: "database" | "sample";
};

export type MockQuestionItem = {
  position: number;
  id: string;
  section: string;
  questionType: QuestionType | null;
  stem: string;
  choices: string[];
  passage: string | null;
  audioId: string | null;
  imageId: string | null;
};

export type MockPart = {
  key: MockPartKey;
  officialName: string;
  minutes: number;
  questions: MockQuestionItem[];
};

export type MockExamLoad =
  | { kind: "notFound" }
  | { kind: "locked"; target: MockTarget; signedIn: boolean }
  | {
      kind: "ready";
      source: "database" | "sample";
      target: MockTarget;
      totalMinutes: number;
      access: MockAccess;
      parts: MockPart[];
    };

export type MockQuestionReview = {
  position: number;
  questionId: string;
  section: string;
  stem: string;
  choices: string[];
  passage: string | null;
  imageId: string | null;
  choice: number | null;
  answer: number;
  correct: boolean;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
};

export type MockResultDetail = {
  target: MockTarget;
  submittedAt: string;
  mode: MockMode | null;
  grade: MockGrade;
  review: MockQuestionReview[];
};

type InternalMockQuestion = MockQuestionItem & {
  transcript: string | null;
  answer: number;
  explanations: Explanations;
};

type InternalMock = {
  source: "database" | "sample";
  target: MockTarget;
  questions: InternalMockQuestion[];
};

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

const loadSampleContent = cache(async (): Promise<Content> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return content;
});

function groupIntoParts(target: MockTarget, questions: readonly MockQuestionItem[]): MockPart[] {
  return mockParts(target)
    .map((part) => ({
      key: part.key,
      officialName: part.officialName,
      minutes: part.minutes,
      questions: questions.filter((question) => part.sections.includes(question.section)),
    }))
    .filter((part) => part.questions.length > 0);
}

async function loadInternalMockFromDb(service: ServiceClient, target: MockTarget): Promise<InternalMock | null> {
  const { mockId } = target;
  const { data: mockRow } = await service
    .from("mocks")
    .select("id, level, is_active")
    .eq("id", mockId)
    .eq("level", target.level)
    .eq("is_active", true)
    .maybeSingle();
  if (!mockRow) return null;

  const { data: entries } = await service
    .from("mock_questions")
    .select("position, question_id")
    .eq("mock_id", mockId)
    .order("position", { ascending: true });
  if (!entries || entries.length === 0) return null;

  const questionIds = entries.map((entry) => String(entry.question_id));
  const [{ data: questionRows }, { data: explanationRows }] = await Promise.all([
    service
      .from("questions")
      .select("id, section, question_type, group_id, stem, choices, answer, audio_id, image_id")
      .in("id", questionIds)
      .eq("is_active", true),
    service.from("question_explanations").select("question_id, language, body").in("question_id", questionIds),
  ]);
  if (!questionRows || questionRows.length === 0) return null;

  const groupIds = [
    ...new Set(
      questionRows
        .map((row) => row.group_id)
        .filter((value): value is string => typeof value === "string" && value.length > 0),
    ),
  ];
  const passages = new Map<string, { body: string | null; audio_id: string | null; transcript: string | null }>();
  if (groupIds.length > 0) {
    const { data: passageRows } = await service.from("passages").select("id, body, audio_id, transcript").in("id", groupIds);
    for (const row of (passageRows ?? []) as { id: string; body: string | null; audio_id: string | null; transcript: string | null }[]) {
      passages.set(row.id, { body: row.body, audio_id: row.audio_id, transcript: row.transcript });
    }
  }

  const explanationsMap = new Map<string, Explanations>();
  for (const row of (explanationRows ?? []) as { question_id: string; language: string; body: string }[]) {
    if (!isLanguageCode(row.language)) continue;
    const current = explanationsMap.get(row.question_id) ?? {};
    current[row.language] = row.body;
    explanationsMap.set(row.question_id, current);
  }

  const byId = new Map(
    (
      questionRows as {
        id: string;
        section: string;
        question_type: string;
        group_id: string | null;
        stem: string | null;
        choices: string[];
        answer: number;
        audio_id: string | null;
        image_id: string | null;
      }[]
    ).map((row) => [row.id, row]),
  );

  const questions: InternalMockQuestion[] = [];
  for (const entry of entries as { position: number; question_id: string }[]) {
    const q = byId.get(entry.question_id);
    if (!q) continue;
    const passage = q.group_id ? passages.get(q.group_id) : undefined;
    questions.push({
      position: entry.position,
      id: q.id,
      section: q.section,
      questionType: parseQuestionType(q.question_type),
      stem: q.stem ?? "",
      choices: q.choices,
      passage: passage?.body ?? null,
      audioId: q.audio_id ?? passage?.audio_id ?? null,
      imageId: q.image_id,
      transcript: passage?.transcript ?? null,
      answer: q.answer,
      explanations: explanationsMap.get(q.id) ?? {},
    });
  }

  return questions.length > 0 ? { source: "database", target, questions } : null;
}

async function loadInternalMockFromSamples(target: MockTarget): Promise<InternalMock | null> {
  const content = await loadSampleContent();
  const entries = content.mockEntries
    .filter((entry) => entry.mockId === target.mockId)
    .sort((a, b) => a.position - b.position);
  if (entries.length === 0) return null;

  const byId = new Map(content.questions.filter((q) => q.isActive).map((q) => [q.id, q]));
  const passages = new Map(content.passages.map((p) => [p.id, p]));
  const questions: InternalMockQuestion[] = [];
  for (const entry of entries) {
    const q = byId.get(entry.questionId);
    if (!q) continue;
    const passage = q.group ? passages.get(q.group.id) : undefined;
    questions.push({
      position: entry.position,
      id: q.id,
      section: q.section,
      questionType: q.questionType,
      stem: q.stem,
      choices: q.choices,
      passage: passage?.body ?? null,
      audioId: q.audioId ?? passage?.audioId ?? null,
      imageId: q.imageId,
      transcript: passage?.transcript ?? null,
      answer: q.answer,
      explanations: q.explanations,
    });
  }
  return questions.length > 0 ? { source: "sample", target, questions } : null;
}

async function loadInternalMock(target: MockTarget): Promise<InternalMock | null> {
  const service = createServiceClient();
  return (service && (await loadInternalMockFromDb(service, target))) || loadInternalMockFromSamples(target);
}

function mockSummary(mockId: string, questionCount: number, source: MockSummary["source"]): MockSummary[] {
  const target = parseMockTarget(mockId);
  if (!target || questionCount === 0) return [];
  return [{ mockId, level: target.level, questionCount, totalMinutes: mockMinutes(target), isFree: isFreeMock(mockId), source }];
}

export async function listMocks({ exam, level }: { exam: MockExamId; level: string }): Promise<MockSummary[]> {
  const service = createServiceClient();
  if (service) {
    const { data: mocks } = await service
      .from("mocks")
      .select("id")
      .eq("exam", exam)
      .eq("level", level)
      .eq("is_active", true)
      .order("id", { ascending: true });
    if (mocks && mocks.length > 0) {
      const mockIds = mocks.map((m) => String(m.id));
      const { data: mqRows } = await service.from("mock_questions").select("mock_id, question_id").in("mock_id", mockIds);
      const qIds = [...new Set((mqRows ?? []).map((row) => String(row.question_id)))];
      const { data: qRows } = qIds.length
        ? await service.from("questions").select("id").in("id", qIds).eq("is_active", true)
        : { data: [] };
      const activeIds = new Set(((qRows ?? []) as { id: string }[]).map((row) => row.id));
      const counts = new Map<string, number>();
      for (const row of (mqRows ?? []) as { mock_id: string; question_id: string }[]) {
        if (activeIds.has(row.question_id)) counts.set(row.mock_id, (counts.get(row.mock_id) ?? 0) + 1);
      }
      return mockIds.flatMap((mockId) => mockSummary(mockId, counts.get(mockId) ?? 0, "database"));
    }
  }

  const content = await loadSampleContent();
  const counts = new Map<string, number>();
  const activeIds = new Set(content.questions.filter((q) => q.isActive).map((q) => q.id));
  for (const entry of content.mockEntries) {
    if (entry.exam !== exam || entry.level !== level || !activeIds.has(entry.questionId)) continue;
    counts.set(entry.mockId, (counts.get(entry.mockId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([mockId, count]) => mockSummary(mockId, count, "sample"));
}

export async function loadMockExam(mockId: string): Promise<MockExamLoad> {
  const target = parseMockTarget(mockId);
  const mock = target ? await loadInternalMock(target) : null;
  if (!target || !mock) return { kind: "notFound" };

  const { user, access } = await resolveMockAccess(target);
  if (!access.study) return { kind: "locked", target, signedIn: user !== null };

  const sanitized: MockQuestionItem[] = mock.questions.map((question) => {
    const image = preAnswerImage(question);
    return {
      position: question.position,
      id: question.id,
      section: question.section,
      questionType: question.questionType,
      stem: question.stem,
      choices: image.withholdChoices ? withheldChoices(question.choices) : question.choices,
      passage: image.withholdScene ? null : question.passage,
      audioId: question.audioId,
      imageId: image.imageId,
    };
  });

  return {
    kind: "ready",
    source: mock.source,
    target,
    totalMinutes: mockMinutes(target),
    access,
    parts: groupIntoParts(target, sanitized),
  };
}

export type OpenMockSession = TimedSession & { id: string };

export async function loadOpenMockSession(userId: string, mockId: string, sessionId: string): Promise<OpenMockSession | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data } = await service
    .from("mock_sessions")
    .select("id, mode, started_at, checkpoint_answers")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .eq("mock_id", mockId)
    .eq("status", "in_progress")
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    mode: parseMockMode(data.mode) ?? "study",
    startedAt: Date.parse(String(data.started_at)),
    checkpointAnswers: (data.checkpoint_answers ?? {}) as Record<string, number>,
  };
}

export type GradedMockExam = {
  sessionId: string | null;
  submittedAt: string;
  mode: MockMode;
  grade: MockGrade;
  review: MockQuestionReview[];
};

function gradeOf(
  target: MockTarget,
  visible: boolean,
  questions: readonly InternalMockQuestion[],
  review: readonly MockQuestionReview[],
  storedScore?: unknown,
): MockGrade {
  const items = questions.map((question, index) => ({
    section: question.section,
    questionType: question.questionType,
    correct: review[index]?.correct ?? false,
  }));
  return gradeMock(target, items, visible, storedScore);
}

export async function gradeAndSaveMockExam(input: {
  mockId: string;
  answers: Record<string, number>;
  mode: MockMode;
  locale: Locale;
  sessionId: string | null;
}): Promise<GradedMockExam | null> {
  const target = parseMockTarget(input.mockId);
  const mock = target ? await loadInternalMock(target) : null;
  if (!target || !mock) return null;

  const { user, access } = await resolveMockAccess(target);
  if (!access.study) return null;

  const service = mock.source === "database" && user ? createServiceClient() : null;
  const session = service && user && input.sessionId ? await loadOpenMockSession(user.id, input.mockId, input.sessionId) : null;
  const now = Date.now();
  const answers = answersCountedAtSubmit(session, input.answers, mockMinutes(target), now);

  const review: MockQuestionReview[] = mock.questions.map((question) => {
    const rawChoice = answers[question.id];
    const choice =
      typeof rawChoice === "number" && Number.isInteger(rawChoice) && rawChoice >= 1 && rawChoice <= question.choices.length
        ? rawChoice
        : null;
    const correct = choice === question.answer;
    const explanation = pickExplanation(question.explanations, input.locale);
    return {
      position: question.position,
      questionId: question.id,
      section: question.section,
      stem: question.stem,
      choices: question.choices,
      passage: question.passage,
      imageId: preAnswerImage(question).imageId,
      choice,
      answer: question.answer,
      correct,
      explanation: explanation?.text ?? "",
      explanationLanguage: explanation?.language ?? input.locale,
      transcript: question.transcript,
    };
  });

  const grade = gradeOf(target, access.breakdown, mock.questions, review);
  const { score } = grade;
  const submittedAt = new Date(now).toISOString();

  if (!service || !user) {
    return { sessionId: null, submittedAt, mode: input.mode, grade, review };
  }

  let persistedSessionId: string | null = null;
  if (session) {
    const { data: updated } = await service
      .from("mock_sessions")
      .update({ status: "submitted", submitted_at: submittedAt, score })
      .eq("id", session.id)
      .eq("status", "in_progress")
      .select("id")
      .maybeSingle();
    if (updated?.id) persistedSessionId = String(updated.id);
  } else {
    const { data: created } = await service
      .from("mock_sessions")
      .insert({
        user_id: user.id,
        mock_id: input.mockId,
        mode: "study",
        status: "submitted",
        submitted_at: submittedAt,
        score,
      })
      .select("id")
      .single();
    if (created?.id) persistedSessionId = String(created.id);
  }
  if (persistedSessionId) {
    const attemptRows = review
      .filter((item): item is MockQuestionReview & { choice: number } => item.choice !== null)
      .map((item) => ({
        user_id: user.id,
        question_id: item.questionId,
        choice: item.choice,
        is_correct: item.correct,
        mock_session_id: persistedSessionId,
        source: "mock" as const,
        answered_at: submittedAt,
      }));
    if (attemptRows.length > 0) {
      await service.from("attempts").insert(attemptRows);
    }
  }

  return { sessionId: persistedSessionId, submittedAt, mode: session?.mode ?? "study", grade, review };
}

export async function loadMockResult(mockId: string, sessionId: string, locale: Locale): Promise<MockResultDetail | null> {
  const target = parseMockTarget(mockId);
  if (!target || !/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const { user, access } = await resolveMockAccess(target);
  const service = createServiceClient();
  if (!user || !service) return null;

  const { data: session } = await service
    .from("mock_sessions")
    .select("id, mock_id, mode, status, submitted_at, score")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .eq("mock_id", mockId)
    .eq("status", "submitted")
    .maybeSingle();
  if (!session || !session.score || !session.submitted_at) return null;

  const mock = await loadInternalMockFromDb(service, target);
  if (!mock) return null;

  const { data: attemptRows } = await service
    .from("attempts")
    .select("question_id, choice, is_correct")
    .eq("user_id", user.id)
    .eq("mock_session_id", sessionId);
  const attemptsByQ = new Map(
    ((attemptRows ?? []) as { question_id: string; choice: number; is_correct: boolean }[]).map((row) => [row.question_id, row]),
  );

  const review: MockQuestionReview[] = mock.questions.map((question) => {
    const attempt = attemptsByQ.get(question.id);
    const explanation = pickExplanation(question.explanations, locale);
    return {
      position: question.position,
      questionId: question.id,
      section: question.section,
      stem: question.stem,
      choices: question.choices,
      passage: question.passage,
      imageId: preAnswerImage(question).imageId,
      choice: attempt?.choice ?? null,
      answer: question.answer,
      correct: attempt?.is_correct ?? false,
      explanation: explanation?.text ?? "",
      explanationLanguage: explanation?.language ?? locale,
      transcript: question.transcript,
    };
  });

  return {
    target,
    submittedAt: String(session.submitted_at),
    mode: parseMockMode(session.mode),
    grade: gradeOf(target, access.breakdown, mock.questions, review, session.score),
    review,
  };
}
