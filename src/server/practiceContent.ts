import path from "node:path";
import { cache } from "react";
import type { Locale } from "next-intl";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { jlptContent, type Content, type Passage, type Question } from "@/content/model";
import { isLocalImageId, preAnswerImage, withheldChoices } from "@/content/localImages";
import { validateContent } from "@/content/validate";
import { isLanguageCode, pickExplanation, type Explanations, type LanguageCode } from "@/i18n/languages";
import type { AttemptSource } from "@/domain/attemptSource";
import { LEVELS, SECTIONS, parseLevel, type Level, type Section } from "@/domain/jlpt";
import { OMIKUJI_SIZE, pickDaily } from "@/practice/play";
import { jstDay } from "@/practice/progress";
import { lowerAdjacentLevel, mixPracticeQuestions, upperAdjacentLevel, type PracticeMixConfig } from "@/practice/mixMode";
import { targetTags, type TargetCounts } from "@/practice/shortSet";
import { GOAL_OPTIONS } from "@/practice/studyGoal";
import { selectAnswerTerms, type AnswerTerms, type LibraryTerm, type TestedQuestion } from "@/study/answerTerms";
import { toeicPartOfQuestionType } from "@/domain/toeic";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";
import { recordAttempt } from "./attempts";
import { loadPracticeMixConfig } from "./practiceSettings";
import { loadOpenTerms } from "./studyTerms";
import { contentScope } from "@/domain/access";
import { EXAMS, parseExamId, type ExamDefinition, type ExamId } from "@/domain/exams";

export type PracticeQuestion = {
  id: string;
  level: string;
  questionType: string;
  stem: string;
  choices: string[];
  passage: { id: string; body: string | null } | null;
  audioId: string | null;
  imageId: string | null;
};

export type PracticeSet = {
  source: "database" | "sample";
  questions: PracticeQuestion[];
  lockedCount: number;
};

type DbQuestionListRow = {
  id: string;
  level: Level;
  section: Section;
  question_type: string;
  group_id: string | null;
  group_order: number | null;
  stem: string | null;
  choices: string[];
  audio_id: string | null;
  image_id: string | null;
  is_free: boolean;
  is_active: boolean;
};

type DbPassageRow = {
  id: string;
  body: string | null;
  audio_id: string | null;
};

type DbGradeRow = {
  id: string;
  exam: string;
  level: Level;
  section: string;
  question_type: string;
  group_id: string | null;
  image_id: string | null;
  stem: string | null;
  choices: string[];
  answer: number;
  tags: string[] | null;
  is_free: boolean;
  is_active: boolean;
};

const loadSampleContent = cache(async (): Promise<Content> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return content;
});

const loadJlptSampleContent = cache(async () => jlptContent(await loadSampleContent()));

const hasDatabaseQuestions = cache(async (): Promise<boolean> => {
  const service = createServiceClient();
  if (!service) return false;
  const { count, error } = await service
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  return !error && typeof count === "number" && count > 0;
});

function beforeAnswer(question: Omit<PracticeQuestion, "imageId">, imageId: string | null): PracticeQuestion {
  const image = preAnswerImage({ questionType: question.questionType, audioId: question.audioId, imageId });
  return {
    ...question,
    choices: image.withholdChoices ? withheldChoices(question.choices) : question.choices,
    passage: question.passage && image.withholdScene ? { id: question.passage.id, body: null } : question.passage,
    imageId: image.imageId,
  };
}

function toSamplePracticeQuestion(question: Question, passages: ReadonlyMap<string, Passage>): PracticeQuestion {
  const passage = question.group ? passages.get(question.group.id) : undefined;
  return beforeAnswer(
    {
      id: question.id,
      level: question.level,
      questionType: question.questionType,
      stem: question.stem,
      choices: question.choices,
      passage: passage ? { id: passage.id, body: passage.body } : null,
      audioId: question.audioId ?? passage?.audioId ?? null,
    },
    question.imageId,
  );
}

function toDbPracticeQuestion(question: DbQuestionListRow, passages: Map<string, DbPassageRow>): PracticeQuestion {
  const passage = question.group_id ? passages.get(question.group_id) : undefined;
  return beforeAnswer(
    {
      id: question.id,
      level: question.level,
      questionType: question.question_type,
      stem: question.stem ?? "",
      choices: question.choices,
      passage: passage ? { id: passage.id, body: passage.body } : null,
      audioId: question.audio_id ?? passage?.audio_id ?? null,
    },
    question.image_id,
  );
}

