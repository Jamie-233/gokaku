# JLPT 计分页转化

四个事件都经 `src/analytics/client.ts` 的 `track()` 上报，沿用 cookieless 模式。站长已排除的浏览器和未配置 `NEXT_PUBLIC_POSTHOG_KEY` 的环境不会上报。

| 事件 | 触发条件 | 属性 |
| --- | --- | --- |
| `scoring_page_viewed` | 进入计分页时记录一次，离开后再次进入重新计数 | `exam`、`locale`、来源字段 |
| `scoring_practice_clicked` | 计分页练习链接的 `onNavigate` 触发，跳转前重复点击同一目标只记一次 | 另加 `level`、`section` |
| `practice_first_answer` | 常规练习首次获得答题反馈 | 保留原有属性，直接进入的首轮练习附加所点的级别、科目和来源字段 |
| `practice_completed` | 一轮练习结束 | 同上，首次完整做完可用整组另筛选 `first_full_set = true` |

## 来源

`entry_page` 固定为 `jlpt_scoring`。仅当 `utm_source=x`、`utm_medium=organic_social`、`utm_campaign=jlpt_scoring_01` 和 `utm_content=question` 或 `utm_content=comparison` 四项各出现一次且完全匹配时，才填入对应的 `entry_source`、`entry_medium`、`entry_campaign`、`entry_content`。其他情况四项统一填 `untagged`。新增属性不包含检查器分数、判断结果、答案、原始网址、查询字符串或用户标识。PostHog 的自动页面属性和站点既有首次来源记录沿用现有配置。

来源只保留在当前页签的内存中。下一次路径变化必须与点击的练习目标一致。刷新、新标签打开、绕行其他页面、切换科目或语言、重做和重新生成题组都会丢失本次归因。新标签打开也不触发 `onNavigate`。错题、御神签、试答、模考及其他考试都不附加这些字段。

## 验收

1. 在本地使用样本题和模拟的 PostHog 接收端，带完整活动参数进入计分页，点击练习并答完一组。确认四个事件按顺序各出现一次，来源一致，新增属性仅包含允许的字段。
2. 刷新练习页或重做，确认练习完成事件不带 `entry_page`。用异常参数进入计分页，确认其来源归为 `untagged`。
3. 在 PostHog 观察正式流量时按表中顺序建立漏斗，第 3、4 步筛选 `entry_page = jlpt_scoring`，按 `entry_content` 拆分。检查首答和首次完整完成时分别查看两个事件。

事件次数会随重复访问累加。自动采集的 `$pageview` 单独统计。匿名访客标识每天轮换，跨日独立访客数可能重复计算同一人。

# JLPT 水平诊断漏斗

四个事件同样经 `src/analytics/client.ts` 的 `track()` 上报（cookieless，排除站长浏览器）。仅用于观察诊断进入、开测、完成与查看报告的漏斗转化；**选填的备考背景只存在用户本机 `localStorage`，不随任何事件上报**。

| 事件 | 触发条件 | 属性 |
| --- | --- | --- |
| `diagnostic_viewed` | 诊断页挂载时记录一次 | `exam`（`jlpt`）、`level`、`locale`、`diagnostic_version` |
| `diagnostic_started` | 用户点击“开始诊断”、“继续上次诊断”或“重新诊断” | `exam`、`level`、`locale`、`diagnostic_version`、`question_count`、`resumed` |
| `diagnostic_completed` | 回答完最后一题并生成报告时记录一次 | `exam`、`level`、`locale`、`diagnostic_version`、`question_count`、`correct_count`、`accuracy`、`elapsed_seconds` |
| `diagnostic_report_viewed` | 进入报告视图时（含完成后立即查看或点击“查看上次报告”） | `exam`、`level`、`locale`、`diagnostic_version`、`has_weak_section`、`missed_type_count` |

`diagnostic_version` 在 N2 18 题诊断为 `n2_v1`，其余级别 12 题诊断为 `std_v2`。

# JLPT 每日任务漏斗

三个事件同样经 `src/analytics/client.ts` 的 `track()` 上报（cookieless，排除站长浏览器），用于追踪每日任务的进入、开始/续做与完成闭环。

| 事件 | 触发条件 | 属性 |
| --- | --- | --- |
| `daily_task_viewed` | 计划页挂载且今日题组就绪时记录一次。页面跨过 JST 0 点后换成新一天的题组，按新的 `task_date` 再记录一次 | `exam`（`jlpt`）、`level`、`locale`、`task_date`（JST `YYYY-MM-DD`）、`question_count`、`weak_count`、`due_count`、`supplement_count`、`is_completed` |
| `daily_task_started` | 点击“开始今日任务”或“继续今日任务” | `exam`、`level`、`locale`、`task_date`、`question_count`、`daily_minutes`、`resumed` |
| `daily_task_completed` | 今日题组最后一道未答的题判分后立即记录一次，不必进入完成页。登录用户合并云端记录后题组才全部答完时，在合并时记录 | `exam`、`level`、`locale`、`task_date`、`question_count`、`correct_count`、`accuracy`、`elapsed_seconds` |

# 首次作答与回访

两个事件由 `src/analytics/retention.ts` 上报，读取本机保存的作答日期，`learner_day` 是距离首次作答的日本时间天数。同一浏览器同一天各最多一次，不含用户标识。D1、D7 的算法见 `docs/BACKLOG.md` 的“指标口径”。

| 事件 | 触发条件 | 属性 |
| --- | --- | --- |
| `learner_started` | 首次作答当天，任一写入本机学习记录的作答完成后，包括首页例题、水平诊断、每日任务、常规练习、错题复习和御神签 | `learner_day`（固定为 0）、`exam` |
| `learner_returned` | 首次作答次日及以后，打开页面、切换页面或切回标签页时 | `learner_day`、`exam` |
