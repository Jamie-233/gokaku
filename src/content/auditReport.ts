import { AUDIT_CATEGORIES, AUDIT_CHECKS, AUDIT_CHECK_IDS, isFreeAccessMock, type AuditCategory, type AuditCheck, type AuditItem, type AuditReport } from "./audit.ts";

export const CATEGORY_LABELS: Readonly<Record<AuditCategory, string>> = {
  technical: "技术错误",
  missing_material: "缺素材",
  needs_verification: "待核实",
  teaching_risk: "教学风险",
};

export const CHECK_LABELS: Readonly<Record<AuditCheck, string>> = {
  group_unavailable: "题组 passage 缺失或已停用",
  listening_no_audio_source: "听力题没有音频来源",
  mock_question_missing: "模考引用了不存在的题",
  mock_question_unavailable: "模考引用了停用的题",
  required_explanation_missing: "必填语言解析缺失",
  optional_explanation_missing: "选填语言解析缺失",
  listening_no_transcript: "听力组没有脚本（音频需手动上传）",
  photograph_no_image: "Part 1 没有图片",
  listening_manual_audio: "听力题单独引用无脚本音频",
  source_suspect: "来源疑点标签或场次引用",
  answer_only_translation: "部分语言解析只有答案模板",
  answer_only_explanation: "全部语言解析只有答案模板",
  duplicate_question: "题干、选项和材料完全重复",
  duplicate_stem: "题干相同（可疑重复）",
  duplicate_passage: "文章或听力脚本重复",
  question_in_multiple_mocks: "同一题出现在多套模考",
};

export const REPORT_FILES = ["summary.md", "summary.json", "items.csv", "mock-overlap.csv", "review-queue.csv"] as const;

export function unexpectedOutputEntries(entries: readonly string[]): string[] {
  const known: ReadonlySet<string> = new Set(REPORT_FILES);
  return entries.filter((entry) => !known.has(entry) && entry !== ".DS_Store").sort();
}

function escapeCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function toCsv(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  return `${[headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n")}\n`;
}

export function auditItemsCsv(report: AuditReport): string {
  return toCsv(
    ["id", "exam", "level", "section", "question_type", "file", "row", "is_free", "mocks", "category", "check", "detail"],
    report.items.map((item) => [
      item.id,
      item.exam,
      item.level,
      item.section,
      item.questionType,
      item.file,
      String(item.row),
      String(item.isFree),
      item.mocks.join(" "),
      item.category,
      item.check,
      item.detail,
    ]),
  );
}

export function mockMembershipCsv(report: AuditReport): string {
  return toCsv(
    ["mock_id", "position", "question_id", "in_practice_pool", "is_free"],
    report.mockMembership.map((entry) => [
      entry.mockId,
      String(entry.position),
      entry.questionId,
      String(entry.inPracticePool),
      String(entry.isFree),
    ]),
  );
}

const SOURCE_OR_TEMPLATE: ReadonlySet<AuditCheck> = new Set(["source_suspect", "answer_only_explanation"]);
const EXPLANATION_GAPS: ReadonlySet<AuditCheck> = new Set(["answer_only_translation", "optional_explanation_missing"]);

export const REVIEW_PRIORITIES = [
  "免费卷：待核来源或答案模板",
  "其他题：待核来源或答案模板",
  "技术错误",
  "缺解析",
  "缺素材",
  "其他教学风险",
] as const;

function checkPriority(check: AuditCheck, inFreeAccessMock: boolean): number {
  if (SOURCE_OR_TEMPLATE.has(check)) return inFreeAccessMock ? 1 : 2;
  if (AUDIT_CHECKS[check] === "technical") return 3;
  if (EXPLANATION_GAPS.has(check)) return 4;
  if (AUDIT_CHECKS[check] === "missing_material" || AUDIT_CHECKS[check] === "needs_verification") return 5;
  return 6;
}

export type ReviewQueueEntry = {
  priority: number;
  exam: string;
  level: string;
  id: string;
  categories: AuditCategory[];
  checks: AuditCheck[];
  mocks: string[];
  freeAccessMocks: string[];
};

export function reviewQueue(report: AuditReport): ReviewQueueEntry[] {
  const byId = new Map<string, AuditItem[]>();
  for (const item of report.items) byId.set(item.id, [...(byId.get(item.id) ?? []), item]);
  const entries = [...byId.values()].map((items): ReviewQueueEntry => {
    const mocks = [...new Set(items.flatMap((item) => item.mocks))].sort();
    const freeAccessMocks = mocks.filter(isFreeAccessMock);
    const checks = AUDIT_CHECK_IDS.filter((check) => items.some((item) => item.check === check));
    return {
      priority: Math.min(...checks.map((check) => checkPriority(check, freeAccessMocks.length > 0))),
      exam: items[0].exam,
      level: items[0].level,
      id: items[0].id,
      categories: AUDIT_CATEGORIES.filter((category) => checks.some((check) => AUDIT_CHECKS[check] === category)),
      checks,
      mocks,
      freeAccessMocks,
    };
  });
  return entries.sort(
    (a, b) =>
      a.priority - b.priority ||
      Number(b.freeAccessMocks.length > 0) - Number(a.freeAccessMocks.length > 0) ||
      a.exam.localeCompare(b.exam) ||
      a.level.localeCompare(b.level) ||
      a.id.localeCompare(b.id),
  );
}

