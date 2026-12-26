import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { parseContentId, type ExamId } from "@/domain/exams";
import { LEVELS, type Level } from "@/domain/jlpt";
import {
  buildExamPersonalStats,
  type ExamAttemptRow,
  type ExamMockRow,
  type ExamPersonalStats,
  type ExamProgressRow,
} from "@/domain/personalStats";
import type {
  FrequencyTier,
  GrammarEntry,
  LocalizedText,
  StudyBundle,
  StudyExample,
  StudyStatus,
  TextbookEntry,
  VocabEntry,
} from "@/study/model";
import { validateStudyCsvFiles } from "@/study/validate";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

export type TextbookSummary = TextbookEntry & {
  vocabCount: number;
  grammarCount: number;
};

export type TextbookLessonGroup = {
  lessonNo: number;
  vocab: VocabEntry[];
  grammar: GrammarEntry[];
};

export type TextbookDetail = {
  textbook: TextbookEntry;
  lessons: TextbookLessonGroup[];
  lockedCount: number;
  vocabProgress: Record<string, StudyStatus>;
  grammarProgress: Record<string, StudyStatus>;
};

export type { ExamPersonalStats };

const loadLocalStudyBundle = cache((): StudyBundle => {
  const studyDir = path.join(process.cwd(), "content/jlpt/study");
  if (!fs.existsSync(studyDir)) return { textbooks: [], vocab: [], grammar: [] };
  const files = fs
    .readdirSync(studyDir)
    .filter((name) => name.endsWith(".csv"))
    .sort()
    .map((name) => ({ name, text: fs.readFileSync(path.join(studyDir, name), "utf8") }));
  return validateStudyCsvFiles(files, null).bundle;
});

function mapDbTextbook(row: Record<string, unknown>): TextbookEntry {
  return {
    slug: String(row.slug),
    exam: String(row.exam ?? "jlpt"),
    levelRange: String(row.level_range ?? "N5–N1"),
    title: (row.title ?? {}) as LocalizedText,
    description: (row.description ?? {}) as LocalizedText,
    lessonCount: Number(row.lesson_count ?? 1),
    sortOrder: Number(row.sort_order ?? 0),
    isActive: Boolean(row.is_active ?? true),
  };
}

function mapDbVocab(row: Record<string, unknown>): VocabEntry {
  return {
    id: String(row.id),
    exam: String(row.exam ?? "jlpt"),
    level: String(row.level) as Level,
    word: String(row.word ?? ""),
    reading: String(row.reading ?? ""),
    pitchAccent: typeof row.pitch_accent === "string" ? row.pitch_accent : null,
    partOfSpeech: String(row.part_of_speech ?? ""),
    meaning: (row.meaning ?? {}) as LocalizedText,
    usageNotes: (row.usage_notes ?? {}) as LocalizedText,
    examples: Array.isArray(row.examples) ? (row.examples as StudyExample[]) : [],
    audioId: typeof row.audio_id === "string" ? row.audio_id : null,
    frequencyTier: (row.frequency_tier as FrequencyTier) ?? "high",
    frequencyRank: typeof row.frequency_rank === "number" ? row.frequency_rank : null,
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    textbookSlug: typeof row.textbook_slug === "string" ? row.textbook_slug : null,
    lessonNo: typeof row.lesson_no === "number" ? row.lesson_no : null,
    sortOrder: Number(row.sort_order ?? 0),
    isFree: Boolean(row.is_free),
    isActive: Boolean(row.is_active ?? true),
  };
}

