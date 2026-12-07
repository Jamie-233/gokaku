import type { Content } from "../content/model.ts";
import { QUESTION_TYPES } from "../content/questionTypes.ts";
import { LEVELS, type Level } from "../domain/jlpt.ts";
import { cardCaptions, plainText, practiceUrl, videoCaptions } from "../social/captions.ts";
import { cardCandidates, planDaily, type CardQuestion } from "../social/pick.ts";
import type { ChecklistItem, PlatformContentBlock, TaskPayload } from "./model.ts";

export type GeneratedDraft = {
  title: string;
  questionId: string | null;
  payload: TaskPayload;
};

const PREFERRED_LEVEL_ORDER: readonly Level[] = ["n3", "n2", "n4", "n5", "n1"];

function levelOrder(preferred?: Level): Level[] {
  if (!preferred) return [...PREFERRED_LEVEL_ORDER];
  return [preferred, ...PREFERRED_LEVEL_ORDER.filter((level) => level !== preferred)];
}

function selectDailyCard(
  content: Content,
  dateYmd: string,
  exclude: ReadonlySet<string>,
  preferredLevel?: Level,
): { card: CardQuestion | null; listening: ReturnType<typeof planDaily>["listening"] } {
  const order = levelOrder(preferredLevel);
  const plan = planDaily(content, dateYmd, order);

  for (const level of order) {
    const planned = plan.cards.find((card) => card.level === level && !exclude.has(card.id));
    if (planned) return { card: planned, listening: plan.listening };
  }

  for (const level of order) {
    const candidate = cardCandidates(content, level).find((card) => !exclude.has(card.id));
    if (candidate) return { card: candidate, listening: plan.listening };
  }

  const fallback = plan.cards[0] ?? LEVELS.flatMap((level) => cardCandidates(content, level))[0] ?? null;
  return { card: fallback, listening: plan.listening };
}

function cardToShortsBlocks(card: CardQuestion): PlatformContentBlock[] {
  const level = card.level.toUpperCase();
  const url = practiceUrl("en", card, "youtube");
  const stem = plainText(card.stem);
  return [
    {
      platform: "youtube_shorts",
      language: "en",
      phase: "post",
      label: "Title (en)",
      text: `JLPT ${level} Daily Question · ${QUESTION_TYPES[card.questionType].name} #Shorts`,
    },
    {
      platform: "youtube_shorts",
      language: "en",
      phase: "post",
      label: "Description (en)",
      text: `${stem}\nComment A, B, C or D.\nFree practice: ${url}\n\n#JLPT #JLPT${level} #LearnJapanese`,
    },
  ];
}

export function buildDailyQuestionDraft(
  content: Content,
  dateYmd: string,
  options?: { excludeQuestionIds?: ReadonlySet<string>; level?: Level },
): GeneratedDraft {
  const exclude = options?.excludeQuestionIds ?? new Set<string>();
  const { card, listening } = selectDailyCard(content, dateYmd, exclude, options?.level);

  if (!card) {
    return {
      title: `每日一题 ${dateYmd}`,
      questionId: null,
      payload: { blocks: [] },
    };
  }

  const cardBlocks: PlatformContentBlock[] = cardCaptions(card).map((caption) => ({
    platform: caption.platform,
    language: caption.language,
    phase: caption.phase,
    label: caption.platform === "x" ? `${caption.label} (${caption.language})` : caption.label,
    text: caption.text,
  }));

  const videoBlocks: PlatformContentBlock[] =
    listening && !exclude.has(listening.question.id)
      ? videoCaptions(listening.question).map((caption) => ({
          platform: caption.platform,
          language: caption.language,
          phase: caption.phase,
          label: `${caption.label} (${caption.language})`,
          text: caption.text,
        }))
      : cardToShortsBlocks(card);

  return {
    title: `每日一题 ${dateYmd} · JLPT ${card.level.toUpperCase()} · ${card.id}`,
    questionId: card.id,
    payload: {
      level: card.level,
      questionType: card.questionType,
      blocks: [...cardBlocks, ...videoBlocks],
    },
  };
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
