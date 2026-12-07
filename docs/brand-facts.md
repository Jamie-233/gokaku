# 品牌事实表（对外口径）

对应 `docs/opus-review-result.md` 第四节。对外写介绍、投稿、回答 AI 和社区提问时，只用这里的口径。数字都标了取数日期，过期前要重新取数。

| 项目 | 对外口径 | 依据 |
| --- | --- | --- |
| 官方账号 | YouTube：https://www.youtube.com/@gokakume（2026-12-07 创建，品牌频道，归属站长 Google 账号）；X：https://x.com/gokakume（2026-12-07 用 support@gokaku.me 创建）；Reddit：https://www.reddit.com/user/gokakume/（2026-12-07 站长注册）| 首页 Organization `sameAs` |
| 站点名 | gokaku.me | `src/seo/site.ts` |
| 品牌写法 | zh：Gokaku（gokaku.me）— 带多语解析的 JLPT 刷题网站，可免费试做；ja：Gokaku（gokaku.me）— 解説付きの JLPT 問題演習サイト（無料問題あり）；en：Gokaku (gokaku.me) — JLPT practice with explanations, free to start；vi：Gokaku (gokaku.me) — Luyện đề JLPT có giải thích, bắt đầu miễn phí | 站长 2026-12-07 确认（终审第二节第 8 条） |
| 已上线考试 | JLPT N5–N1 | sitemap |
| 筹备中考试 | TOEIC、IT Passport、英検（即将上线，尚无题目） | 首页道场 |
| 界面语言 | 英语（默认）、日语、中文、越南语 | `src/i18n/languages.ts` |
| 免登录可做 | 首页试玩题、免费题、题目全部为免费题的模拟考试（未登录不保存成绩） | 站长 2026-12-07 确认；`src/server/mockActions.ts` |
| 需要登录 | 云端做题记录、云端错题本、付费题目和付费模拟考试 | AGENTS.md |
| 模拟考试 | 每级 3 套，题型和题数按官方构成；学习模式和实战模式（听力只播一次） | `src/content/examBlueprint.ts`，PR #28、#29 |
| 价格（线上，2026-12-07 读取 gokaku.me/pricing） | 月付 $7.99 / ¥1,200 / ¥58 / 199,000₫；年付 $49 / ¥7,400 / ¥348 / 1,199,000₫；终身早鸟 $59（原价 $119）/ ¥8,800（原价 ¥17,800）/ ¥428（原价 ¥858）/ 1,490,000₫（原价 2,990,000₫） | 线上价格页，与 Stripe 价格元数据一致 |
| 早鸟名额 | 共 100 名，2026-12-07 已认领 1 名 | 线上价格页 |
| 题库规模（2026-12-07 生产库快照） | 在用题目 N5 229、N4 271、N3 314、N2 602、N1 304，共 1,720 题；词汇 170 条、语法 75 条；模拟考试 15 套 | 生产库计数 |
| 计分 | 0–180 分，各级合格线和分项基准分以 JLPT 官方为准 | `docs/PLAN.md` |

不要对外使用"完全免费""免费刷题"作为主卖点，用"可免费开始 / free to start"。