async function fetchPassagesMap(groupIds: readonly string[]): Promise<Map<string, DbPassageRow>> {
  const map = new Map<string, DbPassageRow>();
  if (groupIds.length === 0) return map;
  const service = createServiceClient();
  if (!service) return map;
  const { data } = await service.from("passages").select("id, body, audio_id").in("id", [...groupIds]);
  for (const row of (data ?? []) as DbPassageRow[]) {
    map.set(row.id, row);
  }
  return map;
}

export const countQuestions = cache(async (level: Level): Promise<Record<Section, number>> => {
  const counts = Object.fromEntries(SECTIONS.map((section) => [section, 0])) as Record<Section, number>;
  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const results = await Promise.all(
      SECTIONS.map(async (section) => {
        const { count, error } = await service
          .from("questions")
          .select("id", { count: "exact", head: true })
          .eq("level", level)
          .eq("section", section)
          .eq("is_active", true);
        return { section, count, error };
      }),
    );
    if (results.every((item) => !item.error)) {
      for (const item of results) {
        counts[item.section] = item.count ?? 0;
      }
      return counts;
    }
  }
  const content = await loadJlptSampleContent();
  for (const question of content.questions) {
    if (question.isActive && question.level === level) counts[question.section] += 1;
  }
  return counts;
});

export const countQuestionTypes = cache(async (exam: ExamId, level: string): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  const tally = (questionType: string) => {
    counts[questionType] = (counts[questionType] ?? 0) + 1;
  };
  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const { data, error } = await service
      .from("questions")
      .select("question_type")
      .eq("exam", exam)
      .eq("level", level)
      .eq("is_active", true);
    if (!error && data) {
      for (const row of data as { question_type: string }[]) tally(row.question_type);
      return counts;
    }
  }
  const content = await loadSampleContent();
  for (const question of content.questions) {
    if (question.isActive && question.exam === exam && question.level === level) tally(question.questionType);
  }
  return counts;
});

export const countToeicTargets = cache(async (): Promise<TargetCounts> => {
  let rows: { question_type: string; tags: string[] }[] | null = null;
  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const { data, error } = await service.from("questions").select("question_type, tags").eq("exam", "toeic").eq("is_active", true).eq("is_free", true);
    rows = error || !data ? [] : (data as { question_type: string; tags: string[] }[]);
  } else {
    const content = await loadSampleContent();
    rows = content.questions
      .filter((question) => question.exam === "toeic" && question.isActive && question.isFree)
      .map((question) => ({ question_type: question.questionType, tags: question.tags }));
  }
  const counts: TargetCounts = {};
  for (const target of GOAL_OPTIONS.toeic.targets) {
    const wanted = targetTags(target);
    const parts: NonNullable<TargetCounts[typeof target]> = {};
    for (const row of rows) {
      const part = toeicPartOfQuestionType(row.question_type);
      if (part && wanted.some((tag) => row.tags.includes(tag))) parts[part] = (parts[part] ?? 0) + 1;
    }
    counts[target] = parts;
  }
  return counts;
});

export type PracticeScope = {
  exam: ExamId;
  level: string;
  section: string;
  questionTypes: readonly string[] | null;
  tags?: readonly string[];
};

function adjacentLevels(scope: PracticeScope, mixConfig: PracticeMixConfig): { lower: Level | null; upper: Level | null } {
  const jlptLevel = scope.exam === "jlpt" ? parseLevel(scope.level) : null;
  if (!jlptLevel || mixConfig.mode !== "mixed") return { lower: null, upper: null };
  return {
    lower: mixConfig.lowerPercent > 0 ? lowerAdjacentLevel(jlptLevel) : null,
    upper: mixConfig.upperPercent > 0 ? upperAdjacentLevel(jlptLevel) : null,
  };
}

