import { isFreeMock } from "../domain/mockAccess.ts";
import { AUDIT_CATEGORIES, AUDIT_CHECKS, AUDIT_CHECK_IDS, type AuditCategory, type AuditCheck, type AuditReport } from "./audit.ts";

export const CATEGORY_LABELS: Readonly<Record<AuditCategory, string>> = {
  technical: "技术错误",
  missing_material: "缺素材",
  needs_verification: "待核实",
  teaching_risk: "教学风险",
};

export const CHECK_LABELS: Readonly<Record<AuditCheck, string>> = {
  group_unavailable: "题组 passage 缺失或已停用",
  listening_no_audio_source: "听力题没有音频来源",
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

function table(headers: readonly string[], rows: readonly (readonly (string | number)[])[]): string[] {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ];
}

export function auditSummaryMarkdown(report: AuditReport, generatedFrom: string): string {
  const levels = [...new Set(report.items.map((item) => `${item.exam}/${item.level}`))].sort();
  const countBy = (check: AuditCheck, level: string) =>
    new Set(report.items.filter((item) => item.check === check && `${item.exam}/${item.level}` === level).map((item) => item.id)).size;
  const inFreeMock = (check: AuditCheck) =>
    new Set(report.items.filter((item) => item.check === check && item.mocks.some(isFreeMock)).map((item) => item.id)).size;
  const lines = [
    "# 题库质量审计",
    "",
    `来源：${generatedFrom}。只读本地 CSV，不连接数据库或 R2。自动检查只给出待审线索，结论须人工复核。`,
    "",
    "## 范围",
    "",
    `审计 ${report.scope.audited} 道（已上线考试且 is_active = true）。排除 ${report.scope.inactiveExcluded} 道停用题、${report.scope.comingSoonExcluded} 道未上线考试的题。`,
    "",
    ...table(
      ["考试/级别", "状态", "启用", "停用"],
      report.scope.byLevel.map((count) => [`${count.exam}/${count.level}`, count.status, count.active, count.inactive]),
    ),
    "",
    "## 分类汇总",
    "",
    `涉及 ${report.flaggedQuestions} 道题（一题可命中多项）。`,
    "",
    ...table(
      ["分类", "题数"],
      AUDIT_CATEGORIES.map((category) => [CATEGORY_LABELS[category], report.categoryQuestionCounts[category]]),
    ),
    "",
    ...table(
      ["检查", "分类", "说明", "条数", "其中在免费套", ...levels],
      AUDIT_CHECK_IDS.map((check) => [
        check,
        CATEGORY_LABELS[AUDIT_CHECKS[check]],
        CHECK_LABELS[check],
        report.checkCounts[check],
        inFreeMock(check),
        ...levels.map((level) => countBy(check, level)),
      ]),
    ),
    "",
    "## 模考与练习重合",
    "",
    "练习池为已上线考试中 is_active = true 的题；免费可练为 is_free = true。",
    "",
    ...table(
      ["模考", "免费套", "题数", "在练习池", "免费可练", "与其他套共用"],
      report.mockOverlap.map((mock) => [
        mock.mockId,
        mock.freeMock ? "是" : "否",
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
