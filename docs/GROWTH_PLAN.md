# 留存功能规划：学习计划、薄弱点分析、AI 讲解追问

本文只是规划，不含实现。价格、免费额度、成本和模型选择按站长"默认值你先决定"（2026-12-14）全部采用推荐默认值，标为"已采用（默认，站长可改）"；只有 AI 服务商配置和隐私政策措辞仍是站长操作。

## 现状盘点（避免重复造轮子）

| 已有 | 位置 | 与本规划的关系 |
| --- | --- | --- |
| 考试倒计时 | `src/components/ExamCountdown.tsx`、`src/domain/jlptSchedule.ts`（`nextJlptExam()`） | 只覆盖 JLPT 官方日期，用户不能填自己的考试日；学习计划复用它的日期计算和卡片样式 |
| 每日卡片 | `src/components/DailyCard.tsx`：`GoalRing`、连续天数（`Flame`）、待复习数链接到错题本 | 每日目标固定为 `DAILY_GOAL = 10`（`src/practice/progress.ts`）；学习计划只把这个常量换成按计划算出的值 |
| 本地进度 | `src/practice/progress.ts` 的 `Progress`（`localStorage`）：`reviews`、`days`（每日题数）、`xp`、`goal: Level`、`solved`、`stamps`；`dayStreak()`、`answeredToday()`、`dueReviews()` | `goal` 已经是"目标级别"，但没有考试日期；薄弱点的本地版可基于 `reviews` 的 `section`、`misses` 计算 |
| 云端记录 | `attempts` 表（`question_id`、`is_correct`、`source`、`mock_session_id`，RLS 仅本人可读）；`src/server/attempts.ts`（`recordAttempt`、`mergeLocalAttempts`、`loadCloudMistakes`） | 薄弱点的云端版直接聚合 `attempts` join `questions`，不新增记录表 |
| 个人统计 | `src/components/PersonalStatsCard.tsx` + `loadPersonalStats()`（`src/server/studyContent.ts`）：7 天柱状图、模拟考试成绩、本地进度上传 | 薄弱点卡片放在它下方，沿用 `DailyBars` 的容器样式 |
| 错题本 | `/[locale]/mistakes`、`MistakesBoard.tsx`、`ReviewRunner.tsx` | 薄弱点的"去练习"可以落到错题本按题型筛选 |
| 邮件 | `src/server/scheduleNotify.ts` 通过 Resend（`RESEND_API_KEY`、`RESEND_FROM`）只给站长发**排期/巡检**提醒（`ADMIN_NOTIFY_EMAIL`），由 `/api/cron/schedule` 触发 | 给学习者发提醒可以复用 Resend 调用方式和 cron 入口，但收件人、退订、频率都是新逻辑 |
| LLM | `package.json` 和 `.env.example` 中**没有** LLM 依赖或密钥 | AI 追问接站长自选的 OpenAI 兼容 Chat Completions 接口，服务端环境变量 `AI_API_BASE_URL`、`AI_API_KEY`、`AI_MODEL` |
| 权限 | `hasAccess()`；AGENTS.md 规定"按题型的得分分析需要通行证" | 薄弱点分析的完整版必须走 `hasAccess()`，免费版范围见功能二的决策 |

进行中的 PR：#61（TOEIC 按 Part 练习）、#66（TOEIC 模拟考试按 section/Part 正确率）、#64（TOEIC 价格页）、#65（首页考试选择卡）。#66 已经在做"按 Part 正确率"，薄弱点分析要复用它的分类口径；#65 改首页布局，学习计划卡片的插入位置要在它合并后再定。本规划的实现 PR 都应在 #61、#65、#66 合并后基于 `main` 开分支。

## 功能一：学习计划和每日提醒

### 用户看到什么
- 首页 `ExamCountdown` 卡片多一个"设定我的考试"入口（考试、级别/分数目标、考试日期）。JLPT 默认带出 `nextJlptExam()` 的官方日期，用户可以改；TOEIC 没有固定日期，必须手填。
- 设定后，`DailyCard` 的 `GoalRing` 分母从固定 10 变成"今日目标 N 题"，环下方文字变为"距考试 X 天 · 今日目标 N 题"。没设定计划时保持现状（10 题）。
- 首页不向无记录新用户展示全零卡片（AGENTS.md 规定），计划卡在用户设定后才出现。
- `/account` 页新增"学习提醒"开关（默认关）和提醒时间（按用户时区的整点）。开启后每天在该时间若当日未达标，收到一封邮件："今天还差 N 题，距考试 X 天"，带一键退订链接。
- 考试日之后计划自动进入"已结束"状态，卡片提示更新考试日期。

