# SEO 终审执行记录

依据：`docs/opus-review-result.md`（终审意见），背景见 `docs/handoff-gemini-to-opus.md` 和 `docs/opus-review-checklist.md`。
基线：`origin/main` 4a3e1ec。分支：`fix/seo-review-p0`。

## 已完成

| 项 | 做了什么 | 文件 |
| --- | --- | --- |
| P0-2（R1） | 在 main 上重新统计：`/jlpt`、`/jlpt/n5`～`/jlpt/n1`、`/jlpt/scoring` 共 7 个模板 × 4 种语言 = 28 个 URL 的 title 不含品牌。给 `seo.jlpt.title`、`seo.level.title`、`seo.scoring.title` 四语都加上 ` · gokaku.me` 后缀，与 schedule、vocab、grammar、textbooks、pricing 的写法一致。四语 key 不变 | `messages/{en,ja,zh,vi}.json` |
| P0-3（R7 冲突项 1） | 四语 `metadata.description`、`seo.home.title`、`seo.home.description` 改为：JLPT 现已上线，TOEIC、IT Passport、英検 即将上线（措辞与首页道场 `play.dojo.soon` 一致）。不再写这些考试现在有题，不再把"免费刷题"当主卖点，改为"可免费试做 / free to start"。`metadata.title` 本身没有错误表述，未改 | `messages/{en,ja,zh,vi}.json` |
| P0-5 | 首页 WebSite JSON-LD 中的 Organization 加 `alternateName: "Gokaku"` 和按语言输出的 `description`。没有加 `sameAs`（官方账号清单未到位） | `src/app/[locale]/page.tsx`、`src/seo/site.ts`（`BRAND_NAME`） |
| 品牌写法（R2，第二节第 8 条） | Organization `description` 逐字使用终审表中的四语写法，存为 `seo.home.organization` | `messages/{en,ja,zh,vi}.json` |
| 回归测试 | 调用真实页面的 `generateMetadata`，断言 4 种语言下 `/jlpt`、5 个级别页、`/jlpt/scoring`、`/jlpt/schedule` 的 title 都以 ` · gokaku.me` 结尾；断言日程页在 4 种语言下都不输出 `@type: Event` 的 JSON-LD | `src/seo/pageSeo.test.ts` |

## 与终审描述不一致的地方

- P0-4（R8）：main 上的日程页本来就没有 Event JSON-LD。终审看到的 `schedule/page.tsx L45-60` 来自本地未推送的分支 `feat/growth-ux-perf-optimization`（提交 26610c5），该提交不在 main 里，也不在任何已开 PR 里。所以本 PR 不删代码，只加了上面的回归测试：那个分支以后合入时如果仍带 Event JSON-LD，`pnpm test` 会失败。日期继续作为页面可见文本，级别页 FAQ 的 `levelDatesQ` 未动。

## P0-1 GSC / Bing 基线（已完成）

GSC 网域资源已验证，2026-12-07 重新提交 sitemap（92 个 URL）；Bing Webmaster Tools 从 GSC 导入 gokaku.me 并提交 sitemap。基线数字和复查方法见 `docs/seo-baseline.md`：已编入 37，未编入 204（已抓取未编入 175、noindex 27、重定向 2）。

## 未做（阻塞或不属于代码）

| 项 | 原因 |
| --- | --- |
| P0-5 `sameAs` 其余平台 | 已加 YouTube；X、Reddit 等需要站长本人设置密码和验证码后再补进 `OFFICIAL_PROFILES` |
| R5 社区措辞 | 是执行规范，不进代码 |
| R6 / P1 对比页 | 竞品事实核验表未建立，按终审不做 |
| R3、R4、R9、W1–W6、D1 | 计划文档和证据层面的改写，不涉及代码 |
| 事实表待确认项（线上价格、早鸟名额、题库数、免费模考是否需登录） | 需要站长提供数据或决定 |

## 顺带观察（未改）

- 级别页 Course JSON-LD 的 `name` 复用 `seo.level.title`，所以现在也带 ` · gokaku.me`。不影响结构化数据校验。
- `seo.level.description` 以 "Free JLPT {level} practice questions" 开头。当前题目已全部设为免费（PR #25），表述属实；以后付费题上线时需要一起改。

## 验证

- `pnpm lint`、`pnpm typecheck` 通过；`pnpm test` 47 个文件 439 个用例全部通过；`NODE_ENV=production pnpm build` 通过。
- 新测试先在旧文案和人为加入的 Event JSON-LD 上跑过：7 个 en title 用例和 4 个日程页用例失败，恢复后全部通过。
- `pnpm dev --port 3316` 下抓取 4 种语言的首页、`/jlpt/n3`、`/jlpt/scoring`、`/jlpt/schedule` 共 16 个 URL：都返回 200；首页 title 以 `gokaku.me · ` 开头，其余 title 以 ` · gokaku.me` 结尾；没有页面输出 Event；首页 Organization 带 `alternateName` 和对应语言的 `description`，没有 `sameAs`。
- Rich Results Test 要在预览环境部署后由站长实测。
