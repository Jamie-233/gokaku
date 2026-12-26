import type { LanguageCode } from "../../i18n/languages.ts";
import { XIAOHONGSHU_FOLLOW } from "../copy.ts";

export type MunchCopy = {
  hook: string;
  question: string;
  reveal: string;
  refuse: string;
  note: string;
  bio: string;
};

export const XIAOHONGSHU_ENDING = { cta: XIAOHONGSHU_FOLLOW, note: "评论区写下你的答案", farewell: "明天见！" } as const;

export const MUNCH_COPY: Readonly<Record<LanguageCode, MunchCopy>> = {
  en: {
    hook: "It eats wrong answers",
    question: "Which one survives?",
    reveal: "This one survives!",
    refuse: "Not this one!",
    note: "No sign-up needed",
    bio: "Link in bio",
  },
  ja: {
    hook: "まちがいだけ食べるよ",
    question: "残るのはどれ？",
    reveal: "残ったのが正解！",
    refuse: "これは食べない！",
    note: "登録なしでできます",
    bio: "リンクはプロフィールから",
  },
  zh: {
    hook: "它只吃错误答案",
    question: "哪个会剩下？",
    reveal: "剩下的就是正解！",
    refuse: "这个不吃！",
    note: "不用注册",
    bio: "主页简介有网址",
  },
  vi: {
    hook: "Chỉ ăn đáp án sai",
    question: "Đáp án nào còn lại?",
    reveal: "Còn lại là đáp án đúng!",
    refuse: "Không ăn cái này!",
    note: "Không cần đăng ký",
    bio: "Link ở phần giới thiệu",
  },
};