export async function loadPracticeSet(scope: PracticeScope): Promise<PracticeSet> {
  const { exam, level, section, questionTypes, tags } = scope;
  const [user, mixConfig] = await Promise.all([getSignedInUser(), loadPracticeMixConfig()]);
  const { lower: lowerLevel, upper: upperLevel } = adjacentLevels(scope, mixConfig);
  const [unlocked, lowerUnlocked, upperUnlocked] = await Promise.all([
    hasAccess(user, contentScope({ exam, level })),
    lowerLevel ? hasAccess(user, `level:${lowerLevel}`) : Promise.resolve(false),
    upperLevel ? hasAccess(user, `level:${upperLevel}`) : Promise.resolve(false),
  ]);
  const seed = `${jstDay(Date.now())}:${exam}:${level}:${section}:${questionTypes?.join(",") ?? ""}`;
  const typeMatches = (questionType: string) => questionTypes === null || questionTypes.includes(questionType);

  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const queryLevels = [level, ...(lowerLevel ? [lowerLevel] : []), ...(upperLevel ? [upperLevel] : [])];
    const query = service
      .from("questions")
      .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, image_id, is_free, is_active")
      .eq("exam", exam)
      .in("level", queryLevels)
      .eq("section", section)
      .eq("is_active", true);
    const typed = questionTypes === null ? query : query.in("question_type", [...questionTypes]);
    const { data, error } = await (tags ? typed.overlaps("tags", [...tags]) : typed).order("id", {
      ascending: true,
    });

    if (!error && data) {
      const allRows = data as DbQuestionListRow[];
      const candidates = allRows.filter((question) => question.level === level);
      const openPrimary = candidates.filter((question) => question.is_free || unlocked);
      const openLower = allRows.filter((question) => question.level === lowerLevel && (question.is_free || lowerUnlocked));
      const openUpper = allRows.filter((question) => question.level === upperLevel && (question.is_free || upperUnlocked));
      const combined = mixPracticeQuestions(openPrimary, openLower, openUpper, mixConfig, seed);
      const groupIds = [...new Set(combined.map((question) => question.group_id).filter((id): id is string => Boolean(id)))];
      const passages = await fetchPassagesMap(groupIds);
      return {
        source: "database",
        questions: combined.map((question) => toDbPracticeQuestion(question, passages)),
        lockedCount: candidates.length - openPrimary.length,
      };
    }
  }

  const content = await loadSampleContent();
  const passages = new Map<string, Passage>(content.passages.map((passage) => [passage.id, passage]));
  const inScope = (question: Question, candidateLevel: string | null) =>
    question.isActive &&
    question.exam === exam &&
    question.level === candidateLevel &&
    question.section === section &&
    typeMatches(question.questionType) &&
    (!tags || tags.some((tag) => question.tags.includes(tag)));
  const byId = (a: Question, b: Question) => a.id.localeCompare(b.id);
  const candidates = content.questions.filter((question) => inScope(question, level)).sort(byId);
  const openPrimary = candidates.filter((question) => question.isFree || unlocked);
  const openLower = content.questions.filter((question) => inScope(question, lowerLevel) && (question.isFree || lowerUnlocked)).sort(byId);
  const openUpper = content.questions.filter((question) => inScope(question, upperLevel) && (question.isFree || upperUnlocked)).sort(byId);
  const combined = mixPracticeQuestions(openPrimary, openLower, openUpper, mixConfig, seed);
  return {
    source: "sample",
    questions: combined.map((question) => toSamplePracticeQuestion(question, passages)),
    lockedCount: candidates.length - openPrimary.length,
  };
}

export type DailyQuestion = PracticeQuestion & { level: Level; section: Section };

async function openQuestions(level: Level, includeMemberAccess: boolean): Promise<DailyQuestion[]> {
  const unlocked = includeMemberAccess ? await hasAccess(await getSignedInUser(), `level:${level}`) : false;

  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const { data, error } = await service
      .from("questions")
      .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, image_id, is_free, is_active")
      .eq("level", level)
      .eq("is_active", true)
      .order("id", { ascending: true });
    if (!error && data) {
      const open = (data as DbQuestionListRow[]).filter((question) => question.is_free || unlocked);
      const groupIds = [...new Set(open.map((question) => question.group_id).filter((id): id is string => Boolean(id)))];
      const passages = await fetchPassagesMap(groupIds);
      return open.map((question) => ({
        ...toDbPracticeQuestion(question, passages),
        level,
        section: question.section,
      }));
    }
  }

  const content = await loadJlptSampleContent();
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  return content.questions
    .filter((question) => question.isActive && question.level === level && (question.isFree || unlocked))
    .map((question) => ({ ...toSamplePracticeQuestion(question, passages), level, section: question.section }));
}

export const countAllQuestions = cache(async (): Promise<Record<Level, number>> => {
  const counts = Object.fromEntries(LEVELS.map((level) => [level, 0])) as Record<Level, number>;
  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const results = await Promise.all(
      LEVELS.map(async (level) => {
        const { count, error } = await service
          .from("questions")
          .select("id", { count: "exact", head: true })
          .eq("level", level)
          .eq("is_active", true);
        return { level, count, error };
      }),
    );
    if (results.every((item) => !item.error)) {
      for (const item of results) {
        counts[item.level] = item.count ?? 0;
      }
      return counts;
    }
  }
  const totals = await Promise.all(
    LEVELS.map(async (level) => Object.values(await countQuestions(level)).reduce((sum, count) => sum + count, 0)),
  );
  return Object.fromEntries(LEVELS.map((level, index) => [level, totals[index]])) as Record<Level, number>;
});

