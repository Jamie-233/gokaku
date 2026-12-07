import path from "node:path";
import { cache } from "react";
import type { Locale } from "next-intl";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import type { Content } from "@/content/model";
import { parseQuestionType, type QuestionType } from "@/content/questionTypes";
import { validateContent } from "@/content/validate";
import { parseScope } from "@/domain/access";
import type { Level, Section } from "@/domain/jlpt";
import { EXAM_STRUCTURE, totalMinutes, type ExamPartKey } from "@/domain/jlptExam";
import { answersCountedAtSubmit, parseMockMode, type MockMode, type TimedSession } from "@/domain/mockMode";
import { scoreMockExam, type MockScoreResult } from "@/domain/jlptScore";
import { isLanguageCode, pickExplanation, type Explanations, type LanguageCode } from "@/i18n/languages";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

export type MockSummary = {
  mockId: string;
  level: Level;
  questionCount: number;
  totalMinutes: number;
  isFree: boolean;
  source: "database" | "sample";
};

export type MockQuestionItem = {
  position: number;
  id: string;
  section: Section;
  stem: string;
  choices: string[];
  passage: string | null;
  audioId: string | null;
};

export type MockPart = {
  key: ExamPartKey;
  officialName: string;
  minutes: number;
  questions: MockQuestionItem[];
};

export type MockExamLoad =
  | { kind: "notFound" }
  | { kind: "locked"; mockId: string; level: Level; questionCount: number; totalMinutes: number }
  | {
      kind: "ready";
      source: "database" | "sample";
      mockId: string;
      level: Level;
      totalMinutes: number;
      isFree: boolean;
      parts: MockPart[];
    };

export type MockQuestionReview = {
  position: number;
  questionId: string;
  section: Section;
  questionType: QuestionType | null;
  stem: string;
  choices: string[];
  passage: string | null;
  choice: number | null;
  answer: number;
  correct: boolean;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
};

export type MockResultDetail = {
  mockId: string;
  level: Level;
  submittedAt: string;
  mode: MockMode | null;
  score: MockScoreResult;
  review: MockQuestionReview[];
};

type InternalMockQuestion = MockQuestionItem & {
  transcript: string | null;
  questionType: QuestionType | null;
  answer: number;
  isFree: boolean;
  explanations: Explanations;
};

type InternalMock = {
  source: "database" | "sample";
  mockId: string;
  level: Level;
  questions: InternalMockQuestion[];
};

const loadSampleContent = cache(async (): Promise<Content> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return content;
});

function groupIntoParts(level: Level, questions: readonly MockQuestionItem[]): MockPart[] {
  return EXAM_STRUCTURE[level]
    .map((part) => ({
      key: part.key,
      officialName: part.officialName,
      minutes: part.minutes,
      questions: questions.filter((question) => part.sections.includes(question.section)),
    }))
    .filter((part) => part.questions.length > 0);
}

async function loadInternalMockFromDb(level: Level, mockId: string): Promise<InternalMock | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { data: mockRow } = await service
    .from("mocks")
    .select("id, level, is_active")
    .eq("id", mockId)
    .eq("level", level)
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
      .select("id, section, question_type, group_id, stem, choices, answer, audio_id, is_free, is_active")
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
        section: Section;
        question_type: string;
        group_id: string | null;
        stem: string | null;
        choices: string[];
        answer: number;
        audio_id: string | null;
        is_free: boolean;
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
      transcript: passage?.transcript ?? null,
      answer: q.answer,
      isFree: q.is_free,
      explanations: explanationsMap.get(q.id) ?? {},
    });
  }

  return questions.length > 0 ? { source: "database", mockId, level, questions } : null;
}

async function loadInternalMockFromSamples(level: Level, mockId: string): Promise<InternalMock | null> {
  const content = await loadSampleContent();
  const entries = content.mockEntries
    .filter((entry) => entry.level === level && entry.mockId === mockId)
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
      transcript: passage?.transcript ?? null,
      answer: q.answer,
      isFree: q.isFree,
      explanations: q.explanations,
    });
  }
  return questions.length > 0 ? { source: "sample", mockId, level, questions } : null;
}

async function loadInternalMock(level: Level, mockId: string): Promise<InternalMock | null> {
  const dbMock = await loadInternalMockFromDb(level, mockId);
  if (dbMock) return dbMock;
  return loadInternalMockFromSamples(level, mockId);
}