### 每日目标算法（建议，需站长确认）
`dailyTarget = clamp(ceil(剩余待练题数 / max(剩余天数 - 复习缓冲天数, 1)), 下限, 上限)`。剩余待练题数 = 目标考试/级别在用题数 - 已做过（`solved`）题数；复习缓冲默认 7 天；下限 5、上限 40。纯函数放 `src/practice/plan.ts`，有单元测试。

### 数据形状
- 本地：`Progress` 增加可选字段 `plan: { exam: ExamId; level: string; examDate: string; createdAt: number } | null`，`parseProgress()` 兼容旧数据，`version` 不变。
- 云端 migration `study_plans`：`user_id uuid primary key references auth.users on delete cascade`、`exam text`、`level text`、`exam_date date`、`reminder_enabled boolean default false`、`reminder_hour smallint check (between 0 and 23)`、`timezone text`、`unsubscribe_token uuid default gen_random_uuid()`、`updated_at timestamptz`。RLS：本人 select/insert/update；cron 用 service role 读取。
- migration `reminder_sends`：`user_id`、`sent_on date`、主键 `(user_id, sent_on)`，只有 service role 可读写，保证一天最多一封。

### 服务端边界
- 计划读写用 server action（`src/server/planActions.ts`），校验 exam/level 在 `src/domain/exams.ts` 登记、日期在未来 2 年内。
- 提醒由 Vercel cron 每小时触发 `/api/cron/study-reminder`，用 `CRON_SECRET` 校验（与现有 `/api/cron/schedule` 一致），按 `reminder_hour` + `timezone` 选人，查当日 `attempts` 计数，未达标才发；用 `reminder_sends` 的 `insert … on conflict do nothing` 原子占位。
- 邮件发送抽出 `src/server/email.ts`（Resend 调用），`scheduleNotify.ts` 改用它，不复制代码。日志不输出邮箱。
- 邮件正文按用户界面语言从 `messages/*.json` 取文案。

### 风格一致
复用 `ExamCountdown` 的卡片结构和 `CalendarDays` 图标、`DailyCard` 的 `GoalRing`（只改分母）、`card` 工具类和 `--surface-*`/`--text-*` 变量；表单控件沿用 `AccountPanel` 已有样式；吉祥物用 `WasureSays` 在达标时说一句话。

### 验收标准
- 未设定计划：首页、`DailyCard` 与当前 `main` 完全一致。
- 设定 JLPT N3、考试日 30 天后、剩余 300 题：今日目标为 `plan.ts` 计算值，`GoalRing` 分母同步变化，单测覆盖边界（当天、已过期、已全部做完）。
- 未登录用户计划只存本地；登录后同步到 `study_plans`，换设备可见。
- 提醒：同一用户同一天最多一封；已达标不发；退订链接无需登录即可关闭提醒；四种语言文案 key 一致。
- 三套主题下截图无写死颜色。

### 不做什么
不做推送通知/PWA、短信、LINE；不做按周的详细课表；不做多场考试并行计划（一个用户一份计划）。

### 决策
1. 提醒邮件对免费用户开放。已采用（默认，站长可改）：开放（留存功能，成本只有 Resend 额度）。
2. Resend 额度：已采用（默认，站长可改）：先用现有账号，日发送量超过免费额度再升级。
3. 每日目标下限/上限/复习缓冲：已采用（默认，站长可改）：5 / 40 / 7 天。
4. 提醒发件地址：已采用（默认，站长可改）：新建 `study@gokaku.me`（需站长在 Resend 验证该地址）。
5. 隐私政策补充"学习提醒邮件"条款。站长操作：`/privacy` 措辞由站长审定。

## 功能二：薄弱点分析

### 用户看到什么
- 首页 `PersonalStatsCard` 下方（登录用户）新增"薄弱题型"卡：最多 3 行，每行是"题型/Part 名称 · 最近 N 题正确率 · 去练习"按钮。按钮直达该级别该科目的练习（JLPT 为 `/jlpt/[level]/...` 对应 section；TOEIC 为 #61 的 Part 练习页），并带上"只练错题/未做题"的参数。
- 错题本页顶部出现同样的题型筛选标签，点击只看该题型错题。
- 模拟考试结果页（#66 的按 Part 正确率）在最低的 Part 旁加"去练这个 Part"。
- 样本不足（某题型少于 10 题）时该行显示"再做 X 题后分析"，不下结论。

### 判定规则（建议）
近 30 天、每个题型至少 10 次作答；按正确率升序取最低的 3 个，且正确率低于该用户整体正确率 10 个百分点以上才算"薄弱"。题型粒度：JLPT 用 `section`（VOC/GRA/REA/LIS），若题目有子题型字段则细到子题型；TOEIC 用 Part。

