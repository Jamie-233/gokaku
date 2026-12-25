import { createHash } from "node:crypto";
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
  storedQuestionCount,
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
  retired: boolean;
};

export type MockPart = {
  key: MockPartKey;
  officialName: string;
  minutes: number;
  questions: MockQuestionItem[];
};

export type MockPaper = { key: string; parts: MockPart[] };

export type MockExamLoad =
  | { kind: "notFound" }
  | { kind: "unavailable" }
  | { kind: "locked"; target: MockTarget; signedIn: boolean }
  | {
      kind: "ready";
      source: "database" | "sample";
      target: MockTarget;
      totalMinutes: number;
      access: MockAccess;
      paper: MockPaper;
    };

export type MockReviewOutcome = "correct" | "wrong" | "unanswered";

export type MockReviewWithheld = "retired" | "locked" | "revised";

export type MockQuestionReview = {
  position: number | null;
  questionId: string;
  section: string;
  outcome: MockReviewOutcome;
  correct: boolean;
  choice: number | null;
  withheld: MockReviewWithheld | null;
  currentVersion: boolean;
  stem: string;
  choices: string[];
  passage: string | null;
  imageId: string | null;
  answer: number | null;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
};

export type MockReviewTally = { correct: number; wrong: number; unanswered: number; unrecoverable: number };

export type MockPaperSource = "snapshot" | "legacy" | "live";

export type MockResultDetail = {
  target: MockTarget;
  submittedAt: string;
  mode: MockMode | null;
  grade: MockGrade;
  review: MockQuestionReview[];
  paper: MockPaperSource;
  tally: MockReviewTally;
};

type InternalMockQuestion = Omit<MockQuestionItem, "retired"> & {
  transcript: string | null;
  answer: number;
  explanations: Explanations;
};

type InternalMock = {
  source: "database" | "sample";
  target: MockTarget;
  key: string;
  questions: InternalMockQuestion[];
};

type SessionPaper = { questions: InternalMockQuestion[]; active: Set<string> };

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

type PaperRow = {
  position: number;
  question_id: string;
  section: string;
  question_type: string;
  stem: string | null;
  choices: string[];
  answer: number;
  passage_body: string | null;
  transcript: string | null;
  audio_id: string | null;
  image_id: string | null;
  explanations: Record<string, unknown> | null;
};

const loadSampleContent = cache(async (): Promise<Content> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return content;
});

function toExplanations(raw: Record<string, unknown> | null): Explanations {
  const explanations: Explanations = {};
  for (const [language, body] of Object.entries(raw ?? {})) {
    if (isLanguageCode(language) && typeof body === "string") explanations[language] = body;
  }
  return explanations;
}

function fromPaperRow(row: PaperRow): InternalMockQuestion {
  return {
    position: row.position,
    id: row.question_id,
    section: row.section,
    questionType: parseQuestionType(row.question_type),
    stem: row.stem ?? "",
    choices: row.choices,
    passage: row.passage_body,
    audioId: row.audio_id,
    imageId: row.image_id,
    transcript: row.transcript,
    answer: row.answer,
    explanations: toExplanations(row.explanations),
  };
}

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

function publicItem(question: InternalMockQuestion, retired: boolean): MockQuestionItem {
  if (retired) {
    return {
      position: question.position,
      id: question.id,
      section: question.section,
      questionType: question.questionType,
      stem: "",
      choices: [],
      passage: null,
      audioId: null,
      imageId: null,
      retired: true,
    };
  }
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
    retired: false,
  };
}

function publicPaper(target: MockTarget, key: string, questions: readonly InternalMockQuestion[], active: Set<string> | null): MockPaper {
  return { key, parts: groupIntoParts(target, questions.map((question) => publicItem(question, active !== null && !active.has(question.id)))) };
}

