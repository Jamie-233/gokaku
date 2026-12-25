import en from "../../../messages/en.json" with { type: "json" };
import ja from "../../../messages/ja.json" with { type: "json" };
import vi from "../../../messages/vi.json" with { type: "json" };
import zh from "../../../messages/zh.json" with { type: "json" };
import type { LanguageCode } from "../../i18n/languages.ts";
import type { MunchType } from "./pick.ts";

export const MUNCH_TYPE_LABELS: Readonly<Record<LanguageCode, Record<MunchType, string>>> = {
  en: en.practice.types,
  ja: ja.practice.types,
  zh: zh.practice.types,
  vi: vi.practice.types,
};

export type MunchCopy = {
  hook: string;
  question: string;
  reveal: string;
  refuse: string;
  invite: readonly [string, string];
  cta: (level: string) => string;
  note: string;
  bio: string;
};

export const MUNCH_COPY: Readonly<Record<LanguageCode, MunchCopy>> = {
  en: {
    hook: "It eats wrong answers",
    question: "Which one survives?",
    reveal: "This one survives!",
    refuse: "Not this one!",
    invite: ["How many can", "you get right?"],
    cta: (level) => `Free ${level} check`,
    note: "No sign-up needed",
    bio: "Link in bio",
  },
  ja: {
    hook: "まちがいだけ食べるよ",
    question: "残るのはどれ？",
    reveal: "残ったのが正解！",
    refuse: "これは食べない！",
    invite: ["あなたは", "何問解ける？"],
    cta: (level) => `${level}の弱点を無料チェック`,
    note: "登録なしでできます",
    bio: "リンクはプロフィールから",
  },
  zh: {
    hook: "它只吃错误答案",
    question: "哪个会剩下？",
    reveal: "剩下的就是正解！",
    refuse: "这个不吃！",
    invite: ["这样的题", "你能对几道？"],
    cta: (level) => `免费测 ${level} 弱点`,
    note: "不用注册",
    bio: "主页简介有网址",
  },
  vi: {
    hook: "Chỉ ăn đáp án sai",
    question: "Đáp án nào còn lại?",
    reveal: "Còn lại là đáp án đúng!",
    refuse: "Không ăn cái này!",
    invite: ["Bạn làm đúng", "được mấy câu?"],
    cta: (level) => `Kiểm tra ${level} miễn phí`,
    note: "Không cần đăng ký",
    bio: "Link ở phần giới thiệu",
  },
};
