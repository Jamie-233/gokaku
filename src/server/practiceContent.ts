import path from "node:path";
import { cache } from "react";
import type { Locale } from "next-intl";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { jlptContent, type JlptContent, type JlptPassage, type JlptQuestion } from "@/content/model";
import { validateContent } from "@/content/validate";
import { isLanguageCode, pickExplanation, type Explanations, type LanguageCode } from "@/i18n/languages";
import type { AttemptSource } from "@/domain/attemptSource";
import { LEVELS, SECTIONS, type Level, type Section } from "@/domain/jlpt";
import { OMIKUJI_SIZE, pickDaily } from "@/practice/play";
import { jstDay } from "@/practice/progress";
import { lowerAdjacentLevel, mixPracticeQuestions, upperAdjacentLevel } from "@/practice/mixMode";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";
import { recordAttempt } from "./attempts";
import { loadPracticeMixConfig } from "./practiceSettings";
import { contentScope } from "@/domain/access";
import { parseExamId } from "@/domain/exams";

export type PracticeQuestion = {
  id: string;
  level: Level;
  questionType: string;
  stem: string;
  choices: string[];
  passage: { id: string; body: string | null } | null;
  audioId: string | null;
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
  group_id: string | null;
  choices: string[];
  answer: number;
  is_free: boolean;
  is_active: boolean;
};

const loadSampleContent = cache(async (): Promise<JlptContent> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")), null, null);
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return jlptContent(content);
});

const hasDatabaseQuestions = cache(async (): Promise<boolean> => {
  const service = createServiceClient();
  if (!service) return false;
  const { count, error } = await service
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  return !error && typeof count === "number" && count > 0;
});

function toSamplePracticeQuestion(question: JlptQuestion, passages: Map<string, JlptPassage>): PracticeQuestion {
  const passage = question.group ? passages.get(question.group.id) : undefined;
  return {
    id: question.id,
    level: question.level,
    questionType: question.questionType,
    stem: question.stem,
    choices: question.choices,
    passage: passage ? { id: passage.id, body: passage.body } : null,
    audioId: question.audioId ?? passage?.audioId ?? null,
  };
}

function toDbPracticeQuestion(question: DbQuestionListRow, passages: Map<string, DbPassageRow>): PracticeQuestion {
  const passage = question.group_id ? passages.get(question.group_id) : undefined;
  return {
    id: question.id,
    level: question.level,
    questionType: question.question_type,
    stem: question.stem ?? "",
    choices: question.choices,
    passage: passage ? { id: passage.id, body: passage.body } : null,
    audioId: question.audio_id ?? passage?.audio_id ?? null,
  };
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
  const content = await loadSampleContent();
  for (const question of content.questions) {
    if (question.isActive && question.level === level) counts[question.section] += 1;
  }
  return counts;
});

