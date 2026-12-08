# 搜索收录基线（2026-12-07）

对应 `docs/opus-review-result.md` 的 P0-1。数据由 Claude 在站长的 Google 账号下通过浏览器读取，截至 2026-12-07（JST）。

## Google Search Console

- 资源：网域资源 `sc-domain:gokaku.me`，已验证。
- Sitemap：`https://gokaku.me/sitemap.xml`，2026-12-03 首次提交；2026-12-07 重新提交，发现 92 个 URL（上次读取时为 88 个）。
- 索引覆盖（GSC 最后更新 2026-12-04）：

| 状态 | 页数 | 来源 |
| --- | --- | --- |
| 已编入索引 | 37 | |
| 已抓取，尚未编入索引 | 175 | Google 系统，首次检测 2026-12-05 |
| 被 noindex 排除 | 27 | 网站 |
| 网页会自动重定向 | 2 | 网站 |

- "已抓取，尚未编入索引"的样例都是核心页：`/ja/jlpt/n4`、`/jlpt/n4/vocab`、`/jlpt/n4/grammar`、`/zh/jlpt/n1/vocab`、`/vi/jlpt/textbooks` 等。站点 12 月初才上线，这一类通常会在几周内随抓取逐步收录，需要按周复查，不要据此下结论。
- 搜索表现：12-02 到 12-05 共 1 次点击。

## Bing Webmaster Tools

- 2026-12-07 用站长的 Google 账号登录，从 GSC 导入 `https://gokaku.me/`（只导入本站，没有导入账号下的其他站点），并授予 Bing 只读访问 Search Console 数据的权限。
- 已提交 `https://gokaku.me/sitemap.xml`，状态"处理中"。Bing 提示数据最多 48 小时后出现。

## 每周复查

- 从 2026-12-14 起，每周的 GSC 与 Bing 索引数据记录在后台 `/admin/schedule` 的"SEO 索引巡检"任务里（每周一自动生成清单），不再追加到本文件。
- P0 Gate 的"核心公开 URL 100% 已编入"以 GSC 为准；noindex 的 27 页需要逐个确认是否本来就该排除（账户、登录、后台等）。

基线：

| 日期 | GSC 已编入 | GSC 未编入 | Bing 已发现 |
| --- | --- | --- | --- |
| 2026-12-07 | 37 | 204 | 处理中 |