export async function loadTodaySet(level: Level): Promise<DailyQuestion[]> {
  const open = await openQuestions(level, true);
  const picked = pickDaily(open.map((question) => question.id), jstDay(Date.now()), OMIKUJI_SIZE);
  return picked.flatMap((id) => open.filter((question) => question.id === id));
}

export type ExamFacts = { questions: number; mocks: number };

export const loadExamFacts = cache(async (exam: ExamId): Promise<ExamFacts> => {
  const service = createServiceClient();
  if (service) {
    const [questions, mocks] = await Promise.all([
      service.from("questions").select("id", { count: "exact", head: true }).eq("exam", exam).eq("is_active", true),
      service.from("mocks").select("id", { count: "exact", head: true }).eq("exam", exam).eq("is_active", true),
    ]);
    if (questions.error || mocks.error) throw new Error(`exam facts for ${exam} are unavailable`);
    return { questions: questions.count ?? 0, mocks: mocks.count ?? 0 };
  }
  const content = await loadSampleContent();
  return {
    questions: content.questions.filter((question) => question.exam === exam && question.isActive).length,
    mocks: new Set(content.mockEntries.filter((entry) => entry.exam === exam).map((entry) => entry.mockId)).size,
  };
});

export async function loadHomeQuestion(id: string): Promise<PracticeQuestion | null> {
  const service = createServiceClient();
  if (service) {
    const { data, error } = await service
      .from("questions")
      .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, image_id, is_free, is_active")
      .eq("id", id)
      .eq("is_active", true)
      .eq("is_free", true)
      .is("group_id", null)
      .maybeSingle();
    if (error) throw new Error(`home question ${id} is unavailable`);
    if (data) return toDbPracticeQuestion(data as DbQuestionListRow, new Map());
    if (await hasDatabaseQuestions()) return null;
  }
  const content = await loadSampleContent();
  const question = content.questions.find((item) => item.id === id && item.isActive && item.isFree && !item.group);
  return question ? toSamplePracticeQuestion(question, new Map()) : null;
}

export type HomeSampleData = { exam: ExamId; label: string; question: PracticeQuestion };

export async function loadHomeSample(
  exam: ExamId,
  exams: Readonly<Record<string, Pick<ExamDefinition, "status" | "sample">>> = EXAMS,
  loadQuestion: (id: string) => Promise<PracticeQuestion | null> = loadHomeQuestion,
): Promise<HomeSampleData | null> {
  const definition = exams[exam];
  if (!definition || definition.status !== "live" || !definition.sample) return null;
  const question = await loadQuestion(definition.sample.questionId);
  return question ? { exam, label: definition.sample.label, question } : null;
}

export type GradedAnswer = {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
  choices: string[];
  scene: string | null;
  optionNotes: Record<string, string> | null;
  evidence: string[];
  terms: AnswerTerms | null;
};

function termsShown(
  library: readonly LibraryTerm[],
  question: TestedQuestion,
  explanation: { language: LanguageCode; text: string },
  optionNotes: Record<string, string> | null,
  reader: LanguageCode,
): AnswerTerms | null {
  const texts = [explanation.text, ...Object.values(optionNotes ?? {})];
  return selectAnswerTerms(library, question, texts.map((text) => ({ text, language: explanation.language })), reader);
}

function notesOf(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const notes = Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => /^[1-4]$/.test(entry[0]) && typeof entry[1] === "string" && entry[1] !== ""));
  return Object.keys(notes).length > 0 ? notes : null;
}

async function loadEvidence(service: NonNullable<ReturnType<typeof createServiceClient>>, questionId: string): Promise<string[]> {
  const { data, error } = await service.from("questions").select("*").eq("id", questionId).maybeSingle();
  const evidence = !error && data ? (data as { evidence?: unknown }).evidence : null;
  return Array.isArray(evidence) ? evidence.filter((quote): quote is string => typeof quote === "string" && quote !== "") : [];
}