function mapDbGrammar(row: Record<string, unknown>): GrammarEntry {
  return {
    id: String(row.id),
    exam: String(row.exam ?? "jlpt"),
    level: String(row.level) as Level,
    pattern: String(row.pattern ?? ""),
    reading: String(row.reading ?? ""),
    connection: String(row.connection ?? ""),
    meaning: (row.meaning ?? {}) as LocalizedText,
    usageNotes: (row.usage_notes ?? {}) as LocalizedText,
    examples: Array.isArray(row.examples) ? (row.examples as StudyExample[]) : [],
    frequencyTier: (row.frequency_tier as FrequencyTier) ?? "high",
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    textbookSlug: typeof row.textbook_slug === "string" ? row.textbook_slug : null,
    lessonNo: typeof row.lesson_no === "number" ? row.lesson_no : null,
    sortOrder: Number(row.sort_order ?? 0),
    isFree: Boolean(row.is_free),
    isActive: Boolean(row.is_active ?? true),
  };
}

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

async function fetchAllActiveRows(
  service: ServiceClient,
  table: "textbooks" | "vocab_entries" | "grammar_entries",
): Promise<{ rows: Record<string, unknown>[]; error: boolean }> {
  const pageSize = 1000;
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await service
      .from(table)
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order(table === "textbooks" ? "slug" : "id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data) return { rows: [], error: true };
    const batch = data as Record<string, unknown>[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { rows, error: false };
}

const loadAllStudyBundle = cache(async (): Promise<{ source: "database" | "local"; bundle: StudyBundle }> => {
  const service = createServiceClient();
  if (service) {
    const [tbRes, vRes, gRes] = await Promise.all([
      fetchAllActiveRows(service, "textbooks"),
      fetchAllActiveRows(service, "vocab_entries"),
      fetchAllActiveRows(service, "grammar_entries"),
    ]);
    if (!tbRes.error && !vRes.error && !gRes.error && (tbRes.rows.length > 0 || vRes.rows.length > 0 || gRes.rows.length > 0)) {
      return {
        source: "database",
        bundle: {
          textbooks: tbRes.rows.map(mapDbTextbook),
          vocab: vRes.rows.map(mapDbVocab),
          grammar: gRes.rows.map(mapDbGrammar),
        },
      };
    }
  }
  const local = loadLocalStudyBundle();
  return {
    source: "local",
    bundle: {
      textbooks: local.textbooks.filter((item) => item.isActive),
      vocab: local.vocab.filter((item) => item.isActive),
      grammar: local.grammar.filter((item) => item.isActive),
    },
  };
});

export async function loadStudyLibrary(): Promise<StudyBundle> {
  return (await loadAllStudyBundle()).bundle;
}

const hasDatabaseStudy = cache(async (): Promise<boolean> => {
  const service = createServiceClient();
  if (!service) return false;
  const [vRes, gRes] = await Promise.all([
    service.from("vocab_entries").select("id", { count: "exact", head: true }).eq("is_active", true),
    service.from("grammar_entries").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  return (
    (!vRes.error && typeof vRes.count === "number" && vRes.count > 0) ||
    (!gRes.error && typeof gRes.count === "number" && gRes.count > 0)
  );
});

export const countStudyItems = cache(async (level: Level): Promise<{ vocab: number; grammar: number }> => {
  const service = createServiceClient();
  if (service && (await hasDatabaseStudy())) {
    const [vRes, gRes] = await Promise.all([
      service
        .from("vocab_entries")
        .select("id", { count: "exact", head: true })
        .eq("level", level)
        .eq("is_active", true),
      service
        .from("grammar_entries")
        .select("id", { count: "exact", head: true })
        .eq("level", level)
        .eq("is_active", true),
    ]);
    if (!vRes.error && !gRes.error) {
      return { vocab: vRes.count ?? 0, grammar: gRes.count ?? 0 };
    }
  }
  const local = loadLocalStudyBundle();
  return {
    vocab: local.vocab.filter((item) => item.isActive && item.level === level).length,
    grammar: local.grammar.filter((item) => item.isActive && item.level === level).length,
  };
});

export const countAllStudyItems = cache(async (): Promise<{ vocab: number; grammar: number }> => {
  const service = createServiceClient();
  if (service) {
    const [vRes, gRes] = await Promise.all([
      service.from("vocab_entries").select("id", { count: "exact", head: true }).eq("is_active", true),
      service.from("grammar_entries").select("id", { count: "exact", head: true }).eq("is_active", true),
    ]);
    if (!vRes.error && !gRes.error && ((vRes.count ?? 0) > 0 || (gRes.count ?? 0) > 0)) {
      return { vocab: vRes.count ?? 0, grammar: gRes.count ?? 0 };
    }
  }
  const local = loadLocalStudyBundle();
  return {
    vocab: local.vocab.filter((item) => item.isActive).length,
    grammar: local.grammar.filter((item) => item.isActive).length,
  };
});

export async function loadUserStudyProgress(itemType: "vocab" | "grammar"): Promise<Record<string, StudyStatus>> {
  const user = await getSignedInUser();
  const service = createServiceClient();
  if (!user || !service) return {};
  const { data, error } = await service
    .from("user_study_progress")
    .select("item_id, status")
    .eq("user_id", user.id)
    .eq("item_type", itemType);
  if (error || !data) return {};
  const map: Record<string, StudyStatus> = {};
  for (const row of data as { item_id: string; status: StudyStatus }[]) {
    map[row.item_id] = row.status;
  }
  return map;
}

export async function loadVocabDeck(level: Level): Promise<{
  source: "database" | "local";
  entries: VocabEntry[];
  lockedCount: number;
  progress: Record<string, StudyStatus>;
  signedIn: boolean;
}> {
  const [{ source, bundle }, user] = await Promise.all([loadAllStudyBundle(), getSignedInUser()]);
  const unlocked = await hasAccess(user, `level:${level}`);
  const candidates = bundle.vocab
    .filter((item) => item.level === level)
    .sort((a, b) => (a.frequencyRank ?? 999999) - (b.frequencyRank ?? 999999) || a.sortOrder - b.sortOrder);
  const open = candidates.filter((item) => item.isFree || unlocked);
  const progress = user ? await loadUserStudyProgress("vocab") : {};
  return {
    source,
    entries: open,
    lockedCount: candidates.length - open.length,
    progress,
    signedIn: Boolean(user),
  };
}

export async function loadGrammarDeck(level: Level): Promise<{
  source: "database" | "local";
  entries: GrammarEntry[];
  lockedCount: number;
  progress: Record<string, StudyStatus>;
  signedIn: boolean;
}> {
  const [{ source, bundle }, user] = await Promise.all([loadAllStudyBundle(), getSignedInUser()]);
  const unlocked = await hasAccess(user, `level:${level}`);
  const candidates = bundle.grammar
    .filter((item) => item.level === level)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const open = candidates.filter((item) => item.isFree || unlocked);
  const progress = user ? await loadUserStudyProgress("grammar") : {};
  return {
    source,
    entries: open,
    lockedCount: candidates.length - open.length,
    progress,
    signedIn: Boolean(user),
  };
}

export async function listTextbooks(): Promise<TextbookSummary[]> {
  const { bundle } = await loadAllStudyBundle();
  return bundle.textbooks
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((tb) => ({
      ...tb,
      vocabCount: bundle.vocab.filter((v) => v.textbookSlug === tb.slug).length,
      grammarCount: bundle.grammar.filter((g) => g.textbookSlug === tb.slug).length,
    }));
}

export async function listTextbookSlugs(): Promise<string[]> {
  const service = createServiceClient();
  if (service) {
    const { data, error } = await service
      .from("textbooks")
      .select("slug")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("slug", { ascending: true });
    if (!error && data && data.length > 0) return data.map((row) => String(row.slug));
  }
  return loadLocalStudyBundle()
    .textbooks.filter((tb) => tb.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((tb) => tb.slug);
}

export const loadTextbookDetail = cache(async (slug: string): Promise<TextbookDetail | null> => {
  const [{ bundle }, user] = await Promise.all([loadAllStudyBundle(), getSignedInUser()]);
  const textbook = bundle.textbooks.find((item) => item.slug === slug);
  if (!textbook) return null;

  const accessByLevel = new Map<Level, boolean>(
    await Promise.all(LEVELS.map(async (level) => [level, await hasAccess(user, `level:${level}`)] as const)),
  );

  const allVocab = bundle.vocab.filter((item) => item.textbookSlug === slug);
  const allGrammar = bundle.grammar.filter((item) => item.textbookSlug === slug);
  const openVocab = allVocab.filter((item) => item.isFree || accessByLevel.get(item.level) === true);
  const openGrammar = allGrammar.filter((item) => item.isFree || accessByLevel.get(item.level) === true);
  const lockedCount = allVocab.length - openVocab.length + (allGrammar.length - openGrammar.length);

  const lessonMap = new Map<number, TextbookLessonGroup>();
  const ensureLesson = (no: number) => {
    const existing = lessonMap.get(no);
    if (existing) return existing;
    const created: TextbookLessonGroup = { lessonNo: no, vocab: [], grammar: [] };
    lessonMap.set(no, created);
    return created;
  };

  for (const item of openVocab) ensureLesson(item.lessonNo ?? 1).vocab.push(item);
  for (const item of openGrammar) ensureLesson(item.lessonNo ?? 1).grammar.push(item);

  const [vocabProgress, grammarProgress] = user
    ? await Promise.all([loadUserStudyProgress("vocab"), loadUserStudyProgress("grammar")])
    : [{}, {}];

  return {
    textbook,
    lessons: [...lessonMap.values()].sort((a, b) => a.lessonNo - b.lessonNo),
    lockedCount,
    vocabProgress,
    grammarProgress,
  };
});

async function fetchAllAttempts(service: ServiceClient, userId: string): Promise<ExamAttemptRow[]> {
  const pageSize = 1000;
  const rows: ExamAttemptRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await service
      .from("attempts")
      .select("question_id, is_correct, answered_at")
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data) break;
    const batch = data as ExamAttemptRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function fetchAllStudyProgress(service: ServiceClient, userId: string): Promise<ExamProgressRow[]> {
  const pageSize = 1000;
  const rows: ExamProgressRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await service
      .from("user_study_progress")
      .select("item_type, item_id, status")
      .eq("user_id", userId)
      .order("item_id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data) break;
    const batch = data as ExamProgressRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function fetchQuestionTypes(service: ServiceClient, questionIds: readonly string[]): Promise<Map<string, string>> {
  const types = new Map<string, string>();
  const chunkSize = 500;
  for (let from = 0; from < questionIds.length; from += chunkSize) {
    const chunk = questionIds.slice(from, from + chunkSize);
    const { data, error } = await service.from("questions").select("id, question_type").in("id", chunk);
    if (error || !data) continue;
    for (const row of data as { id: string; question_type: string | null }[]) {
      if (row.question_type) types.set(row.id, row.question_type);
    }
  }
  return types;
}

export async function loadExamPersonalStats(exam: ExamId): Promise<ExamPersonalStats | null> {
  const user = await getSignedInUser();
  const service = createServiceClient();
  if (!user || !service) return null;

  const [attempts, progressRows, { data: mockRows }] = await Promise.all([
    fetchAllAttempts(service, user.id),
    fetchAllStudyProgress(service, user.id),
    service
      .from("mock_sessions")
      .select("id, mock_id, submitted_at, score")
      .eq("user_id", user.id)
      .eq("status", "submitted")
      .order("submitted_at", { ascending: false })
      .limit(30),
  ]);

  let enriched = attempts;
  if (exam === "toeic") {
    const toeicIds = [...new Set(attempts.filter((row) => parseContentId(row.question_id)?.exam === "toeic").map((row) => row.question_id))];
    if (toeicIds.length > 0) {
      const types = await fetchQuestionTypes(service, toeicIds);
      enriched = attempts.map((row) => ({ ...row, question_type: types.get(row.question_id) ?? null }));
    }
  }

  return buildExamPersonalStats(exam, enriched, progressRows, (mockRows ?? []) as ExamMockRow[]);
}