async function loadInternalMockFromDb(service: ServiceClient, target: MockTarget): Promise<InternalMock | "unavailable" | null> {
  const { data, error } = await service.rpc("mock_paper", { p_mock_id: target.mockId });
  if (error) return "unavailable";
  const paper = data as { key: string; items: PaperRow[] } | null;
  if (!paper || !Array.isArray(paper.items) || paper.items.length === 0) return null;
  return { source: "database", target, key: paper.key, questions: paper.items.map(fromPaperRow) };
}

function samplePaperKey(questions: readonly InternalMockQuestion[]): string {
  const outline = questions.map((question) => [question.position, question.id, question.stem, question.choices, question.passage]);
  return createHash("sha256").update(JSON.stringify(outline)).digest("hex").slice(0, 32);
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
  return questions.length > 0 ? { source: "sample", target, key: samplePaperKey(questions), questions } : null;
}

async function loadInternalMock(target: MockTarget): Promise<InternalMock | "unavailable" | null> {
  const service = createServiceClient();
  return (service && (await loadInternalMockFromDb(service, target))) || loadInternalMockFromSamples(target);
}

async function activeQuestionIds(service: ServiceClient, questionIds: readonly string[]): Promise<Set<string> | null> {
  if (questionIds.length === 0) return new Set();
  const { data, error } = await service.from("questions").select("id").in("id", [...questionIds]).eq("is_active", true);
  if (error) return null;
  return new Set(((data ?? []) as { id: string }[]).map((row) => row.id));
}