export async function gradeAnswer(
  questionId: string,
  choice: number,
  locale: Locale,
  source: AttemptSource = "practice",
  learnerId?: unknown,
): Promise<GradedAnswer | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();

  if (service && (await hasDatabaseQuestions())) {
    const { data: questionRow, error: questionError } = await service
      .from("questions")
      .select("id, exam, level, section, question_type, group_id, image_id, stem, choices, answer, tags, is_free, is_active")
      .eq("id", questionId)
      .eq("is_active", true)
      .maybeSingle();

    if (!questionError && questionRow) {
      const question = questionRow as DbGradeRow;
      if (choice > question.choices.length) return null;
      const exam = parseExamId(question.exam);
      if (!exam) return null;
      if (!question.is_free && !(await hasAccess(user, contentScope({ exam, level: question.level })))) return null;

      const [{ data: explanationRows }, { data: passageRow }, evidence, library] = await Promise.all([
        service.from("question_explanations").select("*").eq("question_id", questionId),
        question.group_id
          ? service.from("passages").select("body, transcript").eq("id", question.group_id).maybeSingle()
          : Promise.resolve({ data: null }),
        question.group_id ? loadEvidence(service, questionId) : Promise.resolve([]),
        source === "trial" ? [] : loadOpenTerms(exam, user),
      ]);
      const explanations: Explanations = {};
      const notesByLanguage: Partial<Record<LanguageCode, Record<string, string> | null>> = {};
      for (const row of (explanationRows ?? []) as { language: string; body: string; option_notes?: unknown }[]) {
        if (!isLanguageCode(row.language)) continue;
        explanations[row.language] = row.body;
        notesByLanguage[row.language] = notesOf(row.option_notes);
      }
      const explanation = pickExplanation(explanations, locale);
      if (!explanation) return null;

      const correct = choice === question.answer;
      const optionNotes = notesByLanguage[explanation.language] ?? null;
      const passage = passageRow as { body: string | null; transcript: string | null } | null;
      if (user && (learnerId === undefined || learnerId === user.id)) {
        await recordAttempt(user.id, questionId, choice, correct, source);
      }

      return {
        questionId,
        choice,
        correct,
        answer: question.answer,
        explanation: explanation.text,
        explanationLanguage: explanation.language,
        transcript: passage?.transcript ?? null,
        choices: question.choices,
        scene: isLocalImageId(question.image_id) ? (passage?.body ?? null) : null,
        optionNotes,
        evidence,
        terms: termsShown(
          library,
          {
            exam,
            level: question.level,
            section: question.section,
            questionType: question.question_type,
            stem: question.stem ?? "",
            choices: question.choices,
            answer: question.answer,
            tags: question.tags ?? [],
          },
          explanation,
          optionNotes,
          locale,
        ),
      };
    }
  }

  const content = await loadSampleContent();
  const question = content.questions.find((candidate) => candidate.id === questionId && candidate.isActive);
  if (!question || choice > question.choices.length) return null;
  if (!question.isFree && !(await hasAccess(user, contentScope({ exam: question.exam, level: question.level })))) return null;
  const explanation = pickExplanation(question.explanations, locale);
  if (!explanation) return null;
  const passage = content.passages.find((candidate) => candidate.id === question.group?.id);
  const optionNotes = question.optionNotes[explanation.language] ?? null;
  const library = source === "trial" ? [] : await loadOpenTerms(question.exam, user);
  return {
    questionId,
    choice,
    correct: choice === question.answer,
    answer: question.answer,
    explanation: explanation.text,
    explanationLanguage: explanation.language,
    transcript: passage?.transcript ?? null,
    choices: question.choices,
    scene: isLocalImageId(question.imageId) ? (passage?.body ?? null) : null,
    optionNotes,
    evidence: question.evidence,
    terms: termsShown(library, question, explanation, optionNotes, locale),
  };
}

export async function loadQuestionScene(questionId: string): Promise<string | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();

  if (service && (await hasDatabaseQuestions())) {
    const { data, error } = await service
      .from("questions")
      .select("id, exam, level, group_id, image_id, is_free")
      .eq("id", questionId)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) return null;
    const question = data as { exam: string; level: string; group_id: string | null; image_id: string | null; is_free: boolean };
    const exam = parseExamId(question.exam);
    if (!exam || !question.group_id || !isLocalImageId(question.image_id)) return null;
    if (!question.is_free && !(await hasAccess(user, contentScope({ exam, level: question.level })))) return null;
    const { data: passage } = await service.from("passages").select("body").eq("id", question.group_id).maybeSingle();
    return (passage as { body: string | null } | null)?.body ?? null;
  }

  const content = await loadSampleContent();
  const question = content.questions.find((candidate) => candidate.id === questionId && candidate.isActive);
  if (!question?.group || !isLocalImageId(question.imageId)) return null;
  if (!question.isFree && !(await hasAccess(user, contentScope({ exam: question.exam, level: question.level })))) return null;
  return content.passages.find((passage) => passage.id === question.group?.id)?.body ?? null;
}
