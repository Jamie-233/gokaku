import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import type { JlptQuestion } from "../content/model.ts";
import type { CardLanguage } from "./files.ts";
import type { CardQuestion } from "./pick.ts";

export type TipText = Record<CardLanguage, string>;

type MarkupText = { all: string; underlined: string };

function nodesText(nodes: readonly MarkupNode[], inUnderline: boolean): MarkupText {
  return nodes.reduce<MarkupText>(
    (sum, node) => {
      if (node.kind === "underline") {
        const inner = nodesText(node.children, true).all;
        return { all: sum.all + inner, underlined: sum.underlined + inner };
      }
      const text = node.kind === "text" ? node.text : node.base;
      return { all: sum.all + text, underlined: inUnderline ? sum.underlined + text : sum.underlined };
    },
    { all: "", underlined: "" },
  );
}

function markupText(markup: string): MarkupText {
  const parsed = parseMarkup(markup);
  return parsed.ok ? nodesText(parsed.nodes, false) : { all: markup, underlined: "" };
}

function kanjiOf(text: string): Set<string> {
  return new Set(text.match(/\p{Script=Han}/gu) ?? []);
}

function answerText(question: JlptQuestion): string {
  return markupText(question.choices[question.answer - 1]).all;
}

function wrongChoices(question: JlptQuestion): string[] {
  return question.choices.filter((_, index) => index !== question.answer - 1).map((choice) => markupText(choice).all);
}

function anyWrongChoiceShares(question: JlptQuestion, kanji: ReadonlySet<string>): boolean {
  return wrongChoices(question).some((choice) => [...kanjiOf(choice)].some((character) => kanji.has(character)));
}

const SMALL_KANA: Readonly<Record<string, string>> = { ゃ: "や", ゅ: "ゆ", ょ: "よ", っ: "つ", ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お" };

function readingSkeleton(reading: string): string {
  return reading
    .normalize("NFD")
    .replace(/[゙゚]/g, "")
    .normalize("NFC")
    .replace(/[ゃゅょっぁぃぅぇぉ]/g, (kana) => SMALL_KANA[kana])
    .replace(/[ーうい]/g, "");
}

function turnsOnSoundDetails(question: JlptQuestion): boolean {
  const answer = readingSkeleton(answerText(question));
  return wrongChoices(question).some((choice) => readingSkeleton(choice) === answer);
}

const AFFIX_EXAMPLES = [
  { affix: "無", word: "無責任" },
  { affix: "未", word: "未完成" },
  { affix: "再", word: "再利用" },
  { affix: "率", word: "合格率" },
  { affix: "性", word: "安全性" },
  { affix: "化", word: "国際化" },
  { affix: "的", word: "経済的" },
  { affix: "放題", word: "食べ放題" },
] as const;

function affixExamples(question: JlptQuestion): [string, string] {
  const choices = new Set(question.choices.map((choice) => markupText(choice).all));
  const [first, second] = AFFIX_EXAMPLES.filter((example) => !choices.has(example.affix)).map((example) => example.word);
  return [first, second];
}

function wordFormationTip(question: JlptQuestion): TipText {
  const [first, second] = affixExamples(question);
  return {
    en: `Learn prefixes and suffixes as sets with two or three example words each, such as ${first} and ${second}.`,
    zh: `前缀、后缀成套记，每个配两三个例词，比如${first}、${second}。`,
    ja: `接頭語・接尾語は、${first}・${second}のような例の語とセットで覚えよう。`,
  };
}

export function tipFor(question: CardQuestion): TipText {
  switch (question.questionType) {
    case "kanji_reading":
      return turnsOnSoundDetails(question)
        ? {
            en: "Some choices here differ only by a long vowel, a small っ or ゃ, or a voiced sound. Say each one out loud before you pick.",
            zh: "这题有的选项只差在长音、促音、拗音或浊音上。把每个选项小声读一遍再选。",
            ja: "長音・促音・拗音・濁音だけが違う選択肢がある。一つずつ声に出して読んでから選ぼう。",
          }
        : {
            en: "A kanji can have several readings. Think of a word you know with the same kanji, then say the whole word out loud.",
            zh: "一个汉字往往有好几种读法。先想一个含有同一个字的熟词，再把整个词读出来。",
            ja: "漢字には読み方がいくつもある。同じ漢字を使った知っている言葉を思い出して、語全体を声に出してみよう。",
          };
    case "orthography":
      return anyWrongChoiceShares(question, kanjiOf(answerText(question)))
        ? {
            en: "Wrong choices often keep one kanji right and swap the other for a look-alike or same-sound one. Check every character.",
            zh: "错误选项常常一个字对、另一个换成形近字或同音字。每个字都要核对。",
            ja: "まちがいの選択肢は、一字だけ形の似た字や同じ音の字に変えてあることが多い。一字ずつ確かめよう。",
          }
        : {
            en: "Pin down the meaning of the word first, then pick the kanji that carries that meaning.",
            zh: "先确定这个词的意思，再选表达这个意思的汉字。",
            ja: "まず言葉の意味をはっきりさせてから、その意味を表す漢字を選ぼう。",
          };
    case "word_formation":
      return wordFormationTip(question);
    case "contextual_definition":
      return {
        en: "Read the whole sentence with each choice in place. The right word also fits the words around the blank.",
        zh: "把每个选项放回句子里读一遍，正确的词和前后搭配最自然。",
        ja: "選択肢を一つずつ入れて文全体を読もう。正解は前後の言葉とのつながりも自然になる。",
      };
    case "paraphrase":
      return anyWrongChoiceShares(question, kanjiOf(markupText(question.stem).underlined))
        ? {
            en: "Look for the closest meaning, not the same kanji. A choice that shares a character with the word can be a trap.",
            zh: "找意思最接近的，而不是字面相同的。和原词共用汉字的选项可能是陷阱。",
            ja: "同じ漢字ではなく、いちばん近い意味を探そう。下線の言葉と同じ字を使った選択肢はひっかけのことがある。",
          }
        : {
            en: "Put each choice in place of the underlined words. The right one keeps the meaning of the whole sentence.",
            zh: "把每个选项换进划线处，意思和原句保持一致的就是答案。",
            ja: "下線の部分を選択肢に置き換えてみよう。文全体の意味が変わらないものが正解。",
          };
    case "usage":
      return {
        en: "Check what the word combines with in each sentence, not only its dictionary meaning.",
        zh: "看这个词在句子里和谁搭配，而不只是看词典意思。",
        ja: "辞書の意味だけでなく、それぞれの文で何と組み合わさっているかを見よう。",
      };
    case "grammar_form":
      return {
        en: "Check what the blank connects to first (verb form, noun, の), then the meaning.",
        zh: "先看空格前后的接续（动词变形、名词、の），再看意思。",
        ja: "まず（　）の前後の接続（動詞の形・名詞・の）を確かめてから、意味を考えよう。",
      };
    case "sentence_composition":
      return {
        en: "Join the two pieces that clearly belong together, order the rest, then count to the ★.",
        zh: "先把明显能连在一起的两块拼好，再排整句，最后数到 ★ 的位置。",
        ja: "まず確実につながる二つを組み合わせ、残りを並べてから★の位置を数えよう。",
      };
  }
}