async function loadSessionPaper(service: ServiceClient, sessionId: string, paperSize: number): Promise<SessionPaper | null> {
  const { data: itemRows, error: itemError } = await service
    .from("mock_session_items")
    .select("position, question_id, version_id")
    .eq("session_id", sessionId)
    .order("position", { ascending: true });
  const items = (itemRows ?? []) as { position: number; question_id: string; version_id: number }[];
  if (itemError || items.length !== paperSize) return null;

  const { data: versionRows, error: versionError } = await service
    .from("mock_question_versions")
    .select("id, section, question_type, stem, choices, answer, passage_body, transcript, audio_id, image_id, explanations")
    .in("id", items.map((item) => item.version_id));
  if (versionError) return null;
  const versions = new Map(((versionRows ?? []) as (Omit<PaperRow, "position" | "question_id"> & { id: number })[]).map((row) => [row.id, row]));

  const questions: InternalMockQuestion[] = [];
  for (const item of items) {
    const version = versions.get(item.version_id);
    if (!version) return null;
    questions.push(fromPaperRow({ ...version, position: item.position, question_id: item.question_id }));
  }
  const active = await activeQuestionIds(service, questions.map((question) => question.id));
  return active ? { questions, active } : null;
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

export async function listMockQuestionIds({ exam, level }: { exam: MockExamId; level: string }): Promise<string[]> {
  const service = createServiceClient();
  if (service) {
    const { data: mocks } = await service
      .from("mocks")
      .select("id")
      .eq("exam", exam)
      .eq("level", level)
      .eq("is_active", true);
    if (mocks && mocks.length > 0) {
      const mockIds = mocks.map((m) => String(m.id));
      const { data: mqRows } = await service.from("mock_questions").select("question_id").in("mock_id", mockIds);
      return [...new Set((mqRows ?? []).map((row) => String(row.question_id)))];
    }
  }

  const content = await loadSampleContent();
  return [
    ...new Set(
      content.mockEntries
        .filter((entry) => entry.exam === exam && entry.level === level)
        .map((entry) => entry.questionId),
    ),
  ];
}

export async function loadMockExam(mockId: string): Promise<MockExamLoad> {
  const target = parseMockTarget(mockId);
  const mock = target ? await loadInternalMock(target) : null;
  if (!target || !mock) return { kind: "notFound" };
  if (mock === "unavailable") return { kind: "unavailable" };

  const { user, access } = await resolveMockAccess(target);
  if (!access.study) return { kind: "locked", target, signedIn: user !== null };

  return {
    kind: "ready",
    source: mock.source,
    target,
    totalMinutes: mockMinutes(target),
    access,
    paper: publicPaper(target, mock.key, mock.questions, null),
  };
}

export type OpenMockSession = TimedSession & { id: string; paperSize: number | null };

export async function loadOpenMockSession(
  userId: string,
  mockId: string,
  sessionId: string,
): Promise<OpenMockSession | "unavailable" | null> {
  const service = createServiceClient();
  if (!service) return "unavailable";
  const { data, error } = await service
    .from("mock_sessions")
    .select("id, mode, started_at, checkpoint_answers, paper_size")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .eq("mock_id", mockId)
    .eq("status", "in_progress")
    .maybeSingle();
  if (error) return "unavailable";
  if (!data) return null;
  return {
    id: String(data.id),
    mode: parseMockMode(data.mode) ?? "study",
    startedAt: Date.parse(String(data.started_at)),
    checkpointAnswers: (data.checkpoint_answers ?? {}) as Record<string, number>,
    paperSize: typeof data.paper_size === "number" ? data.paper_size : null,
  };
}

export type VoidedSession = { kind: "voided"; freeRunRestored: boolean };

async function voidUnboundSession(
  service: ServiceClient,
  userId: string,
  sessionId: string,
): Promise<VoidedSession | { kind: "closed" } | { kind: "unavailable" }> {
  const { data, error } = await service.rpc("void_unbound_mock_session", { p_session_id: sessionId, p_user_id: userId });
  const row = Array.isArray(data) ? (data[0] as { voided?: boolean; free_run_restored?: boolean } | undefined) : undefined;
  if (error || !row) return { kind: "unavailable" };
  if (!row.voided) return { kind: "closed" };
  return { kind: "voided", freeRunRestored: row.free_run_restored === true };
}

export type OpenSessionPaper =
  | { kind: "open"; session: OpenMockSession; paper: MockPaper }
  | { kind: "closed" }
  | { kind: "unavailable" }
  | VoidedSession;

export async function loadOpenSessionPaper(userId: string, target: MockTarget, sessionId: string): Promise<OpenSessionPaper> {
  const service = createServiceClient();
  const session = await loadOpenMockSession(userId, target.mockId, sessionId);
  if (!service || session === "unavailable") return { kind: "unavailable" };
  if (!session) return { kind: "closed" };
  if (session.paperSize === null) return voidUnboundSession(service, userId, session.id);
  const { access } = await resolveMockAccess(target);
  if (!access.study) return { kind: "unavailable" };
  const paper = await loadSessionPaper(service, session.id, session.paperSize);
  if (!paper) return { kind: "unavailable" };
  return {
    kind: "open",
    session,
    paper: publicPaper(target, `session:${session.id}`, paper.questions, paper.active),
  };
}

export type GradedMockExam = {
  sessionId: string | null;
  submittedAt: string;
  mode: MockMode;
  grade: MockGrade;
  review: MockQuestionReview[];
  tally: MockReviewTally;
};

export type MockSubmission =
  | ({ kind: "graded" } & GradedMockExam)
  | { kind: "submitted"; sessionId: string }
  | { kind: "paperChanged" }
  | VoidedSession;

function outcomeOf(choice: number | null, correct: boolean): MockReviewOutcome {
  if (choice === null) return "unanswered";
  return correct ? "correct" : "wrong";
}

function withheldReview(
  base: { position: number | null; questionId: string; section: string; choice: number | null; correct: boolean },
  withheld: MockReviewWithheld,
  locale: Locale,
): MockQuestionReview {
  return {
    ...base,
    outcome: outcomeOf(base.choice, base.correct),
    withheld,
    currentVersion: false,
    stem: "",
    choices: [],
    passage: null,
    imageId: null,
    answer: null,
    explanation: "",
    explanationLanguage: locale,
    transcript: null,
  };
}

function fullReview(
  question: InternalMockQuestion,
  position: number | null,
  choice: number | null,
  correct: boolean,
  currentVersion: boolean,
  locale: Locale,
): MockQuestionReview {
  const explanation = pickExplanation(question.explanations, locale);
  return {
    position,
    questionId: question.id,
    section: question.section,
    outcome: outcomeOf(choice, correct),
    correct,
    choice,
    withheld: null,
    currentVersion,
    stem: question.stem,
    choices: question.choices,
    passage: question.passage,
    imageId: preAnswerImage(question).imageId,
    answer: question.answer,
    explanation: explanation?.text ?? "",
    explanationLanguage: explanation?.language ?? locale,
    transcript: question.transcript,
  };
}

function paperReview(
  questions: readonly InternalMockQuestion[],
  choices: ReadonlyMap<string, { choice: number; correct: boolean }>,
  hidden: (question: InternalMockQuestion) => MockReviewWithheld | null,
  locale: Locale,
): MockQuestionReview[] {
  return questions.map((question) => {
    const picked = choices.get(question.id);
    const choice = picked?.choice ?? null;
    const correct = picked?.correct ?? false;
    const reason = hidden(question);
    if (reason) {
      return withheldReview({ position: question.position, questionId: question.id, section: question.section, choice, correct }, reason, locale);
    }
    return fullReview(question, question.position, choice, correct, false, locale);
  });
}

function tallyOf(review: readonly MockQuestionReview[], unrecoverable: number): MockReviewTally {
  return {
    correct: review.filter((item) => item.outcome === "correct").length,
    wrong: review.filter((item) => item.outcome === "wrong").length,
    unanswered: review.filter((item) => item.outcome === "unanswered").length,
    unrecoverable,
  };
}

function gradeChoices(
  questions: readonly InternalMockQuestion[],
  answers: Record<string, number>,
): Map<string, { choice: number; correct: boolean }> {
  const graded = new Map<string, { choice: number; correct: boolean }>();
  for (const question of questions) {
    const raw = answers[question.id];
    if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= question.choices.length) {
      graded.set(question.id, { choice: raw, correct: raw === question.answer });
    }
  }
  return graded;
}

