"use client";

import {
  BookOpenText,
  CheckCircle2,
  Download,
  FileAudio2,
  FileSpreadsheet,
  Info,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import type { AudioStatus } from "@/admin/audio";
import {
  generateAudio,
  importContent,
  importStudyMaterials,
  uploadAudioFiles,
  type AudioUploadReport,
  type ImportReport,
  type StudyImportReport,
} from "@/admin/actions";
import { uploadFileNames } from "@/admin/upload";
import { Markup } from "@/components/Markup";
import { EXAM_IDS, EXAMS, type ExamId } from "@/domain/exams";
import { LEVELS } from "@/domain/jlpt";

type Mode = "check" | "import";
type Tab = "questions" | "study" | "audio";

const CSV_TEMPLATES = {
  vocab: [
    "id,level,word,reading,pitch_accent,part_of_speech,meaning_en,meaning_ja,meaning_zh,meaning_vi,usage_en,usage_ja,usage_zh,usage_vi,example_ja,example_en,example_zh,example_vi,audio_id,frequency_tier,frequency_rank,tags,textbook_slug,lesson_no,sort_order,is_free,is_active",
    'N4-WORD-0001,n4,思う,おもう,②,動1・他動詞,"to think of, to miss","心にかける、思い浮かべる","想念、想着、想到、想起","nghĩ đến, nhớ đến","Takes a noun or Noun+のこと with を.","名詞または「名詞＋のこと」を「を」で受ける。","接名词或「名词+のこと」的形式，表示为此心有所动。","Đi với danh từ hoặc Danh từ + のこと kèm を.","{親|おや}が {子供|こども}を {思|おも}う {気持|きも}ちは {何|なに}にも {代|か}えられない。","A parent\'s care for their child is irreplaceable.","父母惦记孩子的这种心情是什么也替代不了的。","Tình cảm cha mẹ dành cho con cái không gì thay thế được.",N4-WORD-0001,high,18,"感情,動詞",minna-2,26,1,true,true',
  ].join("\n"),
  grammar: [
    "id,level,pattern,reading,connection,meaning_en,meaning_ja,meaning_zh,meaning_vi,usage_en,usage_ja,usage_zh,usage_vi,example_ja,example_en,example_zh,example_vi,frequency_tier,tags,textbook_slug,lesson_no,sort_order,is_free,is_active",
    'N3-GRAM-0001,n3,〜たびに,たびに,"動詞辞書形／名詞＋の＋たびに","every time, whenever","その出来事が起こるごとに毎回","每当……就……","mỗi khi ... thì ...","Shows that whenever A occurs, B reliably happens.","繰り返される出来事に使います。","表示每发生一次前项就会重复出现后项。","Diễn tả hễ A xảy ra thì B lại lặp lại theo.","この{写真|しゃしん}を{見|み}るたびに、{仲間|なかま}を{思|おも}い{出|だ}す。","Every time I see this photo, I remember my friends.","每当看到这张照片，我就会想起伙伴。","Mỗi khi nhìn ảnh này, tôi lại nhớ bạn bè.",high,"反復,時間",jlpt-core,1,1,true,true',
  ].join("\n"),
  textbooks: [
    "slug,level_range,title_en,title_ja,title_zh,title_vi,description_en,description_ja,description_zh,description_vi,lesson_count,sort_order,is_active",
    'minna-1,N5,"Minna Companion 1","みんなの日本語 初級I 伴走","大家的日语 初级I 同步伴学","Đồng hành Minna Sơ cấp I","Original lesson-aligned companion.","初級Iの課順に沿ったオリジナル教材。","按初级I课次对齐的原创伴学内容（与出版社无隶属关系）。","Nội dung gốc bám sát bài 1-25.",25,1,true',
  ].join("\n"),
  questions: [
    "id,question_type,group_id,group_order,stem,choice_1,choice_2,choice_3,choice_4,answer,explanation_en,explanation_ja,explanation_zh,explanation_vi,audio_id,image_id,is_free,is_active",
    'N3-VOC-0001,kanji_reading,,,{駅|えき}までの[[距離]]を{調|しら}べた。,きょり,きより,きゅうり,ちょり,1,"距離 is read きょり.","「距離」は「きょり」と読みます。","距離读作きょり。","距離 đọc là きょり.",,,true,true',
  ].join("\n"),
};

function downloadCsvTemplate(filename: string, content: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ImportForm() {
  const t = useTranslations("admin.import");
  const examsT = useTranslations("play.exams");
  const [tab, setTab] = useState<Tab>("questions");
  const [questionExam, setQuestionExam] = useState<ExamId>("jlpt");

  const questionFormRef = useRef<HTMLFormElement>(null);
  const [questionReport, setQuestionReport] = useState<ImportReport | null>(null);
  const [questionChecked, setQuestionChecked] = useState(false);

  const studyFormRef = useRef<HTMLFormElement>(null);
  const [studyReport, setStudyReport] = useState<StudyImportReport | null>(null);
  const [studyChecked, setStudyChecked] = useState(false);

  const audioFormRef = useRef<HTMLFormElement>(null);
  const [audioReport, setAudioReport] = useState<AudioUploadReport | null>(null);

  const [pending, startTransition] = useTransition();

  function runQuestions(mode: Mode) {
    const form = questionFormRef.current;
    if (!form) return;
    const data = new FormData(form);
    data.set("mode", mode);
    startTransition(async () => {
      const result = await importContent(data);
      setQuestionReport(result);
      setQuestionChecked(result.ok && !result.imported);
    });
  }

  function runStudy(mode: Mode) {
    const form = studyFormRef.current;
    if (!form) return;
    const data = new FormData(form);
    data.set("mode", mode);
    startTransition(async () => {
      const result = await importStudyMaterials(data);
      setStudyReport(result);
      setStudyChecked(result.ok && !result.imported);
    });
  }

  function runAudio() {
    const form = audioFormRef.current;
    if (!form) return;
    const data = new FormData(form);
    startTransition(async () => {
      const result = await uploadAudioFiles(data);
      setAudioReport(result);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("questions")}
          className={`pressable inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold ${
            tab === "questions"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          }`}
        >
          <FileSpreadsheet className="size-4" aria-hidden />
          {t("tabQuestions")}
        </button>
        <button
          type="button"
          onClick={() => setTab("study")}
          className={`pressable inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold ${
            tab === "study"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          }`}
        >
          <BookOpenText className="size-4" aria-hidden />
          {t("tabStudy")}
        </button>
        <button
          type="button"
          onClick={() => setTab("audio")}
          className={`pressable inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold ${
            tab === "audio"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          }`}
        >
          <FileAudio2 className="size-4" aria-hidden />
          {t("tabAudio")}
        </button>
      </div>

      {tab === "questions" && (
        <>
          <form
            ref={questionFormRef}
            onChange={() => {
              setQuestionChecked(false);
              setQuestionReport(null);
            }}
            onSubmit={(event) => {
              event.preventDefault();
              runQuestions("check");
            }}
            className="card flex flex-col gap-4 p-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold">{t("exam")}</span>
                <select
                  name="exam"
                  value={questionExam}
                  onChange={(event) => setQuestionExam(event.target.value as ExamId)}
                  className="h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 font-semibold"
                >
                  {EXAM_IDS.map((examId) => (
                    <option key={examId} value={examId}>
                      {examsT(examId)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold">{t("level")}</span>
                <select
                  key={questionExam}
                  name="level"
                  defaultValue={questionExam === "jlpt" ? "n2" : EXAMS[questionExam].levels[0]}
                  className="h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 font-semibold"
                >
                  {EXAMS[questionExam].levels.map((level) => (
                    <option key={level} value={level}>
                      {level.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{t("files")}</span>
              <span className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4">
                <FileSpreadsheet className="size-6 shrink-0 text-brand-500" aria-hidden />
                <input
                  name="files"
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  multiple
                  required
                  className="min-w-0 flex-1 text-sm"
                />
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                {t("filesHint", { names: uploadFileNames(questionExam).join(", ") })}
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="submit"
                disabled={pending}
                className="pressable h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold disabled:opacity-50"
              >
                {pending ? t("working") : t("check")}
              </button>
              <button
                type="button"
                disabled={pending || !questionChecked}
                onClick={() => runQuestions("import")}
                className="pressable pop h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-40"
              >
                {t("import")}
              </button>
            </div>
          </form>
          {questionReport && <QuestionReportView report={questionReport} />}
        </>
      )}

      {tab === "study" && (
        <>
          <form
            ref={studyFormRef}
            onChange={() => {
              setStudyChecked(false);
              setStudyReport(null);
            }}
            onSubmit={(event) => {
              event.preventDefault();
              runStudy("check");
            }}
            className="card flex flex-col gap-4 p-5"
          >
            <p className="text-sm text-[var(--text-secondary)]">{t("studyIntro")}</p>
            <label className="flex flex-col gap-2 sm:max-w-xs">
              <span className="text-sm font-semibold">{t("level")}</span>
              <select name="level" defaultValue="n4" className="h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 font-semibold">
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{t("files")}</span>
              <span className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4">
                <BookOpenText className="size-6 shrink-0 text-brand-500" aria-hidden />
                <input
                  name="files"
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  multiple
                  required
                  className="min-w-0 flex-1 text-sm"
                />
              </span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="submit"
                disabled={pending}
                className="pressable h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold disabled:opacity-50"
              >
                {pending ? t("working") : t("check")}
              </button>
              <button
                type="button"
                disabled={pending || !studyChecked}
                onClick={() => runStudy("import")}
                className="pressable pop h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-40"
              >
                {t("import")}
              </button>
            </div>
          </form>
          {studyReport && <StudyReportView report={studyReport} />}
        </>
      )}

      {tab === "audio" && (
        <>
          <form
            ref={audioFormRef}
            onChange={() => setAudioReport(null)}
            onSubmit={(event) => {
              event.preventDefault();
              runAudio();
            }}
            className="card flex flex-col gap-4 p-5"
          >
            <p className="text-sm text-[var(--text-secondary)]">{t("audioIntro")}</p>
            <label className="flex flex-col gap-2">
              <span className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4">
                <FileAudio2 className="size-6 shrink-0 text-brand-500" aria-hidden />
                <input
                  name="files"
                  type="file"
                  accept=".mp3,audio/mpeg"
                  multiple
                  required
                  className="min-w-0 flex-1 text-sm"
                />
              </span>
            </label>
            <button
              type="submit"
              disabled={pending}
              className="pressable pop h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-50"
            >
              {pending ? t("working") : t("audioUpload")}
            </button>
          </form>
          {audioReport && <AudioReportView report={audioReport} />}
        </>
      )}

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          <Download className="size-4 text-brand-500" aria-hidden />
          {t("templatesTitle")}
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadCsvTemplate("vocab-template.csv", CSV_TEMPLATES.vocab)}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold"
          >
            <Download className="size-3.5" aria-hidden />
            {t("tplVocab")}
          </button>
          <button
            type="button"
            onClick={() => downloadCsvTemplate("grammar-template.csv", CSV_TEMPLATES.grammar)}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold"
          >
            <Download className="size-3.5" aria-hidden />
            {t("tplGrammar")}
          </button>
          <button
            type="button"
            onClick={() => downloadCsvTemplate("textbooks-template.csv", CSV_TEMPLATES.textbooks)}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold"
          >
            <Download className="size-3.5" aria-hidden />
            {t("tplTextbooks")}
          </button>
          <button
            type="button"
            onClick={() => downloadCsvTemplate("questions-template.csv", CSV_TEMPLATES.questions)}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold"
          >
            <Download className="size-3.5" aria-hidden />
            {t("tplQuestions")}
          </button>
        </div>
        <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <summary className="flex cursor-pointer items-center gap-1.5 font-bold text-[var(--text-primary)]">
            <Info className="size-3.5 text-brand-500" aria-hidden />
            {t("rulesTitle")}
          </summary>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            <li>题目编号：<code>N2-VOC-0001</code> / <code>N2-GRA-0001</code> / <code>N2-REA-0001</code> / <code>N2-LIS-0001</code></li>
            <li>词汇编号：<code>N4-WORD-0001</code>（支持 <code>frequency_tier</code>：高频/中频/低频，<code>part_of_speech</code> 语法符号，<code>usage_zh/en/ja/vi</code> 使用语境，<code>audio_id</code> 绑定 MP3）</li>
            <li>语法编号：<code>N3-GRAM-0001</code>（支持 <code>connection</code> 接续方式、<code>frequency_tier</code>、<code>textbook_slug</code> 与 <code>lesson_no</code> 教材课次关联）</li>
            <li>MP3 命名：与题目或词条 ID 严格一致，如 <code>N4-WORD-0001.mp3</code>、<code>N3-LIS-0001.mp3</code>（详见仓库 <code>docs/STUDY_MATERIAL_FORMAT.md</code>）</li>
          </ul>
        </details>
      </section>
    </div>
  );
}

function QuestionReportView({ report }: { report: ImportReport }) {
  const t = useTranslations("admin.import");
  if (report.ok) {
    return (
      <div role="status" className="card flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="size-6 shrink-0 text-success-500" aria-hidden />
          <p className="font-semibold">{t(report.imported ? "imported" : "checkPassed", report.counts)}</p>
        </div>
        {report.audio && <AudioStatusView status={report.audio} />}
        {report.preview.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t("previewTitle", { count: report.preview.length })}</p>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-nav)]">
              <table className="w-full text-xs">
                <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2 text-start">ID</th>
                    <th className="px-3 py-2 text-start">Type</th>
                    <th className="px-3 py-2 text-start">Stem</th>
                    <th className="px-3 py-2 text-end">Ans</th>
                  </tr>
                </thead>
                <tbody>
                  {report.preview.map((row) => (
                    <tr key={row.id} className="border-t border-[var(--border-nav)]">
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{row.id}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.questionType}</td>
                      <td lang="ja" className="max-w-md truncate px-3 py-2">
                        <Markup text={row.stem} />
                      </td>
                      <td className="px-3 py-2 text-end font-bold">{row.answer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div role="alert" className="card flex flex-col gap-3 p-5">
      <p className="flex items-start gap-3 font-medium text-brand-600 dark:text-brand-300">
        <TriangleAlert className="size-6 shrink-0" aria-hidden />
        {report.reason === "invalid"
          ? t("errors.invalid", { count: report.total })
          : report.reason === "unknownFile" || report.reason === "duplicateFile"
            ? t(`errors.${report.reason}`, { file: report.file })
            : t(`errors.${report.reason}`)}
      </p>
      {report.reason === "invalid" && (
        <ul className="max-h-96 overflow-auto rounded-xl bg-[var(--surface-subtle)] p-3 font-mono text-xs leading-relaxed">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StudyReportView({ report }: { report: StudyImportReport }) {
  const t = useTranslations("admin.import");
  if (report.ok) {
    return (
      <div role="status" className="card flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="size-6 shrink-0 text-success-500" aria-hidden />
          <p className="font-semibold">{t(report.imported ? "studyImported" : "studyChecked", report.counts)}</p>
        </div>
        {report.audio && <AudioStatusView status={report.audio} />}
        {report.preview.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--border-nav)]">
            <table className="w-full text-xs">
              <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2 text-start">ID</th>
                  <th className="px-3 py-2 text-start">类别</th>
                  <th className="px-3 py-2 text-start">内容</th>
                  <th className="px-3 py-2 text-end">频次/级别</th>
                </tr>
              </thead>
              <tbody>
                {report.preview.map((row) => (
                  <tr key={`${row.kind}-${row.id}`} className="border-t border-[var(--border-nav)]">
                    <td className="px-3 py-2 font-mono whitespace-nowrap">{row.id}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{row.kind}</td>
                    <td className="px-3 py-2">{row.title}</td>
                    <td className="px-3 py-2 text-end font-semibold">{row.tier}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }
  return (
    <div role="alert" className="card flex flex-col gap-3 p-5">
      <p className="flex items-start gap-3 font-medium text-brand-600 dark:text-brand-300">
        <TriangleAlert className="size-6 shrink-0" aria-hidden />
        {report.reason === "invalid" ? t("errors.invalid", { count: report.total }) : t(`errors.${report.reason}`)}
      </p>
      {report.reason === "invalid" && (
        <ul className="max-h-96 overflow-auto rounded-xl bg-[var(--surface-subtle)] p-3 font-mono text-xs leading-relaxed">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AudioReportView({ report }: { report: AudioUploadReport }) {
  const t = useTranslations("admin.import");
  if (report.ok) {
    return (
      <div role="status" className="card flex flex-col gap-2 p-5">
        <p className="flex items-center gap-2 font-semibold text-success-600 dark:text-success-500">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden />
          {t("audioSuccess", { count: report.uploaded.length })}
        </p>
        <p className="font-mono text-xs text-[var(--text-muted)]">{report.uploaded.join(", ")}</p>
      </div>
    );
  }
  return (
    <div role="alert" className="card flex flex-col gap-2 p-5">
      <p className="flex items-start gap-2 font-medium text-brand-600 dark:text-brand-300">
        <TriangleAlert className="size-5 shrink-0" aria-hidden />
        {report.reason === "unconfigured"
          ? t("audioUnconfigured")
          : report.reason === "invalid"
            ? t("errors.invalid", { count: report.errors.length })
            : t(`errors.${report.reason}`)}
      </p>
      {report.reason === "invalid" && (
        <ul className="rounded-xl bg-[var(--surface-subtle)] p-3 font-mono text-xs">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AudioStatusView({ status }: { status: AudioStatus }) {
  const t = useTranslations("admin.import");
  const [result, setResult] = useState<Awaited<ReturnType<typeof generateAudio>> | null>(null);
  const [pending, startTransition] = useTransition();

  if (status.missing.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <FileAudio2 className="size-4 shrink-0 text-success-500" aria-hidden />
        {t("audioReady", { total: status.total })}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
      <p className="flex items-start gap-2 text-sm font-semibold">
        <FileAudio2 className="size-4 shrink-0 text-brand-500" aria-hidden />
        {t("audioMissing", { missing: status.missing.length, total: status.total })}
      </p>
      {status.command ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[var(--text-secondary)]">{t("audioCommand")}</p>
          <code className="block max-h-40 overflow-auto rounded-lg bg-[var(--surface-card)] p-3 font-mono text-xs break-all">
            {status.command}
          </code>
        </div>
      ) : result?.ok ? (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-success-600 dark:text-success-500">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          {t("audioStarted")}
        </p>
      ) : (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setResult(await generateAudio(status.missing));
              })
            }
            className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white disabled:opacity-50 sm:self-start"
          >
            <Wand2 className="size-4" aria-hidden />
            {pending ? t("working") : t("audioGenerate")}
          </button>
          {result && !result.ok && (
            <p role="alert" className="text-sm font-medium text-brand-600 dark:text-brand-300">
              {t("audioGenerateFailed")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
