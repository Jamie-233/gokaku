import type { ExamId } from "./exams.ts";
import { TOEIC_EXAM_STRUCTURE, TOEIC_FORMAT_SOURCE, TOEIC_PART_NUMBERS, TOEIC_PARTS } from "./toeic.ts";

export type GuideExam = Exclude<ExamId, "jlpt">;

export type ScoringLabel =
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  | "total"
  | "firstStage"
  | "strategy"
  | "management"
  | "technology"
  | "business"
  | "securityEthics"
  | "grade1"
  | "gradePre1"
  | "grade2"
  | "gradePre2Plus"
  | "gradePre2"
  | "grade3"
  | "grade4"
  | "grade5";

export type ScoringColumn =
  | "section"
  | "part"
  | "field"
  | "grade"
  | "questions"
  | "scored"
  | "time"
  | "score"
  | "minimum"
  | "firstStage"
  | "secondStage"
  | "reading"
  | "writing"
  | "listening";

export type ScoringTableKey =
  | "toeicSections"
  | "toeicParts"
  | "itpassportCurrent"
  | "itpassportNext"
  | "eikenPassMarks"
  | "eikenFormat";

export type ScoringCell =
  | { kind: "count"; value: number }
  | { kind: "aboutCount"; value: number }
  | { kind: "minutes"; value: number }
  | { kind: "aboutMinutes"; value: number }
  | { kind: "splitMinutes"; written: number; listening: number }
  | { kind: "range"; min: number; max: number }
  | { kind: "mark"; mark: number; max: number }
  | { kind: "none" };

export type ScoringTable = {
  key: ScoringTableKey;
  columns: readonly ScoringColumn[];
  rows: readonly { label: ScoringLabel | { officialName: string }; cells: readonly ScoringCell[] }[];
};

export type ScoringExampleRow = { label: ScoringLabel; min: number | null; scores: readonly [number, number] };

export type OfficialSource = { title: string; url: string };

export type ExamFaqKeyMap = {
  toeic: "1" | "2" | "3" | "4" | "5" | "6";
  itpassport: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
  eiken: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
};

export type ToeicOverviewFaqKey = "1" | "2";

export type ExamFaqSpec<K extends string = string> = { key: K; sources: readonly OfficialSource[] };

export type ExamScoring<K extends string = string> = {
  facts: Readonly<Record<string, number>>;
  example: readonly ScoringExampleRow[];
  tables: readonly ScoringTable[];
  sources: readonly [OfficialSource, ...OfficialSource[]];
  faq: readonly ExamFaqSpec<K>[];
  checkedOn: string;
};

const TOEIC_SECTION_SCORE = { min: 5, max: 495 } as const;

const TOEIC_PART_NAMES = {
  1: "Photographs",
  2: "Question-Response",
  3: "Conversations",
  4: "Talks",
  5: "Incomplete Sentences",
  6: "Text Completion",
  7: "Reading Comprehension",
} as const;

function toeicQuestions(section: "LIS" | "REA"): number {
  return TOEIC_PART_NUMBERS.reduce(
    (sum, part) => sum + (TOEIC_PARTS[part].section === section ? TOEIC_PARTS[part].officialCount : 0),
    0,
  );
}

const [TOEIC_LISTENING, TOEIC_READING] = TOEIC_EXAM_STRUCTURE;

const TOEIC_RESULTS_EN_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R Test Results",
  url: "https://www.iibc-global.org/english/toeic/test/lr/guide05.html",
};

const TOEIC_CERT_FORMAT_SOURCE: OfficialSource = {
  title: "IIBC: Official Score Certificate Format",
  url: "https://www.iibc-global.org/english/toeic/test/lr/guide05/guide05_01.html",
};

const TOEIC_FAQ_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R FAQ",
  url: "https://www.iibc-global.org/english/toeic/test/lr/faq.html",
};

