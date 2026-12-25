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

export type ExamScoring = {
  facts: Readonly<Record<string, number>>;
  example: readonly ScoringExampleRow[];
  tables: readonly ScoringTable[];
  sources: readonly [OfficialSource, ...OfficialSource[]];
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

const toeic: ExamScoring = {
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
    { title: "IIBC: TOEIC L&R Test Results", url: "https://www.iibc-global.org/english/toeic/test/lr/guide05.html" },
    { title: "IIBC: Official Score Certificate Format", url: "https://www.iibc-global.org/english/toeic/test/lr/guide05/guide05_01.html" },
    { title: `IIBC: ${TOEIC_FORMAT_SOURCE.title}`, url: TOEIC_FORMAT_SOURCE.url },
    { title: "IIBC: TOEIC L&R FAQ", url: "https://www.iibc-global.org/english/toeic/test/lr/faq.html" },
  ],
  checkedOn: "2026-12-26",
};

const IT_PASSPORT_MAX = 1000;
const IT_PASSPORT_TOTAL_MARK = 600;
const IT_PASSPORT_FIELD_MARK = 300;
const IT_PASSPORT_FIELD_CELL: ScoringCell = { kind: "mark", mark: IT_PASSPORT_FIELD_MARK, max: IT_PASSPORT_MAX };

const itpassport: ExamScoring = {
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
    { title: "IPA: ITパスポート試験 試験内容・出題範囲", url: "https://www3.jitec.ipa.go.jp/JitesCbt/html/about/range.html" },
    { title: "IPA: 試験要綱・シラバスについて", url: "https://www.ipa.go.jp/shiken/syllabus/gaiyou.html" },
    { title: "IPA: 2027年度以降の試験制度について", url: "https://www.ipa.go.jp/shiken/syllabus/henkou/2026/20261222.html" },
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

const eiken: ExamScoring = {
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
    { title: "日本英語検定協会: 英検CSEスコアでの合否判定方法について", url: "https://www.eiken.or.jp/eiken/result/eiken-cse_admission.html" },
    { title: "日本英語検定協会: 英検CSEスコアとは", url: "https://www.eiken.or.jp/cse/" },
    { title: "日本英語検定協会: 各級の過去問・試験内容", url: "https://www.eiken.or.jp/eiken/exam/" },
    { title: "日本英語検定協会: 一次試験免除について", url: "https://www.eiken.or.jp/eiken/schedule/exemption_overview/" },
  ],
  checkedOn: "2026-12-26",
};

export const EXAM_SCORING: Record<GuideExam, ExamScoring> = { toeic, itpassport, eiken };

export const GUIDE_EXAMS = Object.keys(EXAM_SCORING) as GuideExam[];

export function parseGuideExam(value: string): GuideExam | null {
  return GUIDE_EXAMS.find((exam) => exam === value) ?? null;
}
