# 对外介绍与核对依据

发布前核对线上页面、当前考试配置和题库。价格、题量、名额及开放时间不要沿用历史快照。

| 项目 | 对外口径 | 依据 |
| --- | --- | --- |
| 官方账号 | YouTube：https://www.youtube.com/@gokakume（2026-12-07 创建，品牌频道，归属站长 Google 账号）；X：https://x.com/gokakume（2026-12-07 用 support@gokaku.me 创建）；Reddit：https://www.reddit.com/user/gokakume/（2026-12-07 站长注册）| 首页 Organization `sameAs` |
| 站点名 | gokaku.me | `src/seo/site.ts` |
| 产品 | gokaku.me 提供 JLPT N5–N1 和 TOEIC L&R 练习与模拟考试，可免费开始 | `src/domain/exams.ts` |
| 语言 | 英语、日语、中文、越南语 | `src/i18n/languages.ts` |
| JLPT | 免费练习、本地错题和每级第 01 套学习模式。登录后每级一次免费实战，通行证提供更多模拟卷、无限实战和完整题型分析 | `src/domain/mockAccess.ts` |
| TOEIC | 当前免费，登录后实战不限次。Part 1 练习与模拟卷使用本站原创场景图（非官方试题照片），可展开文字场景描述 | `content/toeic/all/`、`src/content/localImages.ts` |
| 成绩 | JLPT 模考为估算，TOEIC 展示正确率。练习与模考可能遇到相同题目，不承诺官方成绩或通过率 | `src/domain/` |
| 未开放的考试 | IT Passport 和英検只提供计分说明页与考试日程页，写明题库正在准备，不写开放日期 | `src/domain/exams.ts` |
| 计分规则 | 每门考试的 `/{exam}/scoring`，数字、官方来源和核对日期都在数据文件里 | `src/domain/jlptScore.ts`、`src/domain/examScoring.ts` |
| 考试日程 | 每门考试的 `/{exam}/schedule`（日本考区），日程、报名期、费用、官方来源和核对日期都在数据文件里，未公布的写明未公布。2027 年 7 月 4 日的 JLPT 由日本国际交流基金会悉尼办事处公布，日本国内日程以 JEES 公布为准 | `src/domain/examDates.ts` |

仅推广已核实来源与讲解质量的内容。不要承诺整站永久免费、全部题目未见过或未开放考试的发布日期。

## 新考试要让搜索和 AI 回答引用到，需要做的事

1. 在 `src/domain/exams.ts` 登记考试和状态。`sitemap.xml`、`/llms.txt`、页脚和已开放考试的列表都从这里生成。
2. 在 `src/domain/examScoring.ts` 与 `src/domain/examDates.ts` 加数据：题数、时间、合格线、日程、报名期、费用、官方来源链接和核对日期。每个数字都要在官方网站上看到原文，未公布的写明未公布，不沿用往年数字。
3. 在四种语言的 `messages/*.json` 里补 `examScoring.{exam}`（第一段直接回答最常见的误解）、`seo.examScoring.{exam}`、`examSchedule.{exam}`、`seo.examSchedule.{exam}` 和 `play.exams.{exam}`，新用到的科目名、表头和表名补在对应命名空间下。
4. 考试开放时改 `status`，并改写 `examScoring.{exam}.faq` 里“现在还不能练习”的问答，在 `src/seo/llms.ts` 写明哪些免费、哪些付费。
5. 考试开放后运行 `pnpm share:cards`，把新图登记到 `src/seo/shareImages.ts`。链接分享到聊天和社交平台时，每门考试、每种语言各用一张图。
6. 官方规则或日程变化时更新数据和核对日期。IT Passport 的三个领域计划从 2027 年 4 月起改变，届时复核页面，并核对 `src/domain/exams.ts` 里的科目划分。
7. 跑 `src/domain/examScoring.test.ts`、`src/domain/examDates.test.ts`、`src/seo/examScoringPage.test.ts`、`src/seo/examSchedulePage.test.ts`、`src/seo/llms.test.ts`、`src/seo/shareImages.test.ts`、`src/app/sitemap.test.ts`。
