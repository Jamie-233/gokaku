import type { Content } from "../content/model.ts";
import type { ExamId } from "../domain/exams.ts";
import { cardCaptions, videoCaptions } from "../social/captions.ts";
import { cardCandidates, listeningCandidates, pickDailyQuestion, pickListening, type CardQuestion } from "../social/pick.ts";
import { profileOf } from "../social/profile.ts";
import { examOfDay } from "../social/rotation.ts";
import type { ChecklistItem, PlatformContentBlock, TaskPayload } from "./model.ts";

export type GeneratedDraft = {
  title: string;
  questionId: string | null;
  payload: TaskPayload;
};

function listeningBlocks(content: Content, exam: ExamId, dateYmd: string): PlatformContentBlock[] {
  const listening = pickListening(listeningCandidates(content, exam), dateYmd);
  if (!listening) return [];
  return videoCaptions(listening.question).map((caption) => ({
    platform: caption.platform,
    language: caption.language,
    phase: caption.phase,
    label: `${caption.label} (${caption.language}) · ${listening.question.id}`,
    text: caption.text,
  }));
}

function draftFromCard(content: Content, dateYmd: string, card: CardQuestion): GeneratedDraft {
  const cardBlocks: PlatformContentBlock[] = cardCaptions(card).map((caption) => ({
    platform: caption.platform,
    language: caption.language,
    phase: caption.phase,
    label: caption.platform === "x" ? `${caption.label} (${caption.language})` : caption.label,
    text: caption.text,
  }));

  return {
    title: `每日一题 ${dateYmd} · ${profileOf(card).label(card)} · ${card.id}`,
    questionId: card.id,
    payload: {
      exam: card.exam,
      level: card.level,
      questionType: card.questionType,
      blocks: [...cardBlocks, ...listeningBlocks(content, card.exam, dateYmd)],
    },
  };
}

export function buildDailyQuestionDraft(content: Content, dateYmd: string): GeneratedDraft {
  const card = pickDailyQuestion(content, examOfDay(dateYmd), dateYmd);
  if (!card) return { title: `每日一题 ${dateYmd}`, questionId: null, payload: { blocks: [] } };
  return draftFromCard(content, dateYmd, card);
}

export function buildSwappedDailyQuestionDraft(
  content: Content,
  dateYmd: string,
  exam: ExamId,
  level: string,
  exclude: ReadonlySet<string>,
): GeneratedDraft | null {
  const card = cardCandidates(content, exam, level).find((candidate) => !exclude.has(candidate.id));
  return card ? draftFromCard(content, dateYmd, card) : null;
}

const CORE_AI_PROMPTS: readonly { id: string; label: string }[] = [
  { id: "p01", label: "Best free JLPT practice tests with explanations" },
  { id: "p02", label: "Free JLPT N3 grammar practice online with audio" },
  { id: "p03", label: "JLPT N5 vocabulary list with audio and examples" },
  { id: "p04", label: "JLPT 無料 模擬試験 解説付き おすすめ" },
  { id: "p05", label: "JLPT N3 文法 無料 問題 サイト" },
  { id: "p06", label: "JLPT 免费刷题网站 带解析 推荐" },
  { id: "p07", label: "JLPT N2 模拟考试 在线 免费" },
  { id: "p08", label: "Web luyện thi JLPT miễn phí có giải thích tiếng Việt" },
  { id: "p09", label: "Gokaku JLPT practice website review" },
  { id: "p10", label: "gokaku.me vs other JLPT practice platforms" },
];

export function buildAiMentionDraft(dateYmd: string): GeneratedDraft {
  const checklist: ChecklistItem[] = CORE_AI_PROMPTS.map((prompt) => ({
    id: prompt.id,
    label: prompt.label,
    done: false,
    value: "",
  }));

  return {
    title: `每周 AI 提及监测 ${dateYmd}`,
    questionId: null,
    payload: {
      blocks: [
        {
          platform: "chatgpt",
          label: "监测记录模板",
          text: "记录格式：引擎 | 是否提及 gokaku.me | 表述是否准确 | 引用来源 URL",
        },
      ],
      checklist,
    },
  };
}

export function buildSeoIndexDraft(dateYmd: string): GeneratedDraft {
  const checklist: ChecklistItem[] = [
    { id: "gsc_indexed", label: "GSC 已编入索引页面数 (Indexed)", done: false, value: "" },
    { id: "gsc_crawled_not_indexed", label: "GSC 已抓取未编入索引数 (Crawled - currently not indexed)", done: false, value: "" },
    { id: "gsc_discovered_not_indexed", label: "GSC 已发现未编入索引数 (Discovered - currently not indexed)", done: false, value: "" },
    { id: "noindex_audit", label: "核心落地页 / 词汇页 / 语法页 noindex 与 canonical 抽检", done: false, value: "" },
    { id: "sitemap_status", label: "sitemap.xml 提交状态与错误数检查", done: false, value: "" },
    { id: "bing_index_status", label: "Bing Webmaster 索引数量与抓取状态", done: false, value: "" },
  ];

  return {
    title: `每周 SEO 索引巡检 ${dateYmd}`,
    questionId: null,
    payload: {
      blocks: [
        {
          platform: "gsc",
          label: "巡检备注",
          text: "核对 site:gokaku.me 收录变化、品牌词排名与核心词汇/语法页索引率。",
        },
      ],
      checklist,
    },
  };
}