export async function listLevelMocks(level: Level): Promise<MockSummary[]> {
  const service = createServiceClient();
  if (service) {
    const { data: mocks } = await service
      .from("mocks")
      .select("id")
      .eq("level", level)
      .eq("is_active", true)
      .order("id", { ascending: true });
    if (mocks && mocks.length > 0) {
      const mockIds = mocks.map((m) => String(m.id));
      const { data: mqRows } = await service
        .from("mock_questions")
        .select("mock_id, question_id")
        .in("mock_id", mockIds);
      const qIds = [...new Set((mqRows ?? []).map((row) => String(row.question_id)))];
      const { data: qRows } = qIds.length
        ? await service.from("questions").select("id, is_free").in("id", qIds).eq("is_active", true)
        : { data: [] };
      const freeById = new Map(((qRows ?? []) as { id: string; is_free: boolean }[]).map((row) => [row.id, row.is_free]));
      const byMock = new Map<string, string[]>();
      for (const row of (mqRows ?? []) as { mock_id: string; question_id: string }[]) {
        if (!freeById.has(row.question_id)) continue;
        byMock.set(row.mock_id, [...(byMock.get(row.mock_id) ?? []), row.question_id]);
      }
      const minutes = totalMinutes(level);
      return mockIds
        .filter((id) => (byMock.get(id)?.length ?? 0) > 0)
        .map((mockId) => {
          const ids = byMock.get(mockId) ?? [];
          return {
            mockId,
            level,
            questionCount: ids.length,
            totalMinutes: minutes,
            isFree: ids.every((id) => freeById.get(id) === true),
            source: "database" as const,
          };
        });
    }
  }

  const content = await loadSampleContent();
  const byMock = new Map<string, string[]>();
  const activeQuestions = new Map(content.questions.filter((q) => q.isActive).map((q) => [q.id, q]));
  for (const entry of content.mockEntries) {
    if (entry.level !== level || !activeQuestions.has(entry.questionId)) continue;
    byMock.set(entry.mockId, [...(byMock.get(entry.mockId) ?? []), entry.questionId]);
  }
  const minutes = totalMinutes(level);
  return [...byMock.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mockId, ids]) => ({
      mockId,
      level,
      questionCount: ids.length,
      totalMinutes: minutes,
      isFree: ids.every((id) => activeQuestions.get(id)?.isFree === true),
      source: "sample" as const,
    }));
}

export async function loadMockExam(level: Level, mockId: string): Promise<MockExamLoad> {
  const mock = await loadInternalMock(level, mockId);
  if (!mock) return { kind: "notFound" };

  const isFree = mock.questions.every((question) => question.isFree);
  if (!isFree) {
    const user = await getSignedInUser();
    const scope = parseScope(`mock:${mockId}`);
    const allowed = scope ? await hasAccess(user, scope) : false;
    if (!allowed) {
      return {
        kind: "locked",
        mockId,
        level,
        questionCount: mock.questions.length,
        totalMinutes: totalMinutes(level),
      };
    }
  }

  const sanitized: MockQuestionItem[] = mock.questions.map((question) => ({
    position: question.position,
    id: question.id,
    section: question.section,
    stem: question.stem,
    choices: question.choices,
    passage: question.passage,
    audioId: question.audioId,
  }));

  return {
    kind: "ready",
    source: mock.source,
    mockId,
    level,
    totalMinutes: totalMinutes(level),
    isFree,
    parts: groupIntoParts(level, sanitized),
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
  score: MockScoreResult;
  review: MockQuestionReview[];
};

export async function gradeAndSaveMockExam(input: {
  level: Level;
  mockId: string;
  answers: Record<string, number>;
  mode: MockMode;
  locale: Locale;
  sessionId: string | null;
}): Promise<GradedMockExam | null> {
  const mock = await loadInternalMock(input.level, input.mockId);
  if (!mock) return null;

  const isFree = mock.questions.every((question) => question.isFree);
  const user = !isFree || mock.source === "database" ? await getSignedInUser() : null;
  const scope = parseScope(`mock:${input.mockId}`);
  if (!isFree && (!scope || !(await hasAccess(user, scope)))) return null;

  const service = mock.source === "database" && user ? createServiceClient() : null;
  const session = service && user && input.sessionId ? await loadOpenMockSession(user.id, input.mockId, input.sessionId) : null;
  const now = Date.now();
  const answers = answersCountedAtSubmit(session, input.answers, totalMinutes(input.level), now);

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
      questionType: question.questionType,
      stem: question.stem,
      choices: question.choices,
      passage: question.passage,
      choice,
      answer: question.answer,
      correct,
      explanation: explanation?.text ?? "",
      explanationLanguage: explanation?.language ?? input.locale,
      transcript: question.transcript,
    };
  });

  const score = scoreMockExam(
    input.level,
    review.map((item) => ({ section: item.section, correct: item.correct })),
  );
  const submittedAt = new Date(now).toISOString();

  if (!service || !user) {
    return { sessionId: null, submittedAt, mode: input.mode, score, review };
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
        answered_at: submittedAt,
      }));
    if (attemptRows.length > 0) {
      await service.from("attempts").insert(attemptRows);
    }
  }

  return { sessionId: persistedSessionId, submittedAt, mode: session?.mode ?? "study", score, review };
}

export async function loadMockResult(
  level: Level,
  mockId: string,
  sessionId: string,
  locale: Locale,
): Promise<MockResultDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const user = await getSignedInUser();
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

  const mock = await loadInternalMockFromDb(level, mockId);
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
      questionType: question.questionType,
      stem: question.stem,
      choices: question.choices,
      passage: question.passage,
      choice: attempt?.choice ?? null,
      answer: question.answer,
      correct: attempt?.is_correct ?? false,
      explanation: explanation?.text ?? "",
      explanationLanguage: explanation?.language ?? locale,
      transcript: question.transcript,
    };
  });

  return {
    mockId,
    level,
    submittedAt: String(session.submitted_at),
    mode: parseMockMode(session.mode),
    score: session.score as MockScoreResult,
    review,
  };
}
