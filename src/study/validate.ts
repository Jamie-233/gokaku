import { parseCsv } from "../content/csv.ts";
import type { WorkbookSheet } from "../content/xlsx.ts";
import { parseLevel, type Level } from "../domain/jlpt.ts";
import type { FrequencyTier, GrammarEntry, LocalizedText, StudyBundle, StudyExample, TextbookEntry, VocabEntry } from "./model.ts";

export type StudyValidationResult = {
  bundle: StudyBundle;
  errors: string[];
};

export type StudyImportStep = {
  table: "textbooks" | "vocab_entries" | "grammar_entries";
  onConflict: string;
  rows: Record<string, unknown>[];
};

const TEXTBOOK_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const VOCAB_ID_RE = /^N([1-5])-WORD-[0-9]{4}$/;
const GRAMMAR_ID_RE = /^N([1-5])-GRAM-[0-9]{4}$/;

const TEXTBOOK_SHEET_NAMES = new Set(["教材", "textbooks", "textbook"]);
const VOCAB_SHEET_NAMES = new Set(["词汇", "高频词汇", "vocab", "vocabulary", "words"]);
const GRAMMAR_SHEET_NAMES = new Set(["语法", "语法清单", "grammar", "grammars"]);

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
}

function findColumn(headers: readonly string[], aliases: readonly string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const idx = normalized.indexOf(normalizeHeader(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

function readCell(row: readonly string[], idx: number): string {
  return idx >= 0 && idx < row.length ? row[idx].trim() : "";
}

function parseBool(raw: string, fallback: boolean): boolean | null {
  const value = raw.trim().toLowerCase();
  if (!value) return fallback;
  if (["true", "1", "yes", "y", "是", "免费", "启用"].includes(value)) return true;
  if (["false", "0", "no", "n", "否", "付费", "停用"].includes(value)) return false;
  return null;
}

function parseFrequencyTier(raw: string): FrequencyTier | null {
  const value = raw.trim().toLowerCase();
  if (!value || ["high", "高频", "高", "core", "核心", "1"].includes(value)) return "high";
  if (["medium", "mid", "中频", "中", "common", "常见", "2"].includes(value)) return "medium";
  if (["low", "低频", "低", "rare", "拓展", "3"].includes(value)) return "low";
  return null;
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[0-9]+$/.test(trimmed)) return Number.NaN;
  return Number.parseInt(trimmed, 10);
}

function stripAudioExt(raw: string): string | null {
  const trimmed = raw.trim().replace(/\.(mp3|wav|m4a)$/i, "");
  return trimmed ? trimmed : null;
}

function parseTags(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[,，、|;；]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildLocalized(values: { en: string; ja: string; zh: string; vi: string }): LocalizedText {
  const result: LocalizedText = {};
  if (values.en) result.en = values.en;
  if (values.ja) result.ja = values.ja;
  if (values.zh) result.zh = values.zh;
  if (values.vi) result.vi = values.vi;
  return result;
}

function parseExamples(ja: string, en: string, zh: string, vi: string): StudyExample[] {
  if (!ja) return [];
  const jaList = ja.split(/\r?\n|\|\|/).map((s) => s.trim()).filter(Boolean);
  const enList = en.split(/\r?\n|\|\|/).map((s) => s.trim());
  const zhList = zh.split(/\r?\n|\|\|/).map((s) => s.trim());
  const viList = vi.split(/\r?\n|\|\|/).map((s) => s.trim());
  return jaList.map((sentence, index) => ({
    ja: sentence,
    translations: buildLocalized({
      en: enList[index] ?? "",
      ja: "",
      zh: zhList[index] ?? "",
      vi: viList[index] ?? "",
    }),
  }));
}

function parseTextbooksRows(rows: readonly (readonly string[])[], source: string, errors: string[]): TextbookEntry[] {
  if (rows.length < 2) return [];
  const [header, ...body] = rows;
  const cSlug = findColumn(header, ["slug", "教材代号", "代号", "id"]);
  const cLevelRange = findColumn(header, ["level_range", "级别范围", "级别"]);
  const cTitleEn = findColumn(header, ["title_en", "英文名称", "名称(英文)"]);
  const cTitleJa = findColumn(header, ["title_ja", "日语名称", "名称(日语)"]);
  const cTitleZh = findColumn(header, ["title_zh", "中文名称", "名称(中文)", "名称"]);
  const cTitleVi = findColumn(header, ["title_vi", "越南语名称", "名称(越南语)"]);
  const cDescEn = findColumn(header, ["description_en", "英文简介", "简介(英文)"]);
  const cDescJa = findColumn(header, ["description_ja", "日语简介", "简介(日语)"]);
  const cDescZh = findColumn(header, ["description_zh", "中文简介", "简介(中文)", "简介"]);
  const cDescVi = findColumn(header, ["description_vi", "越南语简介", "简介(越南语)"]);
  const cLessons = findColumn(header, ["lesson_count", "总课数", "课数"]);
  const cSort = findColumn(header, ["sort_order", "排序"]);
  const cActive = findColumn(header, ["is_active", "启用", "状态"]);

  const entries: TextbookEntry[] = [];
  const seen = new Set<string>();

  body.forEach((row, index) => {
    const line = index + 2;
    const slug = readCell(row, cSlug).toLowerCase();
    if (!slug) return;
    if (!TEXTBOOK_SLUG_RE.test(slug)) {
      errors.push(`${source}:${line}: invalid textbook slug "${slug}"`);
      return;
    }
    if (seen.has(slug)) {
      errors.push(`${source}:${line}: duplicate textbook slug "${slug}"`);
      return;
    }
    seen.add(slug);

    const levelRange = readCell(row, cLevelRange) || "N5–N1";
    const title = buildLocalized({
      en: readCell(row, cTitleEn),
      ja: readCell(row, cTitleJa),
      zh: readCell(row, cTitleZh),
      vi: readCell(row, cTitleVi),
    });
    if (!title.en && !title.zh && !title.ja) {
      errors.push(`${source}:${line}: textbook "${slug}" requires a title`);
      return;
    }
    const description = buildLocalized({
      en: readCell(row, cDescEn),
      ja: readCell(row, cDescJa),
      zh: readCell(row, cDescZh),
      vi: readCell(row, cDescVi),
    });
    const lessonCount = parseOptionalInt(readCell(row, cLessons)) ?? 1;
    if (Number.isNaN(lessonCount) || lessonCount < 1 || lessonCount > 200) {
      errors.push(`${source}:${line}: lesson_count must be between 1 and 200`);
      return;
    }
    const sortOrder = parseOptionalInt(readCell(row, cSort)) ?? index + 1;
    if (Number.isNaN(sortOrder)) {
      errors.push(`${source}:${line}: sort_order must be an integer`);
      return;
    }
    const isActive = parseBool(readCell(row, cActive), true);
    if (isActive === null) {
      errors.push(`${source}:${line}: invalid is_active flag`);
      return;
    }

    entries.push({
      slug,
      exam: "jlpt",
      levelRange,
      title,
      description,
      lessonCount,
      sortOrder,
      isActive,
    });
  });

  return entries;
}

function parseVocabRows(
  rows: readonly (readonly string[])[],
  source: string,
  fallbackLevel: Level | null,
  errors: string[],
): VocabEntry[] {
  if (rows.length < 2) return [];
  const [header, ...body] = rows;
  const cId = findColumn(header, ["id", "编号", "词条编号"]);
  const cLevel = findColumn(header, ["level", "级别"]);
  const cWord = findColumn(header, ["word", "单词", "词汇", "語彙"]);
  const cReading = findColumn(header, ["reading", "读音", "假名", "読み"]);
  const cPitch = findColumn(header, ["pitch_accent", "声调", "音调", "アクセント"]);
  const cPos = findColumn(header, ["part_of_speech", "词性", "语法符号", "品詞"]);
  const cMeaningEn = findColumn(header, ["meaning_en", "英文释义", "释义(英文)"]);
  const cMeaningJa = findColumn(header, ["meaning_ja", "日语释义", "释义(日语)"]);
  const cMeaningZh = findColumn(header, ["meaning_zh", "中文释义", "释义(中文)", "释义"]);
  const cMeaningVi = findColumn(header, ["meaning_vi", "越南语释义", "释义(越南语)"]);
  const cUsageEn = findColumn(header, ["usage_en", "英文语境", "使用语境(英文)"]);
  const cUsageJa = findColumn(header, ["usage_ja", "日语语境", "使用语境(日语)"]);
  const cUsageZh = findColumn(header, ["usage_zh", "使用语境", "中文语境", "使用语境(中文)", "详解"]);
  const cUsageVi = findColumn(header, ["usage_vi", "越南语语境", "使用语境(越南语)"]);
  const cExJa = findColumn(header, ["example_ja", "例句", "日语例句"]);
  const cExEn = findColumn(header, ["example_en", "例句英文", "例句翻译(英文)"]);
  const cExZh = findColumn(header, ["example_zh", "例句中文", "例句翻译", "例句翻译(中文)"]);
  const cExVi = findColumn(header, ["example_vi", "例句越南语", "例句翻译(越南语)"]);
  const cAudio = findColumn(header, ["audio_id", "音频文件名", "音频id"]);
  const cFreq = findColumn(header, ["frequency_tier", "频率", "频次", "词频"]);
  const cRank = findColumn(header, ["frequency_rank", "词频排名", "频率排名"]);
  const cTags = findColumn(header, ["tags", "标签"]);
  const cTextbook = findColumn(header, ["textbook_slug", "教材", "教材代号"]);
  const cLesson = findColumn(header, ["lesson_no", "课次", "第几课"]);
  const cSort = findColumn(header, ["sort_order", "排序"]);
  const cFree = findColumn(header, ["is_free", "免费"]);
  const cActive = findColumn(header, ["is_active", "启用", "状态"]);

  const entries: VocabEntry[] = [];
  const seen = new Set<string>();

  body.forEach((row, index) => {
    const line = index + 2;
    const id = readCell(row, cId).toUpperCase();
    if (!id) return;
    const idMatch = VOCAB_ID_RE.exec(id);
    if (!idMatch) {
      errors.push(`${source}:${line}: vocab id "${id}" must match N[1-5]-WORD-NNNN`);
      return;
    }
    if (seen.has(id)) {
      errors.push(`${source}:${line}: duplicate vocab id "${id}"`);
      return;
    }
    seen.add(id);

    const idLevel = parseLevel(`n${idMatch[1]}`)!;
    const rawLevel = readCell(row, cLevel);
    const level = rawLevel ? parseLevel(rawLevel.toLowerCase()) : fallbackLevel ?? idLevel;
    if (!level || level !== idLevel) {
      errors.push(`${source}:${line}: vocab "${id}" level mismatch`);
      return;
    }

    const word = readCell(row, cWord);
    if (!word) {
      errors.push(`${source}:${line}: vocab "${id}" is missing word`);
      return;
    }

    const meaning = buildLocalized({
      en: readCell(row, cMeaningEn),
      ja: readCell(row, cMeaningJa),
      zh: readCell(row, cMeaningZh),
      vi: readCell(row, cMeaningVi),
    });
    if (!meaning.en || !meaning.zh || !meaning.vi) {
      errors.push(`${source}:${line}: vocab "${id}" requires meaning_en, meaning_zh and meaning_vi`);
      return;
    }

    const usageNotes = buildLocalized({
      en: readCell(row, cUsageEn),
      ja: readCell(row, cUsageJa),
      zh: readCell(row, cUsageZh),
      vi: readCell(row, cUsageVi),
    });

    const examples = parseExamples(
      readCell(row, cExJa),
      readCell(row, cExEn),
      readCell(row, cExZh),
      readCell(row, cExVi),
    );

    const audioId = stripAudioExt(readCell(row, cAudio));
    if (audioId && !VOCAB_ID_RE.test(audioId)) {
      errors.push(`${source}:${line}: invalid audio_id "${audioId}" (expected N[1-5]-WORD-NNNN)`);
      return;
    }

    const frequencyTier = parseFrequencyTier(readCell(row, cFreq));
    if (!frequencyTier) {
      errors.push(`${source}:${line}: invalid frequency_tier (use high, medium, or low)`);
      return;
    }

    const frequencyRank = parseOptionalInt(readCell(row, cRank));
    if (frequencyRank !== null && (Number.isNaN(frequencyRank) || frequencyRank <= 0)) {
      errors.push(`${source}:${line}: frequency_rank must be a positive integer`);
      return;
    }

    const textbookSlugRaw = readCell(row, cTextbook).toLowerCase();
    const textbookSlug = textbookSlugRaw || null;
    if (textbookSlug && !TEXTBOOK_SLUG_RE.test(textbookSlug)) {
      errors.push(`${source}:${line}: invalid textbook_slug "${textbookSlug}"`);
      return;
    }

    const lessonNo = parseOptionalInt(readCell(row, cLesson));
    if (lessonNo !== null && (Number.isNaN(lessonNo) || lessonNo < 1 || lessonNo > 200)) {
      errors.push(`${source}:${line}: lesson_no must be between 1 and 200`);
      return;
    }

    const sortOrder = parseOptionalInt(readCell(row, cSort)) ?? index + 1;
    if (Number.isNaN(sortOrder)) {
      errors.push(`${source}:${line}: sort_order must be an integer`);
      return;
    }

    const isFree = parseBool(readCell(row, cFree), false);
    const isActive = parseBool(readCell(row, cActive), true);
    if (isFree === null || isActive === null) {
      errors.push(`${source}:${line}: invalid is_free or is_active flag`);
      return;
    }

    entries.push({
      id,
      exam: "jlpt",
      level,
      word,
      reading: readCell(row, cReading),
      pitchAccent: readCell(row, cPitch) || null,
      partOfSpeech: readCell(row, cPos),
      meaning,
      usageNotes,
      examples,
      audioId,
      frequencyTier,
      frequencyRank,
      tags: parseTags(readCell(row, cTags)),
      textbookSlug,
      lessonNo,
      sortOrder,
      isFree,
      isActive,
    });
  });

  return entries;
}

function parseGrammarRows(
  rows: readonly (readonly string[])[],
  source: string,
  fallbackLevel: Level | null,
  errors: string[],
): GrammarEntry[] {
  if (rows.length < 2) return [];
  const [header, ...body] = rows;
  const cId = findColumn(header, ["id", "编号", "语法编号"]);
  const cLevel = findColumn(header, ["level", "级别"]);
  const cPattern = findColumn(header, ["pattern", "语法", "语法点", "句型", "文法"]);
  const cReading = findColumn(header, ["reading", "读音", "假名"]);
  const cConnection = findColumn(header, ["connection", "接续", "接续方式", "接続"]);
  const cMeaningEn = findColumn(header, ["meaning_en", "英文释义", "释义(英文)"]);
  const cMeaningJa = findColumn(header, ["meaning_ja", "日语释义", "释义(日语)"]);
  const cMeaningZh = findColumn(header, ["meaning_zh", "中文释义", "释义(中文)", "释义"]);
  const cMeaningVi = findColumn(header, ["meaning_vi", "越南语释义", "释义(越南语)"]);
  const cUsageEn = findColumn(header, ["usage_en", "英文语境", "使用语境(英文)"]);
  const cUsageJa = findColumn(header, ["usage_ja", "日语语境", "使用语境(日语)"]);
  const cUsageZh = findColumn(header, ["usage_zh", "使用语境", "中文语境", "使用语境(中文)", "详解"]);
  const cUsageVi = findColumn(header, ["usage_vi", "越南语语境", "使用语境(越南语)"]);
  const cExJa = findColumn(header, ["example_ja", "例句", "日语例句"]);
  const cExEn = findColumn(header, ["example_en", "例句英文", "例句翻译(英文)"]);
  const cExZh = findColumn(header, ["example_zh", "例句中文", "例句翻译", "例句翻译(中文)"]);
  const cExVi = findColumn(header, ["example_vi", "例句越南语", "例句翻译(越南语)"]);
  const cFreq = findColumn(header, ["frequency_tier", "频率", "频次"]);
  const cTags = findColumn(header, ["tags", "标签"]);
  const cTextbook = findColumn(header, ["textbook_slug", "教材", "教材代号"]);
  const cLesson = findColumn(header, ["lesson_no", "课次", "第几课"]);
  const cSort = findColumn(header, ["sort_order", "排序"]);
  const cFree = findColumn(header, ["is_free", "免费"]);
  const cActive = findColumn(header, ["is_active", "启用", "状态"]);

  const entries: GrammarEntry[] = [];
  const seen = new Set<string>();

  body.forEach((row, index) => {
    const line = index + 2;
    const id = readCell(row, cId).toUpperCase();
    if (!id) return;
    const idMatch = GRAMMAR_ID_RE.exec(id);
    if (!idMatch) {
      errors.push(`${source}:${line}: grammar id "${id}" must match N[1-5]-GRAM-NNNN`);
      return;
    }
    if (seen.has(id)) {
      errors.push(`${source}:${line}: duplicate grammar id "${id}"`);
      return;
    }
    seen.add(id);

    const idLevel = parseLevel(`n${idMatch[1]}`)!;
    const rawLevel = readCell(row, cLevel);
    const level = rawLevel ? parseLevel(rawLevel.toLowerCase()) : fallbackLevel ?? idLevel;
    if (!level || level !== idLevel) {
      errors.push(`${source}:${line}: grammar "${id}" level mismatch`);
      return;
    }

    const pattern = readCell(row, cPattern);
    if (!pattern) {
      errors.push(`${source}:${line}: grammar "${id}" is missing pattern`);
      return;
    }

    const meaning = buildLocalized({
      en: readCell(row, cMeaningEn),
      ja: readCell(row, cMeaningJa),
      zh: readCell(row, cMeaningZh),
      vi: readCell(row, cMeaningVi),
    });
    if (!meaning.en || !meaning.zh || !meaning.vi) {
      errors.push(`${source}:${line}: grammar "${id}" requires meaning_en, meaning_zh and meaning_vi`);
      return;
    }

    const usageNotes = buildLocalized({
      en: readCell(row, cUsageEn),
      ja: readCell(row, cUsageJa),
      zh: readCell(row, cUsageZh),
      vi: readCell(row, cUsageVi),
    });

    const examples = parseExamples(
      readCell(row, cExJa),
      readCell(row, cExEn),
      readCell(row, cExZh),
      readCell(row, cExVi),
    );

    const frequencyTier = parseFrequencyTier(readCell(row, cFreq));
    if (!frequencyTier) {
      errors.push(`${source}:${line}: invalid frequency_tier (use high, medium, or low)`);
      return;
    }

    const textbookSlugRaw = readCell(row, cTextbook).toLowerCase();
    const textbookSlug = textbookSlugRaw || null;
    if (textbookSlug && !TEXTBOOK_SLUG_RE.test(textbookSlug)) {
      errors.push(`${source}:${line}: invalid textbook_slug "${textbookSlug}"`);
      return;
    }

    const lessonNo = parseOptionalInt(readCell(row, cLesson));
    if (lessonNo !== null && (Number.isNaN(lessonNo) || lessonNo < 1 || lessonNo > 200)) {
      errors.push(`${source}:${line}: lesson_no must be between 1 and 200`);
      return;
    }

    const sortOrder = parseOptionalInt(readCell(row, cSort)) ?? index + 1;
    if (Number.isNaN(sortOrder)) {
      errors.push(`${source}:${line}: sort_order must be an integer`);
      return;
    }

    const isFree = parseBool(readCell(row, cFree), false);
    const isActive = parseBool(readCell(row, cActive), true);
    if (isFree === null || isActive === null) {
      errors.push(`${source}:${line}: invalid is_free or is_active flag`);
      return;
    }

    entries.push({
      id,
      exam: "jlpt",
      level,
      pattern,
      reading: readCell(row, cReading),
      connection: readCell(row, cConnection),
      meaning,
      usageNotes,
      examples,
      frequencyTier,
      tags: parseTags(readCell(row, cTags)),
      textbookSlug,
      lessonNo,
      sortOrder,
      isFree,
      isActive,
    });
  });

  return entries;
}

export function validateStudySheets(
  sheets: readonly WorkbookSheet[],
  fallbackLevel: Level | null,
): StudyValidationResult {
  const errors: string[] = [];
  const textbooks: TextbookEntry[] = [];
  const vocab: VocabEntry[] = [];
  const grammar: GrammarEntry[] = [];

  for (const sheet of sheets) {
    const key = sheet.name.trim().toLowerCase();
    const header = sheet.rows[0] ?? [];
    if (TEXTBOOK_SHEET_NAMES.has(key) || findColumn(header, ["slug", "教材代号"]) >= 0) {
      textbooks.push(...parseTextbooksRows(sheet.rows, sheet.name, errors));
    } else if (VOCAB_SHEET_NAMES.has(key) || findColumn(header, ["word", "单词", "词汇"]) >= 0) {
      vocab.push(...parseVocabRows(sheet.rows, sheet.name, fallbackLevel, errors));
    } else if (GRAMMAR_SHEET_NAMES.has(key) || findColumn(header, ["pattern", "语法点", "句型"]) >= 0) {
      grammar.push(...parseGrammarRows(sheet.rows, sheet.name, fallbackLevel, errors));
    }
  }

  if (textbooks.length === 0 && vocab.length === 0 && grammar.length === 0 && errors.length === 0) {
    errors.push("未找到有效的词汇、语法或教材数据行（请确认工作表名称为 词汇 / 语法 / 教材 或包含对应表头）");
  }

  return { bundle: { textbooks, vocab, grammar }, errors };
}

export function validateStudyCsvFiles(
  files: readonly { name: string; text: string }[],
  fallbackLevel: Level | null,
): StudyValidationResult {
  const sheets: WorkbookSheet[] = [];
  for (const file of files) {
    const base = file.name.replace(/^.*\//, "").replace(/\.csv$/i, "");
    const parsed = parseCsv(file.text);
    const rows = parsed.ok ? parsed.rows : [];
    sheets.push({ name: base, rows });
  }
  return validateStudySheets(sheets, fallbackLevel);
}

export function planStudyImport(bundle: StudyBundle): StudyImportStep[] {
  const steps: StudyImportStep[] = [];
  if (bundle.textbooks.length > 0) {
    steps.push({
      table: "textbooks",
      onConflict: "slug",
      rows: bundle.textbooks.map((item) => ({
        slug: item.slug,
        exam: item.exam,
        level_range: item.levelRange,
        title: item.title,
        description: item.description,
        lesson_count: item.lessonCount,
        sort_order: item.sortOrder,
        is_active: item.isActive,
      })),
    });
  }
  if (bundle.vocab.length > 0) {
    steps.push({
      table: "vocab_entries",
      onConflict: "id",
      rows: bundle.vocab.map((item) => ({
        id: item.id,
        exam: item.exam,
        level: item.level,
        word: item.word,
        reading: item.reading,
        pitch_accent: item.pitchAccent,
        part_of_speech: item.partOfSpeech,
        meaning: item.meaning,
        usage_notes: item.usageNotes,
        examples: item.examples,
        audio_id: item.audioId,
        frequency_tier: item.frequencyTier,
        frequency_rank: item.frequencyRank,
        tags: item.tags,
        textbook_slug: item.textbookSlug,
        lesson_no: item.lessonNo,
        sort_order: item.sortOrder,
        is_free: item.isFree,
        is_active: item.isActive,
      })),
    });
  }
  if (bundle.grammar.length > 0) {
    steps.push({
      table: "grammar_entries",
      onConflict: "id",
      rows: bundle.grammar.map((item) => ({
        id: item.id,
        exam: item.exam,
        level: item.level,
        pattern: item.pattern,
        reading: item.reading,
        connection: item.connection,
        meaning: item.meaning,
        usage_notes: item.usageNotes,
        examples: item.examples,
        frequency_tier: item.frequencyTier,
        tags: item.tags,
        textbook_slug: item.textbookSlug,
        lesson_no: item.lessonNo,
        sort_order: item.sortOrder,
        is_free: item.isFree,
        is_active: item.isActive,
      })),
    });
  }
  return steps;
}