### 数据形状
- 不新增记录表。新增 SQL 函数或服务端聚合：`attempts` join `questions`（exam、level、section、子题型）按题型分组，输出 `WeakSpot = { exam; level; section; subtype: string | null; attempts: number; accuracy: number }`。
- 若聚合性能不够，再加 migration 建索引 `attempts (user_id, answered_at desc)`，不预先加。
- 本地版（未登录）：基于 `Progress.reviews` 的 `section` 和 `misses` 只给出"错题最多的题型"，不显示正确率。

### 服务端边界
- `loadWeakSpots()` 放 `src/server/weakSpots.ts`，只读当前用户的 `attempts`（service client 加 `user_id` 过滤，或 RLS 下的用户 client）。
- 按 AGENTS.md，按题型的得分分析需要通行证：完整列表在服务端先过 `hasAccess()`；无通行证时服务端只返回免费范围（见待决事项），不能把完整结果发给前端再隐藏。
- "去练习"只给链接，不新建出题接口；题目权限仍由现有练习页的 `hasAccess()` 和 `is_free` 控制。

### 风格一致
卡片用 `card` + `PersonalStatsCard` 的 `rounded-xl border-[var(--border-subtle)] bg-[var(--surface-subtle)]` 内框；正确率条复用 `DailyBars` 的 `bg-brand-500` / `bg-[var(--border-subtle)]` 色条；图标用 lucide `Target`（已在 `PersonalStatsCard` 引入）；无通行证时用价格页已有的锁定提示样式。

### 验收标准
- 纯函数 `pickWeakSpots(rows)` 有单测：样本不足、全部高于阈值（显示"暂无明显薄弱项"）、并列排序稳定。
- 无通行证用户的网络响应中不含超出免费范围的数据（用测试或 network 面板检查）。
- 点击"去练习"进入的题目范围与该题型一致；TOEIC Part 口径与 #66 一致。
- 新用户/无记录不显示该卡片。

### 不做什么
不做知识点级（单个语法点）分析；不做跨用户的题目难度校准；不做自动生成练习题（只引导到已有题）。

### 决策
1. 免费用户可见范围：已采用（默认，站长可改）：免费用户看到"最弱的 1 个题型 + 去练习"，通行证用户看到全部和正确率数值。
2. 判定阈值：已采用（默认，站长可改）：30 天、10 题、低于整体 10 个百分点，上线后看 PostHog 点击率调整。
3. 子题型字段：已采用（默认，站长可改）：第一版只用 section/Part（子题型需改 CSV 格式和 `docs/QUESTION_FORMAT.md`，是内容工作量）。

## 功能三：AI 讲解追问

### 用户看到什么
- 练习页（`PracticeSession.tsx`）和错题本作答后，解析区（`Markup` 渲染的 explanation 下方）出现"还有疑问？问问 AI"按钮。点开后是一个输入框（最多 300 字）和发送按钮，回答以流式显示在解析下方，最多保留本题 3 轮对话。
- 回答使用用户界面语言；回答下方小字标明"AI 生成，可能有误"并提供"反馈有误"按钮。
- 免费额度用完后按钮变为"免费次数已用完"，并显示付费引导（额度、周期和付费形式见待决事项）。
- 模拟考试实战模式交卷前不出现该按钮。

### 数据形状
- migration `ai_followups`：`id bigint identity`、`user_id uuid references auth.users on delete cascade`、`question_id text references questions`、`locale text`、`question text`、`answer text`、`model text`、`input_tokens int`、`output_tokens int`、`flagged boolean default false`、`created_at timestamptz default now()`。RLS：本人 select；insert/update 只由 service role（服务端写入，用户不能伪造用量）。
- 用量额度用 `count(*) where user_id = ? and created_at >= 当天 JST 0 点` 计算，加索引 `(user_id, created_at desc)`。