const TOEIC_RESULTS_JP_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R テスト結果の確認",
  url: "https://www.iibc-global.org/toeic/test/lr/guide04.html",
};

const TOEIC_CEFR_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC Program Scores and CEFR",
  url: "https://www.iibc-global.org/toeic/official_data/toeic_cefr.html",
};

const TOEIC_ETS_FAQ_SOURCE: OfficialSource = {
  title: "ETS: TOEIC Test-Taker FAQ",
  url: "https://www.ets.org/toeic/about/faq/test-taker-related-faq.html",
};

const TOEIC_APPLICATION_JP_SOURCE: OfficialSource = {
  title: "IIBC: TOEIC L&R 受験申込ガイド",
  url: "https://www.iibc-global.org/toeic/test/lr/guide01.html",
};

export const TOEIC_OVERVIEW_FAQ: readonly ExamFaqSpec<ToeicOverviewFaqKey>[] = [
  { key: "1", sources: [TOEIC_ETS_FAQ_SOURCE] },
  { key: "2", sources: [TOEIC_APPLICATION_JP_SOURCE] },
];

const toeic: ExamScoring<ExamFaqKeyMap["toeic"]> = {
  facts: {
    questions: toeicQuestions("LIS") + toeicQuestions("REA"),
    listeningQuestions: toeicQuestions("LIS"),
    readingQuestions: toeicQuestions("REA"),
    listeningMinutes: TOEIC_LISTENING.minutes,
    readingMinutes: TOEIC_READING.minutes,
    sectionMin: TOEIC_SECTION_SCORE.min,
    sectionMax: TOEIC_SECTION_SCORE.max,
    totalMin: TOEIC_SECTION_SCORE.min * 2,
    totalMax: TOEIC_SECTION_SCORE.max * 2,
    step: 5,
    exampleTotal: 750,
  },
  example: [
    { label: "listening", min: null, scores: [420, 350] },
    { label: "reading", min: null, scores: [330, 400] },
    { label: "total", min: null, scores: [750, 750] },
  ],
  tables: [
    {
      key: "toeicSections",
      columns: ["section", "questions", "time", "score"],
      rows: [
        {
          label: "listening",
          cells: [
            { kind: "count", value: toeicQuestions("LIS") },
            { kind: "aboutMinutes", value: TOEIC_LISTENING.minutes },
            { kind: "range", ...TOEIC_SECTION_SCORE },
          ],
        },
        {
          label: "reading",
          cells: [
            { kind: "count", value: toeicQuestions("REA") },
            { kind: "minutes", value: TOEIC_READING.minutes },
            { kind: "range", ...TOEIC_SECTION_SCORE },
          ],
        },
      ],
    },
    {
      key: "toeicParts",
      columns: ["part", "questions"],
      rows: TOEIC_PART_NUMBERS.map((part) => ({
        label: { officialName: `Part ${part}: ${TOEIC_PART_NAMES[part]}` },
        cells: [{ kind: "count", value: TOEIC_PARTS[part].officialCount }],
      })),
    },
  ],
  sources: [
    TOEIC_RESULTS_EN_SOURCE,
    TOEIC_CERT_FORMAT_SOURCE,
    { title: `IIBC: ${TOEIC_FORMAT_SOURCE.title}`, url: TOEIC_FORMAT_SOURCE.url },
    TOEIC_FAQ_SOURCE,
    TOEIC_RESULTS_JP_SOURCE,
    TOEIC_CEFR_SOURCE,
  ],
  faq: [
    { key: "1", sources: [TOEIC_RESULTS_EN_SOURCE] },
    { key: "2", sources: [TOEIC_CERT_FORMAT_SOURCE] },
    { key: "3", sources: [TOEIC_FAQ_SOURCE] },
    { key: "4", sources: [TOEIC_FAQ_SOURCE] },
    { key: "5", sources: [TOEIC_RESULTS_JP_SOURCE] },
    { key: "6", sources: [TOEIC_CEFR_SOURCE] },
  ],
  checkedOn: "2026-12-26",
};

