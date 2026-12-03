# 新增语言

以韩语（`ko`）为例。语言代码用 BCP 47 的小写形式，例如 `ko`、`th`、`pt-BR`。

## 1. 登记语言

在 `src/i18n/languages.ts` 的 `LANGUAGES` 中加一项：

```ts
ko: { nativeName: "한국어", hreflang: "ko", openGraphLocale: "ko_KR", explanationRequired: false },
```

- 路由（`/ko/...`）、语言切换菜单、hreflang、sitemap、Open Graph 都从这里读取，不需要再改。
- `explanationRequired` 先设为 `false`：已有题目没有韩语解析也能通过校验，网站显示英语解析并标明语言。全部题目补齐后再改成 `true`，之后新题必须写韩语解析。

## 2. 界面文字

复制 `messages/en.json` 为 `messages/ko.json` 并翻译。`pnpm test` 会检查文件存在、key 与其他语言完全一致。

## 3. 题目解析

在题目 CSV 中加一列 `explanation_ko`。可以只给部分题目填写，空着的题回退到英语。不需要数据库 migration：解析存在 `question_explanations` 表，语言是普通字段。

## 4. 字体

`src/app/[locale]/layout.tsx` 的字体只包含拉丁、越南语和日语字形。韩语、泰语、阿拉伯语等文字需要加载对应的 Noto 字体（例如 `Noto_Sans_KR`），并在该语言页面使用。上线前在手机上检查显示效果。

## 5. 检查

- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 通过。
- 在 `e2e/home.spec.ts` 的语言列表中加上新语言。
- 浏览器语言为新语言时，访问首页会进入 `/ko`。
