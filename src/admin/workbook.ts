import { parseLevel, parseSection, type Level, type Section } from "../domain/jlpt.ts";
import type { ContentSnapshot } from "../content/model.ts";
import { QUESTION_TYPES, parseQuestionType, type QuestionType } from "../content/questionTypes.ts";
import type { WorkbookSheet } from "../content/xlsx.ts";

export type WorkbookConversionResult =
  | { ok: true; snapshot: ContentSnapshot; summary: { questions: number; passages: number; mocks: number } }
  | { ok: false; error: string };

const QUESTION_SHEET_NAMES = new Set(["题目", "questions", "question"]);
const PASSAGE_SHEET_NAMES = new Set(["文章", "passages", "passage"]);
const MOCK_SHEET_NAMES = new Set(["模拟考试", "mocks", "mock"]);

function normalizeTypeLabel(value: string): string {
  return value.trim().replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
}

const QUESTION_TYPE_BY_LABEL = new Map<string, QuestionType>([
  ...Object.entries(QUESTION_TYPES).map(([code, def]) => [normalizeTypeLabel(def.name), code as QuestionType] as const),
  ["統合理解(読解)", "integrated_reading"],
  ["統合理解(聴解)", "integrated_listening"],
]);

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function toCsv(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function findColumn(headers: readonly string[], aliases: readonly string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const idx = normalized.indexOf(normalizeHeader(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

function readCell(row: readonly string[], index: number): string {
  return index >= 0 && index < row.length ? row[index].trim() : "";
}

function stripAssetExtension(value: string): string {
  return value.replace(/\.(mp3|wav|m4a|png|jpg|jpeg|webp)$/i, "");
}

function parseBoolFlag(raw: string, fallback: boolean): string {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return fallback ? "true" : "false";
  if (["true", "1", "yes", "y", "是", "免费", "启用"].includes(normalized)) return "true";
  if (["false", "0", "no", "n", "否", "付费", "停用"].includes(normalized)) return "false";
  return normalized;
}

function resolveQuestionType(raw: string): QuestionType | null {
  const direct = parseQuestionType(raw.trim());
  if (direct) return direct;
  return QUESTION_TYPE_BY_LABEL.get(normalizeTypeLabel(raw)) ?? null;
}

function inferLevel(rawLevel: string, id: string, fallback: Level | null): Level | null {
  const fromCell = parseLevel(rawLevel.trim().toLowerCase());
  if (fromCell) return fromCell;
  const fromId = /^N([1-5])-/i.exec(id.trim());
  if (fromId) return parseLevel(`n${fromId[1]}`);
  return fallback;
}

function inferSection(id: string, type: QuestionType | null): Section | null {
  if (type) return parseSection(QUESTION_TYPES[type].section);
  const match = /^N[1-5]-(VOC|GRA|REA|LIS)-/i.exec(id.trim());
  return match ? parseSection(match[1].toUpperCase()) : null;
}

function normalizeMockId(raw: string, level: Level): string {
  const trimmed = raw.trim().toLowerCase();
  if (/^n[1-5]-[0-9]{2}$/.test(trimmed)) return trimmed;
  if (/^[0-9]+$/.test(trimmed)) return `${level}-${trimmed.padStart(2, "0")}`;
  return trimmed;
}

function looksLikeQuestionSheet(sheet: WorkbookSheet): boolean {
  const header = sheet.rows[0];
  if (!header) return false;
  const hasStem = findColumn(header, ["stem", "题干"]) >= 0;
  const hasAnswerOrChoice = findColumn(header, ["answer", "答案", "choice_1", "选项1"]) >= 0;
  return hasStem && hasAnswerOrChoice;
}

export function convertWorkbookToSnapshot(
  sheets: readonly WorkbookSheet[],
  fallbackLevel: Level | null,
): WorkbookConversionResult {
  const passageSheet = sheets.find((sheet) => PASSAGE_SHEET_NAMES.has(sheet.name.trim().toLowerCase()));
  const mockSheet = sheets.find((sheet) => MOCK_SHEET_NAMES.has(sheet.name.trim().toLowerCase()));
  const questionSheet =
    sheets.find((sheet) => QUESTION_SHEET_NAMES.has(sheet.name.trim().toLowerCase())) ??
    sheets.find((sheet) => sheet !== passageSheet && sheet !== mockSheet && looksLikeQuestionSheet(sheet));

  if (!questionSheet && !passageSheet && !mockSheet) {
    const names = sheets.map((sheet) => sheet.name).join("、") || "(空)";
    return {
      ok: false,
      error: `未找到有效工作表（当前工作表：${names}；需要「题目 / 文章 / 模拟考试」或含「题干 + 答案」列的表头）`,
    };
  }

  const questionBuckets = new Map<string, string[][]>();
  const passageBuckets = new Map<Level, string[][]>();
  const mockBuckets = new Map<Level, string[][]>();
  const groupOrderCounters = new Map<string, number>();

  let questionCount = 0;
  let passageCount = 0;
  let mockCount = 0;

  if (passageSheet && passageSheet.rows.length > 1) {
    const [header, ...body] = passageSheet.rows;
    const cId = findColumn(header, ["id", "文章编号", "编号"]);
    const cLevel = findColumn(header, ["level", "级别"]);
    const cBody = findColumn(header, ["body", "正文", "文章正文"]);
    const cAudio = findColumn(header, ["audio_id", "音频文件名", "音频id"]);
    const cImage = findColumn(header, ["image_id", "图片文件名", "配图id"]);
    const cTranscript = findColumn(header, ["transcript", "听力原文"]);
    const cActive = findColumn(header, ["is_active", "启用", "状态"]);

    for (const row of body) {
      const id = readCell(row, cId);
      if (!id) continue;
      const level = inferLevel(readCell(row, cLevel), id, fallbackLevel);
      if (!level) return { ok: false, error: `文章行 ${id} 缺少级别，请在表单选择默认级别或填写「级别」列` };
      const bucket = passageBuckets.get(level) ?? [];
      bucket.push([
        id,
        readCell(row, cBody),
        stripAssetExtension(readCell(row, cAudio)),
        stripAssetExtension(readCell(row, cImage)),
        parseBoolFlag(readCell(row, cActive), true),
        readCell(row, cTranscript),
      ]);
      passageBuckets.set(level, bucket);
      passageCount += 1;
    }
  }

  if (questionSheet && questionSheet.rows.length > 1) {
    const [header, ...body] = questionSheet.rows;
    const cId = findColumn(header, ["id", "编号", "题目编号"]);
    const cLevel = findColumn(header, ["level", "级别"]);
    const cType = findColumn(header, ["question_type", "题型"]);
    const cGroupId = findColumn(header, ["group_id", "文章编号", "组编号"]);
    const cGroupOrder = findColumn(header, ["group_order", "组内顺序"]);
    const cStem = findColumn(header, ["stem", "题干"]);
    const c1 = findColumn(header, ["choice_1", "选项1"]);
    const c2 = findColumn(header, ["choice_2", "选项2"]);
    const c3 = findColumn(header, ["choice_3", "选项3"]);
    const c4 = findColumn(header, ["choice_4", "选项4"]);
    const cAnswer = findColumn(header, ["answer", "答案"]);
    const cExpEn = findColumn(header, ["explanation_en", "解析（英文）", "解析(英文)", "英文解析"]);
    const cExpJa = findColumn(header, ["explanation_ja", "解析（日语）", "解析(日语)", "日语解析"]);
    const cExpZh = findColumn(header, ["explanation_zh", "解析（中文）", "解析(中文)", "中文解析"]);
    const cExpVi = findColumn(header, ["explanation_vi", "解析（越南语）", "解析(越南语)", "越南语解析"]);
    const cAudio = findColumn(header, ["audio_id", "音频文件名", "音频id"]);
    const cImage = findColumn(header, ["image_id", "图片文件名", "配图id"]);
    const cFree = findColumn(header, ["is_free", "免费"]);
    const cActive = findColumn(header, ["is_active", "启用", "状态"]);
    const cTags = findColumn(header, ["tags", "标签", "归类", "分类"]);

    for (const row of body) {
      const id = readCell(row, cId);
      if (!id) continue;
      const level = inferLevel(readCell(row, cLevel), id, fallbackLevel);
      if (!level) return { ok: false, error: `题目行 ${id} 缺少级别，请在表单选择默认级别或填写「级别」列` };
      const rawType = readCell(row, cType);
      const mappedType = resolveQuestionType(rawType);
      const section = inferSection(id, mappedType);
      if (!section) {
        return {
          ok: false,
          error: `题目行 ${id} 无法识别题型「${rawType || "(空)"}」或科目（请使用标准题型代码或标准编号如 N2-VOC-0001）`,
        };
      }

      const groupId = readCell(row, cGroupId);
      let groupOrder = readCell(row, cGroupOrder);
      if (groupId && !groupOrder) {
        const nextOrder = (groupOrderCounters.get(groupId) ?? 0) + 1;
        groupOrderCounters.set(groupId, nextOrder);
        groupOrder = String(nextOrder);
      }

      const key = `content/jlpt/${level}/${section.toLowerCase()}.csv`;
      const bucket = questionBuckets.get(key) ?? [];
      bucket.push([
        id,
        mappedType ?? rawType,
        groupId,
        groupOrder,
        readCell(row, cStem),
        readCell(row, c1),
        readCell(row, c2),
        readCell(row, c3),
        readCell(row, c4),
        readCell(row, cAnswer),
        readCell(row, cExpEn),
        readCell(row, cExpJa),
        readCell(row, cExpZh),
        readCell(row, cExpVi),
        stripAssetExtension(readCell(row, cAudio)),
        stripAssetExtension(readCell(row, cImage)),
        parseBoolFlag(readCell(row, cFree), false),
        parseBoolFlag(readCell(row, cActive), true),
        readCell(row, cTags),
      ]);
      questionBuckets.set(key, bucket);
      questionCount += 1;
    }
  }

  if (mockSheet && mockSheet.rows.length > 1) {
    const [header, ...body] = mockSheet.rows;
    const cMockId = findColumn(header, ["mock_id", "第几套", "套卷编号"]);
    const cPosition = findColumn(header, ["position", "题序", "顺序"]);
    const cQuestionId = findColumn(header, ["question_id", "题目编号", "编号"]);
    const cLevel = findColumn(header, ["level", "级别"]);

    for (const row of body) {
      const questionId = readCell(row, cQuestionId);
      const rawMockId = readCell(row, cMockId);
      if (!questionId && !rawMockId) continue;
      const level = inferLevel(readCell(row, cLevel), questionId, fallbackLevel);
      if (!level) return { ok: false, error: `模拟考试行 ${questionId || rawMockId} 缺少级别` };
      const bucket = mockBuckets.get(level) ?? [];
      bucket.push([normalizeMockId(rawMockId, level), readCell(row, cPosition), questionId]);
      mockBuckets.set(level, bucket);
      mockCount += 1;
    }
  }

  const snapshot = new Map<string, string>();
  const questionHeaders = [
    "id",
    "question_type",
    "group_id",
    "group_order",
    "stem",
    "choice_1",
    "choice_2",
    "choice_3",
    "choice_4",
    "answer",
    "explanation_en",
    "explanation_ja",
    "explanation_zh",
    "explanation_vi",
    "audio_id",
    "image_id",
    "is_free",
    "is_active",
    "tags",
  ];
  for (const [file, rows] of questionBuckets) {
    snapshot.set(file, toCsv(questionHeaders, rows));
  }
  for (const [level, rows] of passageBuckets) {
    snapshot.set(
      `content/jlpt/${level}/passages.csv`,
      toCsv(["id", "body", "audio_id", "image_id", "is_active", "transcript"], rows),
    );
  }
  for (const [level, rows] of mockBuckets) {
    snapshot.set(`content/jlpt/${level}/mocks.csv`, toCsv(["mock_id", "position", "question_id"], rows));
  }

  if (snapshot.size === 0) return { ok: false, error: "工作表中没有可导入的数据行" };
  return { ok: true, snapshot, summary: { questions: questionCount, passages: passageCount, mocks: mockCount } };
}