const IT_PASSPORT_MAX = 1000;
const IT_PASSPORT_TOTAL_MARK = 600;
const IT_PASSPORT_FIELD_MARK = 300;
const IT_PASSPORT_FIELD_CELL: ScoringCell = { kind: "mark", mark: IT_PASSPORT_FIELD_MARK, max: IT_PASSPORT_MAX };

const ITPASSPORT_RANGE_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験 試験内容・出題範囲",
  url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/about/range.html",
};

const ITPASSPORT_SYLLABUS_SOURCE: OfficialSource = {
  title: "IPA: 試験要綱・シラバスについて",
  url: "https://www.ipa.go.jp/shiken/syllabus/gaiyou.html",
};

const ITPASSPORT_2027_SOURCE: OfficialSource = {
  title: "IPA: 2027年度以降の試験制度について",
  url: "https://www.ipa.go.jp/shiken/syllabus/henkou/2026/20261222.html",
};

const ITPASSPORT_OUTLINE_SOURCE: OfficialSource = {
  title: "IPA: 試験要綱 Ver.2.1.0 (PDF)",
  url: "https://www.ipa.go.jp/shiken/syllabus/dbu78f00000061ay-att/shiken_youkou_ver2_1_0.pdf",
};

const ITPASSPORT_RESTART_SOURCE: OfficialSource = {
  title: "IPA: 2027年1月以降の実施予定について",
  url: "https://www.ipa.go.jp/shiken/2026/cbt-202701-yotei.html",
};

const ITPASSPORT_OLD_SITE_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験専用サイト終了のお知らせ",
  url: "https://www.ipa.go.jp/news/2026/shiken_20261224.html",
};

const ITPASSPORT_SUMMARY_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験 試験の概要",
  url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/examination/exam_summary.html",
};

const ITPASSPORT_FAQ_SOURCE: OfficialSource = {
  title: "IPA: ITパスポート試験 よくある質問",
  url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/reference/faq.html",
};

const itpassport: ExamScoring<ExamFaqKeyMap["itpassport"]> = {
  facts: {
    questions: 100,
    minutes: 120,
    scored: 92,
    trial: 8,
    total: IT_PASSPORT_TOTAL_MARK,
    field: IT_PASSPORT_FIELD_MARK,
    max: IT_PASSPORT_MAX,
    exampleTotal: 640,
  },
  example: [
    { label: "strategy", min: IT_PASSPORT_FIELD_MARK, scores: [620, 720] },
    { label: "management", min: IT_PASSPORT_FIELD_MARK, scores: [560, 290] },
    { label: "technology", min: IT_PASSPORT_FIELD_MARK, scores: [690, 690] },
    { label: "total", min: IT_PASSPORT_TOTAL_MARK, scores: [640, 640] },
  ],
  tables: [
    {
      key: "itpassportCurrent",
      columns: ["field", "questions", "scored", "minimum"],
      rows: [
        { label: "strategy", cells: [{ kind: "aboutCount", value: 35 }, { kind: "count", value: 32 }, IT_PASSPORT_FIELD_CELL] },
        { label: "management", cells: [{ kind: "aboutCount", value: 20 }, { kind: "count", value: 18 }, IT_PASSPORT_FIELD_CELL] },
        { label: "technology", cells: [{ kind: "aboutCount", value: 45 }, { kind: "count", value: 42 }, IT_PASSPORT_FIELD_CELL] },
      ],
    },
    {
      key: "itpassportNext",
      columns: ["field", "questions", "minimum"],
      rows: [
        { label: "business", cells: [{ kind: "count", value: 45 }, IT_PASSPORT_FIELD_CELL] },
        { label: "technology", cells: [{ kind: "count", value: 25 }, IT_PASSPORT_FIELD_CELL] },
        { label: "securityEthics", cells: [{ kind: "count", value: 30 }, IT_PASSPORT_FIELD_CELL] },
      ],
    },
  ],
  sources: [
    ITPASSPORT_RANGE_SOURCE,
    ITPASSPORT_SYLLABUS_SOURCE,
    ITPASSPORT_2027_SOURCE,
    ITPASSPORT_OUTLINE_SOURCE,
    ITPASSPORT_SUMMARY_SOURCE,
    ITPASSPORT_FAQ_SOURCE,
    ITPASSPORT_RESTART_SOURCE,
    ITPASSPORT_OLD_SITE_SOURCE,
  ],
  faq: [
    { key: "1", sources: [ITPASSPORT_2027_SOURCE, ITPASSPORT_OUTLINE_SOURCE] },
    { key: "2", sources: [ITPASSPORT_RANGE_SOURCE] },
    { key: "3", sources: [ITPASSPORT_RANGE_SOURCE] },
    { key: "4", sources: [] },
    { key: "5", sources: [ITPASSPORT_RESTART_SOURCE, ITPASSPORT_SUMMARY_SOURCE] },
    { key: "6", sources: [ITPASSPORT_SUMMARY_SOURCE] },
    { key: "7", sources: [ITPASSPORT_SUMMARY_SOURCE, ITPASSPORT_OLD_SITE_SOURCE] },
    { key: "8", sources: [ITPASSPORT_FAQ_SOURCE] },
    { key: "9", sources: [ITPASSPORT_FAQ_SOURCE] },
  ],
  checkedOn: "2026-12-26",
};

