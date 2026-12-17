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

仅推广已核实来源与讲解质量的内容。不要承诺整站永久免费、全部题目未见过或未开放考试的发布日期。