function gradeOf(
  target: MockTarget,
  visible: boolean,
  questions: readonly InternalMockQuestion[],
  choices: ReadonlyMap<string, { correct: boolean }>,
  storedScore?: unknown,
): MockGrade {
  const items = questions.map((question) => ({
    section: question.section,
    questionType: question.questionType,
    correct: choices.get(question.id)?.correct ?? false,
  }));
  return gradeMock(target, items, visible, storedScore);
}

type SubmitStatus = "submitted" | "already_submitted" | "not_found" | "unbound";

async function recordSubmission(
  service: ServiceClient,
  input: { sessionId: string; userId: string; mockId: string; choices: Map<string, { choice: number }>; score: unknown; submittedAt: string },
): Promise<SubmitStatus | null> {
  const { data, error } = await service.rpc("submit_mock_session", {
    p_session_id: input.sessionId,
    p_user_id: input.userId,
    p_mock_id: input.mockId,
    p_choices: Object.fromEntries([...input.choices].map(([id, { choice }]) => [id, choice])),
    p_score: input.score,
    p_submitted_at: input.submittedAt,
  });
  const row = Array.isArray(data) ? (data[0] as { status?: string } | undefined) : undefined;
  if (error || !row?.status) return null;
  return row.status as SubmitStatus;
}