type EikenGrade = {
  label: ScoringLabel;
  skillMax: number;
  firstStage: number;
  secondStage: number | null;
  questions: { reading: number; writing: number; listening: number };
  minutes: { written: number; listening: number };
};

const EIKEN_GRADE_2 = { label: "grade2", skillMax: 650, firstStage: 1520, secondStage: 460, questions: { reading: 31, writing: 2, listening: 30 }, minutes: { written: 85, listening: 25 } } as const satisfies EikenGrade;

export const EIKEN_GRADES: readonly EikenGrade[] = [
  { label: "grade1", skillMax: 850, firstStage: 2028, secondStage: 602, questions: { reading: 35, writing: 2, listening: 27 }, minutes: { written: 100, listening: 35 } },
  { label: "gradePre1", skillMax: 750, firstStage: 1792, secondStage: 512, questions: { reading: 31, writing: 2, listening: 29 }, minutes: { written: 90, listening: 30 } },
  EIKEN_GRADE_2,
  { label: "gradePre2Plus", skillMax: 625, firstStage: 1402, secondStage: 427, questions: { reading: 31, writing: 2, listening: 30 }, minutes: { written: 85, listening: 25 } },
  { label: "gradePre2", skillMax: 600, firstStage: 1322, secondStage: 406, questions: { reading: 29, writing: 2, listening: 30 }, minutes: { written: 80, listening: 25 } },
  { label: "grade3", skillMax: 550, firstStage: 1103, secondStage: 353, questions: { reading: 30, writing: 2, listening: 30 }, minutes: { written: 65, listening: 25 } },
  { label: "grade4", skillMax: 500, firstStage: 622, secondStage: null, questions: { reading: 35, writing: 0, listening: 30 }, minutes: { written: 35, listening: 30 } },
  { label: "grade5", skillMax: 425, firstStage: 419, secondStage: null, questions: { reading: 25, writing: 0, listening: 25 }, minutes: { written: 25, listening: 20 } },
];

export function eikenFirstStageMax(grade: EikenGrade): number {
  return grade.skillMax * (grade.questions.writing > 0 ? 3 : 2);
}

const EIKEN_ADMISSION_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検CSEスコアでの合否判定方法について",
  url: "https://www.eiken.or.jp/eiken/result/eiken-cse_admission.html",
};

