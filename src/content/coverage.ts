import type { ExamId } from "../domain/exams.ts";
import { LANGUAGE_CODES } from "../i18n/languages.ts";
import type { Question } from "./model.ts";

export type TypeCoverage = {
  questionType: string;
  active: number;
  inactive: number;
  free: number;
  allExplanations: number;
  zhViExplanations: number;
  allOptionNotes: number;
  evidence: number;
  tagged: number;
};

export type SectionCoverage = {
  section: string;
  active: number;
  inactive: number;
  free: number;
  allExplanations: number;
  zhViExplanations: number;
  allOptionNotes: number;
  evidence: number;
  tagged: number;
  types: TypeCoverage[];
};

export type ContentCoverage = {
  exam: ExamId;
  level: string;
  active: number;
  inactive: number;
  free: number;
  allExplanations: number;
  zhViExplanations: number;
  allOptionNotes: number;
  evidence: number;
  tagged: number;
  sections: SectionCoverage[];
  topTags: { tag: string; count: number }[];
};

function hasAllExplanations(question: Question): boolean {
  return LANGUAGE_CODES.every((code) => Boolean(question.explanations[code]?.trim()));
}

function hasZhViExplanations(question: Question): boolean {
  return Boolean(question.explanations.zh?.trim()) && Boolean(question.explanations.vi?.trim());
}

function hasAllOptionNotes(question: Question): boolean {
  const wrongCount = question.choices.length - 1;
  return LANGUAGE_CODES.every((code) => {
    const notes = question.optionNotes[code];
    if (!notes) return false;
    let covered = 0;
    for (let choice = 1; choice <= question.choices.length; choice += 1) {
      if (choice === question.answer) continue;
      if (notes[String(choice)]?.trim()) covered += 1;
    }
    return covered === wrongCount;
  });
}

function emptyType(questionType: string): TypeCoverage {
  return {
    questionType,
    active: 0,
    inactive: 0,
    free: 0,
    allExplanations: 0,
    zhViExplanations: 0,
    allOptionNotes: 0,
    evidence: 0,
    tagged: 0,
  };
}

function emptySection(section: string): SectionCoverage {
  return {
    section,
    active: 0,
    inactive: 0,
    free: 0,
    allExplanations: 0,
    zhViExplanations: 0,
    allOptionNotes: 0,
    evidence: 0,
    tagged: 0,
    types: [],
  };
}

function addActiveMetrics(target: Omit<TypeCoverage, "questionType">, question: Question): void {
  target.active += 1;
  if (question.isFree) target.free += 1;
  if (hasAllExplanations(question)) target.allExplanations += 1;
  if (hasZhViExplanations(question)) target.zhViExplanations += 1;
  if (hasAllOptionNotes(question)) target.allOptionNotes += 1;
  if (question.evidence.length > 0) target.evidence += 1;
  if (question.tags.length > 0) target.tagged += 1;
}

export function buildContentCoverage(
  questions: readonly Question[],
  scope: { exam: ExamId; level: string },
): ContentCoverage {
  const scoped = questions.filter((item) => item.exam === scope.exam && item.level === scope.level);
  const sectionMap = new Map<string, SectionCoverage>();
  const typeMaps = new Map<string, Map<string, TypeCoverage>>();
  const tagCounts = new Map<string, number>();

  const totals = emptyType("total");

  for (const question of scoped) {
    let section = sectionMap.get(question.section);
    if (!section) {
      section = emptySection(question.section);
      sectionMap.set(question.section, section);
    }
    let types = typeMaps.get(question.section);
    if (!types) {
      types = new Map<string, TypeCoverage>();
      typeMaps.set(question.section, types);
    }
    let typeRow = types.get(question.questionType);
    if (!typeRow) {
      typeRow = emptyType(question.questionType);
      types.set(question.questionType, typeRow);
    }

    if (!question.isActive) {
      totals.inactive += 1;
      section.inactive += 1;
      typeRow.inactive += 1;
      continue;
    }

    addActiveMetrics(totals, question);
    addActiveMetrics(section, question);
    addActiveMetrics(typeRow, question);

    for (const tag of question.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const sections = [...sectionMap.values()].map((section) => ({
    ...section,
    types: [...(typeMaps.get(section.section)?.values() ?? [])],
  }));

  const topTags = [...tagCounts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 20);

  return {
    exam: scope.exam,
    level: scope.level,
    active: totals.active,
    inactive: totals.inactive,
    free: totals.free,
    allExplanations: totals.allExplanations,
    zhViExplanations: totals.zhViExplanations,
    allOptionNotes: totals.allOptionNotes,
    evidence: totals.evidence,
    tagged: totals.tagged,
    sections,
    topTags,
  };
}

export function formatCoverageMarkdown(report: ContentCoverage): string {
  const lines = [
    `# ${report.exam.toUpperCase()} ${report.level.toUpperCase()} 题库覆盖报告`,
    "",
    `启用题：${report.active}（停用 ${report.inactive}，免费 ${report.free}）｜四语解析：${report.allExplanations}/${report.active}｜中越解析：${report.zhViExplanations}/${report.active}｜四语错项说明：${report.allOptionNotes}/${report.active}｜原文依据：${report.evidence}/${report.active}｜有标签：${report.tagged}/${report.active}`,
    "",
    "## 按科目",
    "",
    "| 科目 | 启用 | 停用 | 免费 | 四语解析 | 中越解析 | 四语错项说明 | 原文依据 | 有标签 |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...report.sections.map(
      (section) =>
        `| ${section.section} | ${section.active} | ${section.inactive} | ${section.free} | ${section.allExplanations} | ${section.zhViExplanations} | ${section.allOptionNotes} | ${section.evidence} | ${section.tagged} |`,
    ),
    "",
    "## 按题型",
    "",
    "| 科目 | 题型 | 启用 | 停用 | 四语解析 | 四语错项说明 | 原文依据 | 有标签 |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...report.sections.flatMap((section) =>
      section.types.map(
        (type) =>
          `| ${section.section} | ${type.questionType} | ${type.active} | ${type.inactive} | ${type.allExplanations} | ${type.allOptionNotes} | ${type.evidence} | ${type.tagged} |`,
      ),
    ),
  ];

  if (report.topTags.length > 0) {
    lines.push(
      "",
      "## 高频标签（前 20）",
      "",
      "| 标签 | 题数 |",
      "| --- | ---: |",
      ...report.topTags.map((entry) => `| ${entry.tag} | ${entry.count} |`),
    );
  }

  return `${lines.join("\n")}\n`;
}