export async function loadPracticeSet(level: Level, section: Section): Promise<PracticeSet> {
  const [user, mixConfig] = await Promise.all([getSignedInUser(), loadPracticeMixConfig()]);
  const unlocked = await hasAccess(user, `level:${level}`);
  const lowerLevel = mixConfig.mode === "mixed" && mixConfig.lowerPercent > 0 ? lowerAdjacentLevel(level) : null;
  const upperLevel = mixConfig.mode === "mixed" && mixConfig.upperPercent > 0 ? upperAdjacentLevel(level) : null;
  const seed = `${jstDay(Date.now())}:${level}:${section}`;

  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const queryLevels = [level, ...(lowerLevel ? [lowerLevel] : []), ...(upperLevel ? [upperLevel] : [])];
    const [{ data, error }, lowerUnlocked, upperUnlocked] = await Promise.all([
      service
        .from("questions")
        .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, is_free, is_active")
        .in("level", queryLevels)
        .eq("section", section)
        .eq("is_active", true)
        .order("id", { ascending: true }),
      lowerLevel ? hasAccess(user, `level:${lowerLevel}`) : Promise.resolve(false),
      upperLevel ? hasAccess(user, `level:${upperLevel}`) : Promise.resolve(false),
    ]);

    if (!error && data) {
      const allRows = data as DbQuestionListRow[];
      const candidates = allRows.filter((question) => question.level === level);
      const openPrimary = candidates.filter((question) => question.is_free || unlocked);
      const openLower = lowerLevel
        ? allRows.filter((question) => question.level === lowerLevel && (question.is_free || lowerUnlocked))
        : [];
      const openUpper = upperLevel
        ? allRows.filter((question) => question.level === upperLevel && (question.is_free || upperUnlocked))
        : [];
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
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  const [lowerUnlocked, upperUnlocked] = await Promise.all([
    lowerLevel ? hasAccess(user, `level:${lowerLevel}`) : Promise.resolve(false),
    upperLevel ? hasAccess(user, `level:${upperLevel}`) : Promise.resolve(false),
  ]);
  const candidates = content.questions
    .filter((question) => question.isActive && question.level === level && question.section === section)
    .sort((a, b) => a.id.localeCompare(b.id));
  const openPrimary = candidates.filter((question) => question.isFree || unlocked);
  const openLower = lowerLevel
    ? content.questions
        .filter((question) => question.isActive && question.level === lowerLevel && question.section === section && (question.isFree || lowerUnlocked))
        .sort((a, b) => a.id.localeCompare(b.id))
    : [];
  const openUpper = upperLevel
    ? content.questions
        .filter((question) => question.isActive && question.level === upperLevel && question.section === section && (question.isFree || upperUnlocked))
        .sort((a, b) => a.id.localeCompare(b.id))
    : [];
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
      .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, is_free, is_active")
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

  const content = await loadSampleContent();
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

export const loadTrialQuestionsByLevel = cache(async (): Promise<Partial<Record<Level, DailyQuestion>>> => {
  const service = createServiceClient();
  if (service && (await hasDatabaseQuestions())) {
    const emptyPassages = new Map<string, DbPassageRow>();
    const entries = await Promise.all(
      LEVELS.map(async (level) => {
        const { data, error } = await service
          .from("questions")
          .select("id, level, section, question_type, group_id, group_order, stem, choices, audio_id, is_free, is_active")
          .eq("level", level)
          .eq("is_active", true)
          .eq("is_free", true)
          .is("group_id", null)
          .is("audio_id", null)
          .order("id", { ascending: true })
          .limit(1);
        if (error || !data || data.length === 0) return null;
        const row = data[0] as DbQuestionListRow;
        return [
          level,
          { ...toDbPracticeQuestion(row, emptyPassages), level, section: row.section },
        ] as const;
      }),
    );
    return Object.fromEntries(entries.filter((entry): entry is readonly [Level, DailyQuestion] => entry !== null));
  }

  const content = await loadSampleContent();
  const emptyPassages = new Map<string, JlptPassage>();
  const trials: Partial<Record<Level, DailyQuestion>> = {};
  for (const level of LEVELS) {
    const match = content.questions.find(
      (question) =>
        question.isActive && question.level === level && question.isFree && !question.group && !question.audioId,
    );
    if (match) {
      trials[level] = { ...toSamplePracticeQuestion(match, emptyPassages), level, section: match.section };
    }
  }
  return trials;
});

export async function loadTrialQuestion(): Promise<DailyQuestion | null> {
  return (await loadTrialQuestionsByLevel()).n5 ?? null;
}

export type GradedAnswer = {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
};

export async function gradeAnswer(
  questionId: string,
  choice: number,
  locale: Locale,
  source: AttemptSource = "practice",
): Promise<GradedAnswer | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();

  if (service && (await hasDatabaseQuestions())) {
    const { data: questionRow, error: questionError } = await service
      .from("questions")
      .select("id, exam, level, group_id, choices, answer, is_free, is_active")
      .eq("id", questionId)
      .eq("is_active", true)
      .maybeSingle();

    if (!questionError && questionRow) {
      const question = questionRow as DbGradeRow;
      if (choice > question.choices.length) return null;
      const exam = parseExamId(question.exam);
      if (!exam) return null;
      if (!question.is_free && !(await hasAccess(user, contentScope({ exam, level: question.level })))) return null;

      const [{ data: explanationRows }, { data: passageRow }] = await Promise.all([
        service.from("question_explanations").select("language, body").eq("question_id", questionId),
        question.group_id
          ? service.from("passages").select("transcript").eq("id", question.group_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const explanations: Explanations = {};
      for (const row of (explanationRows ?? []) as { language: string; body: string }[]) {
        if (isLanguageCode(row.language)) explanations[row.language] = row.body;
      }
      const explanation = pickExplanation(explanations, locale);
      if (!explanation) return null;

      const correct = choice === question.answer;
      if (user) {
        await recordAttempt(user.id, questionId, choice, correct, source);
      }

      return {
        questionId,
        choice,
        correct,
        answer: question.answer,
        explanation: explanation.text,
        explanationLanguage: explanation.language,
        transcript: (passageRow as { transcript: string | null } | null)?.transcript ?? null,
      };
    }
  }

  const content = await loadSampleContent();
  const question = content.questions.find((candidate) => candidate.id === questionId && candidate.isActive);
  if (!question || choice > question.choices.length) return null;
  if (!question.isFree && !(await hasAccess(user, `level:${question.level}`))) return null;
  const explanation = pickExplanation(question.explanations, locale);
  if (!explanation) return null;
  return {
    questionId,
    choice,
    correct: choice === question.answer,
    answer: question.answer,
    explanation: explanation.text,
    explanationLanguage: explanation.language,
    transcript: content.passages.find((passage) => passage.id === question.group?.id)?.transcript ?? null,
  };
}
