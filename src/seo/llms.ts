import { getTranslations } from "next-intl/server";
import { EXAM_SCORING, type GuideExam } from "@/domain/examScoring";
import { EXAM_IDS, EXAMS, type ExamId } from "@/domain/exams";
import { SCORING_SOURCE } from "@/domain/jlptScore";
import { LANGUAGE_CODES, LANGUAGES } from "@/i18n/languages";
import { examHomeHref, examScoringHref } from "@/practice/examContext";
import { formatCheckedOn } from "./examScoringFaq";
import { scoringFaq } from "./jlptFaq";
import { scoringCellText } from "./scoringCellText";
import { SITE_NAME, absoluteUrl } from "./site";

const locale = "en";

const OFFICIAL_NAMES: Record<ExamId, string> = {
  jlpt: "Japanese-Language Proficiency Test (日本語能力試験), levels N5 to N1",
  toeic: "TOEIC Listening & Reading Test",
  itpassport: "IT Passport Examination (ITパスポート試験), a Japanese national IT exam",
  eiken: "EIKEN Test in Practical English Proficiency (実用英語技能検定)",
};

async function scoringLines(exam: ExamId): Promise<string[]> {
  if (exam === "jlpt") {
    const [t, [, , marks]] = await Promise.all([getTranslations({ locale, namespace: "scoring" }), scoringFaq(locale)]);
    return [`- Scoring: ${t("ruleScale")} ${t("ruleBoth")} ${marks.answer}`];
  }
  const t = await getTranslations({ locale, namespace: "examScoring" });
  const { facts, tables } = EXAM_SCORING[exam];
  return [
    `- Scoring: ${t(`${exam}.question`, facts)} ${t(`${exam}.answer`, facts)}`,
    ...tables.map(({ key, columns, rows }) => {
      const cells = rows.map(({ label, cells: values }) => {
        const name = typeof label === "string" ? t(`labels.${label}`) : label.officialName;
        return `${name}: ${values.map((cell, index) => `${t(`columns.${columns[index + 1]}`)} ${scoringCellText(t, cell)}`).join(", ")}`;
      });
      return `- ${t(`tables.${key}`)}: ${cells.join("; ")}`;
    }),
  ];
}

async function accessSummary(exam: ExamId): Promise<string> {
  if (EXAMS[exam].status !== "live") return "Not open yet. The question bank is being prepared and there is no opening date.";
  if (exam === "jlpt") {
    const t = await getTranslations({ locale, namespace: "pricing.passes.jlpt" });
    return `${t("description")} Also free: ${t("freeItem3")}; ${t("freeItem4")}.`;
  }
  if (exam === "toeic") {
    const t = await getTranslations({ locale, namespace: "toeic" });
    return `${t("freeLaunch")} Exam mode needs a free account and has no limit on attempts.`;
  }
  return EXAMS[exam].pricing === "free" ? "Currently free." : "Some practice is free and a pass unlocks the rest.";
}

function officialSources(exam: ExamId): string[] {
  if (exam === "jlpt") return [`[${SCORING_SOURCE.title}](${SCORING_SOURCE.url})`];
  const { sources, checkedOn } = EXAM_SCORING[exam satisfies GuideExam];
  return [
    ...sources.map(({ title, url }) => `[${title}](${url})`),
    `checked on ${formatCheckedOn(locale, checkedOn)}`,
  ];
}

function pageLinks(label: string, path: string): string {
  const links = LANGUAGE_CODES.map((code) => `[${LANGUAGES[code].nativeName}](${absoluteUrl(code, path)})`);
  return `- ${label}: ${links.join(", ")}`;
}

async function examSection(exam: ExamId): Promise<string> {
  const t = await getTranslations({ locale, namespace: "play.exams" });
  const isOpen = EXAMS[exam].status === "live";
  return [
    `## ${t(exam)} (${isOpen ? "open" : "not open yet"})`,
    "",
    `- Exam: ${OFFICIAL_NAMES[exam]}`,
    `- Access: ${await accessSummary(exam)}`,
    ...(await scoringLines(exam)),
    `- Official source: ${officialSources(exam).join(", ")}`,
    ...(isOpen ? [pageLinks("Practice", examHomeHref(exam))] : []),
    pageLinks("Scoring guide", examScoringHref(exam)),
  ].join("\n");
}

export async function llmsText(): Promise<string> {
  const seo = await getTranslations({ locale, namespace: "seo.home" });
  const languages = LANGUAGE_CODES.map((code) => LANGUAGES[code].nativeName).join(", ");
  const sections = await Promise.all(EXAM_IDS.map(examSection));
  const about = [
    `# ${SITE_NAME}`,
    "",
    `> ${seo("description")}`,
    "",
    "gokaku.me is an independent exam practice site with original questions. It is not affiliated with or endorsed by any test organization.",
    "",
    `- Languages of the interface and explanations: ${languages}`,
    "- Scores: JLPT mock exam scores are estimates, and TOEIC results show the share of correct answers. Neither is an official score.",
    pageLinks("Home", "/"),
  ].join("\n");
  const more = [
    "## More pages",
    "",
    pageLinks("JLPT exam dates", "/jlpt/schedule"),
    pageLinks("Pricing", "/pricing"),
    pageLinks("Terms", "/terms"),
    pageLinks("Privacy", "/privacy"),
  ].join("\n");
  return `${[about, ...sections, more].join("\n\n")}\n`;
}