const EIKEN_CSE_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検CSEスコアとは",
  url: "https://www.eiken.or.jp/cse/",
};

const EIKEN_EXAM_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 各級の過去問・試験内容",
  url: "https://www.eiken.or.jp/eiken/exam/",
};

const EIKEN_EXEMPTION_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 一次試験免除について",
  url: "https://www.eiken.or.jp/eiken/schedule/exemption_overview/",
};

const EIKEN_PRE2PLUS_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 準2級プラスについて",
  url: "https://www.eiken.or.jp/eiken/exam/grade_p2plus/",
};

const EIKEN_SCBT_SOURCE: OfficialSource = {
  title: "日本英語検定協会: 英検S-CBT",
  url: "https://www.eiken.or.jp/s-cbt/",
};

const eiken: ExamScoring<ExamFaqKeyMap["eiken"]> = {
  facts: {
    skillMax: EIKEN_GRADE_2.skillMax,
    firstMark: EIKEN_GRADE_2.firstStage,
    firstMax: eikenFirstStageMax(EIKEN_GRADE_2),
    secondMark: EIKEN_GRADE_2.secondStage,
    secondMax: EIKEN_GRADE_2.skillMax,
  },
  example: [
    { label: "reading", min: null, scores: [500, 540] },
    { label: "writing", min: null, scores: [510, 530] },
    { label: "listening", min: null, scores: [510, 530] },
    { label: "firstStage", min: EIKEN_GRADE_2.firstStage, scores: [1520, 1600] },
    { label: "speaking", min: EIKEN_GRADE_2.secondStage, scores: [460, 455] },
  ],
  tables: [
    {
      key: "eikenPassMarks",
      columns: ["grade", "firstStage", "secondStage"],
      rows: EIKEN_GRADES.map((grade) => ({
        label: grade.label,
        cells: [
          { kind: "mark", mark: grade.firstStage, max: eikenFirstStageMax(grade) },
          grade.secondStage === null ? { kind: "none" } : { kind: "mark", mark: grade.secondStage, max: grade.skillMax },
        ],
      })),
    },
    {
      key: "eikenFormat",
      columns: ["grade", "reading", "writing", "listening", "time"],
      rows: EIKEN_GRADES.map(({ label, questions, minutes }) => ({
        label,
        cells: [
          { kind: "count", value: questions.reading },
          questions.writing === 0 ? { kind: "none" } : { kind: "count", value: questions.writing },
          { kind: "count", value: questions.listening },
          { kind: "splitMinutes", ...minutes },
        ],
      })),
    },
  ],
  sources: [
    EIKEN_ADMISSION_SOURCE,
    EIKEN_CSE_SOURCE,
    EIKEN_EXAM_SOURCE,
    EIKEN_EXEMPTION_SOURCE,
    EIKEN_PRE2PLUS_SOURCE,
    EIKEN_SCBT_SOURCE,
  ],
  faq: [
    { key: "1", sources: [EIKEN_ADMISSION_SOURCE] },
    { key: "2", sources: [EIKEN_CSE_SOURCE] },
    { key: "3", sources: [EIKEN_EXEMPTION_SOURCE] },
    { key: "4", sources: [] },
    { key: "5", sources: [EIKEN_PRE2PLUS_SOURCE] },
    { key: "6", sources: [EIKEN_SCBT_SOURCE] },
    { key: "7", sources: [EIKEN_CSE_SOURCE] },
    { key: "8", sources: [EIKEN_CSE_SOURCE] },
  ],
  checkedOn: "2026-12-26",
};

export const EXAM_SCORING: { [E in GuideExam]: ExamScoring<ExamFaqKeyMap[E]> } = { toeic, itpassport, eiken };

export const GUIDE_EXAMS = Object.keys(EXAM_SCORING) as GuideExam[];

export function parseGuideExam(value: string): GuideExam | null {
  return GUIDE_EXAMS.find((exam) => exam === value) ?? null;
}