### 服务端边界
- 路由 `/api/ai/followup`（POST，流式响应），流程：登录检查 → 题目权限检查（`is_free` 或 `hasAccess()`）→ **确认该用户已作答此题**（`attempts` 中存在该 `question_id`，或本地作答时由服务端 `checkAnswer` 签发的短时凭证），保证答案和解析不在作答前泄露 → 额度检查 → 从数据库取题干、选项、正确答案、解析拼 prompt → 调用 `AI_API_BASE_URL` 的 Chat Completions 接口 → 写入 `ai_followups`。
- 题目内容一律从服务端数据库取，不信任前端传来的题干或解析。
- AI 服务商由站长自选（已定，站长确认），不绑定某一家：服务端用 `fetch` 调用任意 OpenAI 兼容的 Chat Completions 接口，不新增 SDK 依赖。`AI_API_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 只在服务端使用，加入 `.env.example`。实现见 PR #74。
- 功能开关：`app_settings`（已有表，`20261207010000_app_settings.sql`）的 `ai_followup_enabled` 由 #74 的 migration `20261214130000_enable_ai_followup.sql` 设为 `true`；`AI_*` 环境变量未配置时功能仍关闭，按钮不渲染、接口返回 404。
- system prompt 限定只回答与本题相关的语言学习问题，拒绝无关请求；日志只记 token 数，不记用户输入。

### 风格一致
按钮用解析区已有的次要按钮样式；输入框和回答气泡用 `--surface-subtle`、`--border-subtle`、`--text-primary`；回答头部放 `WasureFace`（吉祥物"讲解"表情），与 `WasureSays` 的对话气泡一致；解析语言提示复用 `explanationIn` 的样式。

### 验收标准
- 开关关闭（默认）时页面与当前 `main` 一致，接口 404。
- 未作答直接请求接口返回 403，响应不含答案或解析。
- 无通行证用户请求付费题返回 403。
- 超出免费额度且无付费权限返回 402，付费用户超出公平使用上限返回 429，界面均显示对应文案（四种语言）。
- 回答语言与界面语言一致；`ai_followups` 记录 token 用量；`/admin` 可看到当日总调用数和 token 数（可放到后续 PR）。

### 不做什么
不做通用聊天机器人；不做跨题的长期对话记忆；不让 AI 改写或生成题库内容；不在未作答时提供提示。

### 决策
已定（站长确认）：AI 讲解追问有免费额度，超出额度后需要付费。


1. 免费额度次数：已采用（默认，站长可改）：每个登录用户 3 次。
2. 重置周期：已采用（默认，站长可改）：每天按 JST 0 点重置（与 `answeredToday()` 的日界一致）。
3. "付费"的含义：已采用（默认，站长可改）：包含在现有考试通行证内（通行证用户每天 30 次作为公平使用上限），不另售加购包；若以后单独售卖，需新增 scope 并经 Stripe webhook 写入 `entitlements`。
4. 服务商和模型：已定（站长确认）：由站长自选，通过 `AI_API_BASE_URL` 和 `AI_MODEL` 配置；已采用（默认，站长可改）：先选成本较低的小模型，质量不够再换。
5. 成本上限：已采用（默认，站长可改）：按 `AI_INPUT_PRICE_PER_MTOK` / `AI_OUTPUT_PRICE_PER_MTOK`（每百万 token 价格）计算全站每日花费，上限约合 $5/天；未设置价格时退回全站每天 200 次请求（站长确认）。超出后全站降级为"今日已用完"。
6. 提问原文保存：已采用（默认，站长可改）：保存 90 天。站长操作：隐私政策补充说明的措辞由站长审定。
7. 站长操作：选定服务商，在 Vercel 配置 `AI_API_BASE_URL`、`AI_API_KEY`、`AI_MODEL`（以及价格变量）；`ai_followup_enabled` 已由 migration 打开，配好变量即上线。

## 实施顺序

每个 PR 可以单独合并，从小到大：

| # | PR | 依赖 | 是否需要站长先决定 |
| --- | --- | --- | --- |
| 1 | `feat(plan): derive the daily target from the exam date`：`src/practice/plan.ts` + `Progress.plan` 本地字段 + `ExamCountdown` 设定入口 + `DailyCard` 分母 | 无（#65 合并后定首页位置） | 否，用已采用的默认值，常量集中一处便于调整 |
| 2 | `feat(plan): sync study plans to the cloud`：`study_plans` migration（含 RLS）+ server action + 登录同步 | 1 | 否 |
| 3 | `refactor(email): extract the Resend sender`：`src/server/email.ts`，`scheduleNotify.ts` 改用 | 无 | 否 |
| 4 | `feat(plan): send daily study reminder emails`：`reminder_sends` migration、cron、退订、账户页开关 | 2、3 | 否；上线前站长需验证发件地址、审定隐私条款 |
| 5 | `feat(stats): show weak question types`：`pickWeakSpots()` + `loadWeakSpots()` + 首页卡片，免费范围按已采用默认值在服务端裁剪 | #66 合并（TOEIC Part 口径） | 否；TOEIC 部分等 #66 |
| 6 | `feat(mistakes): filter mistakes by question type and link from weak spots` | 5 | 否 |
| 7 | `feat(ai): answer follow-up questions on explanations behind a disabled flag`：依赖、`ai_followups` migration、`/api/ai/followup`、界面、额度 | 无（技术上）；`app_settings` 开关默认关 | 可以在开关关闭、无密钥的状态下先开发并合并；规则已采用，额度和周期做成常量；**打开开关**前站长需配置密钥并审定隐私条款 |
| 8 | `feat(admin): show AI follow-up usage`（#76） | 7 | 否 |

1～8 现在都可以开发。上线前的站长操作只有：验证 `study@gokaku.me` 发件地址（4）、审定隐私政策措辞（4、7）、配置 `AI_*` 环境变量（7）。