export function reviewQueueCsv(report: AuditReport): string {
  return toCsv(
    ["priority", "priority_label", "exam", "level", "id", "categories", "checks", "mocks", "free_access_mocks"],
    reviewQueue(report).map((entry) => [
      String(entry.priority),
      REVIEW_PRIORITIES[entry.priority - 1],
      entry.exam,
      entry.level,
      entry.id,
      entry.categories.map((category) => CATEGORY_LABELS[category]).join(" "),
      entry.checks.join(" "),
      entry.mocks.join(" "),
      entry.freeAccessMocks.join(" "),
    ]),
  );
}

function table(headers: readonly string[], rows: readonly (readonly (string | number)[])[]): string[] {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ];
}

export function auditSummaryMarkdown(report: AuditReport, generatedFrom: string, validationErrors: readonly string[] = []): string {
  const levels = [...new Set(report.items.map((item) => `${item.exam}/${item.level}`))].sort();
  const idsWhere = (predicate: (item: AuditItem) => boolean) => new Set(report.items.filter(predicate).map((item) => item.id)).size;
  const queue = reviewQueue(report);
  const lines = [
    "# 题库质量审计",
    "",
    `来源：${generatedFrom}。只读本地 CSV，不连接数据库或 R2。自动检查只给出待审线索，结论须人工复核。`,
    "",
    "## 范围",
    "",
    `审计 ${report.scope.audited} 道（已上线考试且 is_active = true）。另有 ${report.scope.inactiveExcluded} 道停用题、${report.scope.comingSoonExcluded} 道未上线考试的题未审计，只计数。`,
    "",
    ...table(
      ["考试/级别", "状态", "启用", "停用"],
      report.scope.byLevel.map((count) => [`${count.exam}/${count.level}`, count.status, count.active, count.inactive]),
    ),
    "",
    "## 结构校验",
    "",
    validationErrors.length === 0
      ? "`validateContent()`（不含 R2 资源检查）没有报错。"
      : `\`validateContent()\`（不含 R2 资源检查）报告 ${validationErrors.length} 条错误，须先按 \`pnpm validate:content\` 修复：`,
    ...validationErrors.map((error) => `- ${error}`),
    "",
    "## 分类汇总",
    "",
    `涉及 ${report.flaggedQuestions} 道题（一题可命中多项，以下均按题号去重计数）。`,
    "",
    ...table(
      ["分类", "题数"],
      AUDIT_CATEGORIES.map((category) => [CATEGORY_LABELS[category], report.categoryQuestionCounts[category]]),
    ),
    "",
    "“其中在免费卷”指题目所在模考对未购买用户开放：收费考试的第 01 套，或免费考试的任意一套。",
    "",
    ...table(
      ["检查", "分类", "说明", "题数", "其中在免费卷", ...levels],
      AUDIT_CHECK_IDS.map((check) => [
        check,
        CATEGORY_LABELS[AUDIT_CHECKS[check]],
        CHECK_LABELS[check],
        report.checkCounts[check],
        idsWhere((item) => item.check === check && item.mocks.some(isFreeAccessMock)),
        ...levels.map((level) => idsWhere((item) => item.check === check && `${item.exam}/${item.level}` === level)),
      ]),
    ),
    "",
    "## 待审队列",
    "",
    "`review-queue.csv` 按题号合并去重，按以下顺序排列。",
    "",
    ...table(
      ["优先级", "说明", "题数"],
      REVIEW_PRIORITIES.map((label, index) => [index + 1, label, queue.filter((entry) => entry.priority === index + 1).length]),
    ),
    "",
    "## 模考与练习重合",
    "",
    "练习池为已上线考试中 is_active = true 的题；免费可练为 is_free = true。重合是现行练习与组卷方式的结果，只作参考，不计入待审清单。",
    "",
    ...table(
      ["模考", "首套", "免费考试", "题数", "在练习池", "免费可练", "与其他套共用"],
      report.mockOverlap.map((mock) => [
        mock.mockId,
        mock.firstSet ? "是" : "否",
        mock.freeExam ? "是" : "否",
        mock.questions,
        mock.inPracticePool,
        mock.freeInPractice,
        mock.sharedWithOtherMocks,
      ]),
    ),
    "",
  ];
  return lines.join("\n");
}