async function submittedSessionOf(service: ServiceClient, userId: string, mockId: string, sessionId: string): Promise<boolean> {
  const { data } = await service
    .from("mock_sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .eq("mock_id", mockId)
    .eq("status", "submitted")
    .maybeSingle();
  return Boolean(data);
}

export async function gradeAndSaveMockExam(input: {
  mockId: string;
  answers: Record<string, number>;
  mode: MockMode;
  locale: Locale;
  sessionId: string | null;
  paperKey: string | null;
}): Promise<MockSubmission | null> {
  const target = parseMockTarget(input.mockId);
  if (!target) return null;

  const { user, access } = await resolveMockAccess(target);
  if (!access.study) return null;
  const service = user ? createServiceClient() : null;
  const now = Date.now();
  const submittedAt = new Date(now).toISOString();

  if (input.sessionId) {
    if (!service || !user) return null;
    const session = await loadOpenMockSession(user.id, target.mockId, input.sessionId);
    if (session === "unavailable") return null;
    if (!session) {
      return (await submittedSessionOf(service, user.id, target.mockId, input.sessionId))
        ? { kind: "submitted", sessionId: input.sessionId }
        : null;
    }
    if (session.paperSize === null) {
      const closed = await voidUnboundSession(service, user.id, session.id);
      return closed.kind === "voided" ? closed : null;
    }
    const answers = answersCountedAtSubmit(session, input.answers, mockMinutes(target), now);
    const paper = await loadSessionPaper(service, session.id, session.paperSize);
    if (!paper) return null;

    const choices = gradeChoices(paper.questions, answers);
    const grade = gradeOf(target, access.breakdown, paper.questions, choices);
    const status = await recordSubmission(service, {
      sessionId: session.id,
      userId: user.id,
      mockId: target.mockId,
      choices,
      score: grade.score,
      submittedAt,
    });
    if (status === "already_submitted") return { kind: "submitted", sessionId: session.id };
    if (status !== "submitted") return null;
    const review = paperReview(paper.questions, choices, (question) => (paper.active.has(question.id) ? null : "retired"), input.locale);
    return { kind: "graded", sessionId: session.id, submittedAt, mode: session.mode, grade, review, tally: tallyOf(review, 0) };
  }

  const mock = await loadInternalMock(target);
  if (!mock || mock === "unavailable") return null;
  if (!input.paperKey || input.paperKey !== mock.key) return { kind: "paperChanged" };

  const choices = gradeChoices(mock.questions, input.answers);
  const grade = gradeOf(target, access.breakdown, mock.questions, choices);
  const review = paperReview(mock.questions, choices, () => null, input.locale);
  const graded = { submittedAt, mode: input.mode, grade, review, tally: tallyOf(review, 0) };
  if (mock.source !== "database" || !service || !user) return { kind: "graded", sessionId: null, ...graded };

  const { data, error } = await service.rpc("start_mock_session", {
    p_user_id: user.id,
    p_mock_id: target.mockId,
    p_mode: "study",
    p_expected_key: mock.key,
    p_claim_free_run: false,
  });
  const started = Array.isArray(data) ? (data[0] as { status?: string; session_id?: string } | undefined) : undefined;
  if (error || !started) return null;
  if (started.status === "paper_changed") return { kind: "paperChanged" };
  if (started.status !== "started" || !started.session_id) return null;
  const status = await recordSubmission(service, {
    sessionId: started.session_id,
    userId: user.id,
    mockId: target.mockId,
    choices,
    score: grade.score,
    submittedAt,
  });
  if (status !== "submitted") return null;
  return { kind: "graded", sessionId: started.session_id, ...graded, mode: "study" };
}

type AttemptRecord = { question_id: string; choice: number; is_correct: boolean };

type CurrentQuestionRow = {
  id: string;
  section: string;
  question_type: string;
  group_id: string | null;
  stem: string | null;
  choices: string[];
  answer: number;
  audio_id: string | null;
  image_id: string | null;
  is_active: boolean;
};

async function legacyReview(
  service: ServiceClient,
  attempts: readonly AttemptRecord[],
  contentVisible: boolean,
  locale: Locale,
): Promise<MockQuestionReview[] | null> {
  const questionIds = [...new Set(attempts.map((attempt) => attempt.question_id))];
  if (questionIds.length === 0) return [];
  const [{ data: questionRows, error: questionError }, { data: explanationRows }] = await Promise.all([
    service
      .from("questions")
      .select("id, section, question_type, group_id, stem, choices, answer, audio_id, image_id, is_active")
      .in("id", questionIds),
    service.from("question_explanations").select("question_id, language, body").in("question_id", questionIds),
  ]);
  if (questionError) return null;
  const questions = new Map(((questionRows ?? []) as CurrentQuestionRow[]).map((row) => [row.id, row]));
  const groupIds = [...new Set([...questions.values()].flatMap((row) => (row.group_id ? [row.group_id] : [])))];
  const passages = new Map<string, { body: string | null; audio_id: string | null; transcript: string | null }>();
  if (groupIds.length > 0) {
    const { data: passageRows } = await service.from("passages").select("id, body, audio_id, transcript").in("id", groupIds);
    for (const row of (passageRows ?? []) as { id: string; body: string | null; audio_id: string | null; transcript: string | null }[]) {
      passages.set(row.id, row);
    }
  }
  const explanations = new Map<string, Record<string, unknown>>();
  for (const row of (explanationRows ?? []) as { question_id: string; language: string; body: string }[]) {
    explanations.set(row.question_id, { ...explanations.get(row.question_id), [row.language]: row.body });
  }

  return [...attempts]
    .sort((a, b) => a.question_id.localeCompare(b.question_id))
    .map((attempt) => {
      const row = questions.get(attempt.question_id);
      const base = { position: null, questionId: attempt.question_id, section: row?.section ?? "", choice: attempt.choice, correct: attempt.is_correct };
      if (!row || !row.is_active) return withheldReview(base, "retired", locale);
      if (!contentVisible) return withheldReview(base, "locked", locale);
      if ((attempt.choice === row.answer) !== attempt.is_correct) return withheldReview(base, "revised", locale);
      const passage = row.group_id ? passages.get(row.group_id) : undefined;
      const question = fromPaperRow({
        position: 0,
        question_id: row.id,
        section: row.section,
        question_type: row.question_type,
        stem: row.stem,
        choices: row.choices,
        answer: row.answer,
        passage_body: passage?.body ?? null,
        transcript: passage?.transcript ?? null,
        audio_id: row.audio_id ?? passage?.audio_id ?? null,
        image_id: row.image_id,
        explanations: explanations.get(row.id) ?? null,
      });
      return fullReview(question, null, attempt.choice, attempt.is_correct, true, locale);
    });
}

export async function loadMockResult(mockId: string, sessionId: string, locale: Locale): Promise<MockResultDetail | null> {
  const target = parseMockTarget(mockId);
  if (!target || !/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const { user, access } = await resolveMockAccess(target);
  const service = createServiceClient();
  if (!user || !service) return null;

  const { data: session } = await service
    .from("mock_sessions")
    .select("id, mock_id, mode, status, submitted_at, score, paper_size")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .eq("mock_id", mockId)
    .eq("status", "submitted")
    .maybeSingle();
  if (!session || !session.score || !session.submitted_at) return null;

  const { data: attemptRows, error: attemptError } = await service
    .from("attempts")
    .select("question_id, choice, is_correct")
    .eq("user_id", user.id)
    .eq("mock_session_id", sessionId);
  if (attemptError) return null;
  const attempts = (attemptRows ?? []) as AttemptRecord[];
  const header = { target, submittedAt: String(session.submitted_at), mode: parseMockMode(session.mode) };

  const paper = typeof session.paper_size === "number" ? await loadSessionPaper(service, sessionId, session.paper_size) : null;
  if (paper) {
    const choices = new Map(attempts.map((attempt) => [attempt.question_id, { choice: attempt.choice, correct: attempt.is_correct }]));
    const review = paperReview(
      paper.questions,
      choices,
      (question) => (!paper.active.has(question.id) ? "retired" : access.study ? null : "locked"),
      locale,
    );
    return {
      ...header,
      grade: gradeOf(target, access.breakdown, paper.questions, choices, session.score),
      review,
      paper: "snapshot",
      tally: tallyOf(review, 0),
    };
  }

  const review = await legacyReview(service, attempts, access.study, locale);
  if (!review) return null;
  const total = storedQuestionCount(session.score);
  const grade = gradeMock(target, [], false, session.score);
  return {
    ...header,
    grade: { ...grade, breakdown: { kind: "unavailable" } } as MockGrade,
    review,
    paper: "legacy",
    tally: tallyOf(review, total === null ? 0 : Math.max(0, total - attempts.length)),
  };
}
