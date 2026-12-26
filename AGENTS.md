# AGENTS.md — gokaku.me

gokaku.me 是多语言备考站。当前工作看 `docs/BACKLOG.md`，对外口径看 `docs/brand-facts.md`。旧规划、交接和审查记录只提供历史背景，不代表当前功能、授权或待办。考试状态和免费策略以 `src/domain/exams.ts` 为准，题库格式见 `docs/QUESTION_FORMAT.md`。

## 产品要点
- 首页一眼要看出是备考网站，概念是“每天 10 题，饿扁忘题怪”。首屏只有一个主按钮，选考试和级别后直接做 10 题。整页跟着一个“当前考试”走：怪兽嘴里只放这门考试的一个零食，例题、按钮和选择器同步变化。规则在 `src/domain/currentExam.ts`：先看地址里的 `?exam=&level=`，再看上次打开的考试，最后取该语言 `orderedExams()` 里第一门已开放的考试。日语首页先列面向日本考生的考试（目前为 TOEIC），其他语言先列 JLPT。未开放的考试标“准备中”且不可点。新增考试按 `docs/ADDING_AN_EXAM.md` 操作，不改首页组件。首页是静态页，每小时重新生成一次：服务端不读 Cookie 和地址参数，登录状态、上次的考试和 `?exam=&level=` 都在浏览器端读取；数据库出错时保留上一次生成的页面。JLPT 按级别与科目，TOEIC L&R 按 Part。直接访问考试内页时以 URL 为准，导航、错题、复习、学习统计与薄弱项按考试隔离。除首页展示顺序外，不要按界面语言推断考试、国籍或付费意愿。
- 界面与解析支持英语、日语、中文、越南语。语言在 `src/i18n/languages.ts` 登记，新增语言按 `docs/ADDING_A_LANGUAGE.md` 操作。
- 免登录可用免费练习、解析、本地错题本和第 01 套学习模式。云端记录与实战需要登录。
- 错题按 4 小时、1 天、3 天、7 天复测，每次到期后答对进一步，四次后移出，答错回到第一步。登录与未登录用同一规则（`src/practice/progress.ts`）。未登录时的复测阶段和到期时间在登录同步时写入 `review_checkpoints`（本人只读，仅 service role 写入），之后的作答从该阶段继续推算，不补造答对记录。
- JLPT 免费用户每级可用第 01 套实战一次。第 02、03 套、无限实战和完整题型分析按权限开放。通行证按考试售卖，不承诺覆盖未上线的考试。价格和名额以实际结账配置为准。
- TOEIC 当前免费，登录后实战不限次，按 Part 的分析免费。不要套用 JLPT 的次数或付费提示。
- 题目须原创。可查阅公开知识点，不复制、改写或还原试题。AI 起草的题目和解析单独提 PR，须经站长审核后合并。来源存疑时保留追溯信息，按 `docs/CONTENT_RULES.md` 复核。

## 技术栈
- Next.js（App Router）+ TypeScript（strict）+ Tailwind CSS
- 多语言：next-intl，路由形如 `/[locale]/jlpt/[level]/...`，locale 取自 `src/i18n/languages.ts`
- 数据库和认证：Supabase（Postgres + Auth：Google、Facebook、邮箱验证码）
- 音频存储：Cloudflare R2。付费音频只通过有时效的签名 URL 提供。`/api/audio/[audioId]` 每次都做权限检查，签名时间按整点对齐（`src/server/audioCache.ts`），同一小时内签出相同的 URL，浏览器缓存 302 到整点、缓存音频 2 小时，重播不重复下载。
- 支付：Stripe（Checkout + Webhook）。权限只由 webhook 写入，前端不能直接改。
- 部署：Vercel。函数区域在 `vercel.json` 固定为 `hnd1`（东京），与 Supabase（ap-northeast-1）同区，不要删除。DNS 在 Cloudflare，记录设为 DNS only（灰色云朵）。

## URL 和目录约定
- 考试用子目录区分：`/jlpt/...`，以后是 `/toeic/...`、`/itpassport/...`、`/eiken/...`。不要用子域名。
- 级别统一小写：`n5`～`n1`。
- 题目 ID 格式：`{PREFIX}-{SECTION}-{NNNN}`，文章/音频组 `{PREFIX}-{SECTION}-G{NNN}`，词条 `{PREFIX}-WORD-{NNNN}` / `{PREFIX}-GRAM-{NNNN}`，模拟题 `{mock 前缀}-{NN}`。前缀、级别、科目都在 `src/domain/exams.ts` 登记，数据库约束（`supabase/migrations/20261211000000_multi_exam_constraints.sql`）与之一致，`tests/db/examConstraints.test.ts` 检查两边不走样。
  - JLPT：前缀为大写级别，例如 `N3-VOC-0001`、`n3-01`；SECTION ∈ `VOC`（文字・語彙）| `GRA`（文法）| `REA`（読解）| `LIS`（聴解）
  - IT Passport：`ITPASS-STR-0001`、`itpassport-01`，级别统一为 `all`
  - TOEIC：`TOEIC-LIS-0001`、`toeic-01`，级别统一为 `all`
  - 英検：`EIKEN-PRE2-REA-0001`、`eiken-pre2-01`，级别 ∈ `3` | `pre2` | `pre2plus`（準2級プラス）| `2` | `pre1` | `1`
- 音频文件名与题目或音频组 ID 一致，例如 `N3-LIS-0001.mp3`。R2 中按 `audio/{exam}/{level}/{listening|reading|vocabulary|grammar|words|examples}/{ID}.mp3` 分目录存放，路径由 `src/audio/keys.ts` 的 `audioObjectKey()` 统一生成，上传时只按文件名命名。
- 题目源文件放在 `content/{exam}/{level}/*.csv`，例如 `content/jlpt/n3/voc.csv`。

## 内容流程（题目更新）
- 写题、改题和组模拟考试按 `docs/CONTENT_RULES.md`（题库生成规则）。每套模拟考试必须与官方构成一致（`src/content/examBlueprint.ts`），`mocks.csv` 由 `pnpm build:mocks` 生成。
- 题目以仓库中的 CSV 为准。流程：修改 CSV → 提 PR → CI 校验 → 合并到 `main` → 自动导入生产数据库。
- CI 校验（`pnpm validate:content`）至少检查：必填字段、`answer` 在 1～4、ID 格式和唯一性、`group_id` 指向的 passage 存在、引用的音频在 R2 中存在（有 `transcript` 的听力组除外，它们的音频在合并后自动生成）。校验失败不能合并。
- 导入（`pnpm import:questions`）按题目 ID 做 upsert，**不能删除后重建**。
- 题目永不物理删除。不再使用的题设 `is_active = false`，以保证用户的做题记录、错题本和成绩不失效。
- mp3 不提交到 Git，单独上传到 R2，文件名与 ID 对应。听力组（`transcript`）、阅读文章（`body`）、单词（读音）和词汇/语法例句的音频由 `pnpm generate:audio` 从数据库自动生成，规则集中在 `src/audio/`（话者标签、各级别停顿、键名）。音频 ID：听力 `{audio_id 或 passage ID}`，阅读 `{passage ID}`，单词 `{词条 ID}`，例句 `{词条 ID}-EX{n}`，例如 `audio/jlpt/n5/examples/N5-WORD-0001-EX1.mp3`。生成的对象带 `fingerprint` 元数据，脚本不变就不重新生成；后台手动上传的 mp3 带 `origin=manual`，不会被覆盖。
- 在 Supabase Studio 里直接改的内容，必须同步回 CSV，否则下次导入会被覆盖。
- 管理后台 `/admin`（不带语言前缀，界面固定中文；导入在 `/admin/import`）：仅 `profiles.role = admin` 可见，上传同一格式的 CSV，校验通过后按 ID upsert。后台导入的题不在仓库里，ID 不要和 `content/` 中的题重复，否则下次 CI 导入会覆盖。

## 权限模型
- `entitlements` 表：user_id × scope（`all` | `exam:{exam}` | `level:n3` | `level:eiken:pre2` | `mock:n3-01` | `mock:toeic-01` …；`exam:{exam}` 覆盖该考试全部级别和模拟题，`level:` 只用于多级别考试，JLPT 保持旧写法 `level:n3`）× expires_at（单次永久购买为 null）
- 所有付费内容的访问检查都在服务端做，统一调用 `hasAccess(user, scope)`，不要分散写判断逻辑。
- 免费题由题目的 `is_free` 字段控制。免费模拟考试是每个级别的第 01 套（`src/domain/mockAccess.ts`），其中题目的听力音频对所有人开放（`src/server/audioAccess.ts`）。
- 收费考试中免费用户的实战模式次数记录在 `free_exam_runs`（主键 user_id × exam × level，每门考试的每个级别各一次，只有 service role 可读写），开始实战时用 `insert … on conflict do nothing` 原子占用，插入成功才开始；查询失败或没有 service client 时拒绝。

## 数据安全
- Supabase 的**所有表都必须开启 RLS**，新表在同一个 migration 里同时写好 policy。
- 用户只能访问自己的学习和购买记录。购买权益本人只读。
- 付费题目的题干、选项、答案和解析不能通过 anon key 直接查询，只能经服务端在 `hasAccess()` 检查后返回。
- 正确答案和解析在用户作答之前不发送到前端。
- `entitlements` 只允许 service role（Stripe webhook）写入。
- 不在日志中输出个人信息、token 或支付信息。

## 编码规则
- 代码中不要写任何注释（包括行注释、块注释、JSDoc、TODO），配置文件和 workflow 也一样。代码要靠清晰的命名和结构自解释。
- 不要写与项目无关的描述：代码、文档、提交信息和 PR 里都只写与本项目直接相关的内容，不加示例性说明、闲聊或通用教程式文字。
- 界面上的所有文字都放进 `messages/{en,ja,zh,vi}.json`，不要写死在组件里。所有语言文件的 key 必须一致。
- 解析（explanation）每种语言一列 `explanation_{语言代码}`，数据库存在 `question_explanations` 表（每题每种语言一行）。读者语言没有解析时依次回退到英语、任意已有语言，并在界面上标明解析语言。不要在代码里写死语言列表。
- 日语文字要保证字体能正确显示假名和汉字；振り仮名用 `<ruby>`。
- 中文标题字体由 `/heading-zh.woff2` 在构建时生成，只含 `src/fonts/headingZh.ts` 所列文案用到的字，新的中文大标题要放进这些命名空间。
- 字体必须能正确显示越南语的声调符号。
- 数据库结构变更一律用 Supabase migration 文件，不要手动改线上库。
- 服务端密钥（Stripe、R2、Supabase service role）只在服务端使用，永远不要以 `NEXT_PUBLIC_` 开头。
- 不要随意引入新依赖。确实需要时，在 PR 里说明理由以及为什么现有依赖不够用。

## 界面
- 移动端优先：所有页面先按手机屏幕设计和测试，再适配桌面。
- 主题系统：支持 `zen`（默认，和风手账）、`pop`（达摩波普）、`arcade`（暗夜街机深色）三套可切换主题（配置见 `src/theme/themes.ts`）。所有页面和组件必须使用 `src/app/globals.css` 中的主题语义变量（`--surface-*`、`--text-*`、`--border-*`、`--highlight-*`）和 `card` / `pop` 工具类，禁止写死仅适配浅色或单一风格的 `bg-white`、`text-ink-900`、`border-ink-900`。
- 导航栏（桌面顶栏和移动端底栏）必须同时展示图标和清晰文字标签，不做纯图标盲猜入口。底栏固定为首页、考试、今日题、错题、我的，主题切换在页脚和账户页。
- 吉祥物是橙色小怪兽「ワスレ」（专吃忘掉的题，中文界面叫「忘题怪」）。胖瘦只表示进度，一处只画一个，不并排展示。插画不用红点，饭团和便当上用芝麻。品牌图标与吉祥物（`src/app/icon.svg`、`src/app/[locale]/jlpt/icon.svg`、`src/components/Logo.tsx`、`src/components/wasure/`、`src/assets/wasure/`）统一使用矢量 SVG，不引入位图自动描边 SVG。全站图标用不带考试文字的中性版，各考试页面用该考试的图标。品牌主色为橙色（`--color-brand-*`），合格印章保持红色（`--color-stamp-*`）。
- 考区首页避免向无记录的新用户展示全零的空统计条，进度卡在产生学习记录或夜间提示时再呈现。
- 做题和听力页面要能单手操作，按钮足够大。
- 答题后的讲解统一用 `src/components/practice/AnswerNotes.tsx`：显示考点例句，讲解里出现的词库词条可以点开详情（`src/study/answerTerms.ts`）。考点由题目标签 `point:{词条 ID}` 指定，没有标签时按正确答案匹配词库。手机上讲解可以收起。
- 每日任务先出没做对过的题，并保留每级第 03 套模拟卷（`RESERVED_MOCK_SET`）不出，让学习者至少有一套没见过的卷子；已到期的复习题除外。扩大保留范围前先跑 `src/study/dailyTaskSupply.test.ts`，听力和阅读在模拟卷以外的题很少。
- 音频播放器支持暂停、拖动进度和重播。例外：模拟考试的实战模式按正式考试，听力音频只播放一次，不能暂停、拖动、重播或调速。
- 模拟考试分学习模式和实战模式（`src/domain/mockMode.ts`）。实战模式每个科目按 `EXAM_STRUCTURE` 的官方时间单独计时，服务端在 `started_at` + 该级别总时长 + 宽限期之后不再接受提交的答案，只计入科目结束时保存的答案。

## 统计和归因
- 首次访问由 `src/proxy.ts` 写入 `gk_ft` Cookie（首次来源：UTM、来源网站、着陆页、Vercel 判定的国家/地区代码，不含身份标识，90 天）。新用户注册时写入 `user_attributions` 表（仅 service role 写入），结账时写入 Stripe Checkout metadata。
- 做完 N2 水平诊断后由 `/api/diagnostic/finish` 写入 `gk_n2` Cookie（完成日期、来源活动、语言，不含身份标识，90 天），并按天累计到 `diagnostic_finish_counts`；登录或开始结账时写入 `account_diagnostics`。未认领的 Cookie 带一次性随机凭据，认领或退出登录后移除；数据库只在 `diagnostic_finish_claims`（仅 service role 可读写）存其 SHA-256 摘要，保证一次诊断最多关联一个账号。实付和退款记录在 `purchases`。计数表和 `purchases` 仅 service role 可读写，`account_diagnostics` 本人只读。`profiles.is_test = true` 的账号不计入诊断完成数。
- 渠道和国家对比看 `/admin/growth` 的"按来源渠道""按国家/地区"表（以数据库为准）；页面行为漏斗看 PostHog。新增埋点用 `src/analytics/client.ts` 的 `track()`，服务端用户事件用 `captureUserEvent()`，事件名用 `snake_case`。
- 站长访问不计入统计：打开过 `/admin` 的浏览器会在本地写入 `gk_analytics_off`，之后不加载 PostHog；服务端事件经 `captureUserEvent()` 跳过 `profiles.role = admin` 的账号。新增服务端用户事件一律用 `captureUserEvent()`。
- PostHog 前端用 cookieless 模式，不弹 Cookie 同意框（2026-12-11 站长确认）。cookieless 的匿名标识每天轮换、不带 GeoIP；国家看 Vercel Web Analytics、Stripe 账单国家和 `user_attributions.country`，已登录用户的留存按用户 ID 计算，不受影响。只有出现以下需求时才重新评估：对未登录访客做跨天 A/B 测试或回访分析（优先用自有第一方 Cookie 记分组，仍不需要同意框）；开始投放广告并需要广告平台像素或转化回传（此时必须加 Cookie 同意框，PostHog 改为 `cookieless_mode: "on_reject"`）。

## 时间和时区
- 数据库统一存 UTC。
- 考试日期、报名期限、会员到期时间对用户统一按 JST（Asia/Tokyo）显示，并标明时区。

## 测试
- 单元测试（必须有）：分数计算和合格判定、`hasAccess()`、Stripe webhook 处理、内容校验和导入。
- E2E 测试（Playwright）：登录、刷题作答、模拟考试交卷、购买并开通权限（Stripe 测试模式）。
- 修 bug 时先补一个能复现该 bug 的测试。

## 不确定时
- 需求不明确时停下来询问，不要自己编造业务规则，例如价格、及格线、题型、考试日期、支付条件。
- 各考试的结构和计分规则以官方公布的信息为准；没有确认来源的内容不要写进页面。

## 完成标准
- 开工前明确目标行为和验收证据。区分本地测试、部署状态和实际用户结果，无法核实的指标标记为未知。改变业务规则或完成待办时同步更新对应记录。
- lint、typecheck、test、build 全部通过。
- 新增的界面文字所有已登记语言都已补齐。
- 涉及数据库的改动有 migration 和 RLS policy。
- 涉及环境变量的改动已同步 `.env.example` 和本文件。

## Git
- 提交信息用 Conventional Commits（feat / fix / chore / docs / refactor …），简短客观。
- 以仓库所有者本人的身份提交，不要用 agent 自己的作者信息。
- 不要直接推到 `main`：开分支 → 提 PR → CI 通过后合并。

## 多 Agent 协作
- 子 Agent 同时定义在 `.claude/agents/`（Claude Code）和 `.codex/agents/`（Codex），同名 Agent 的职责说明逐字一致，修改时两边同步：
  - `explorer`：只读调研，不改文件、不动 git。规划改动前用 `gh pr list --state open --json number,headRefName,files` 查开放 PR 是否改到同一文件，只返回文件路径、行号范围和冲突风险。
  - `reviewer`：只读审查，对比 `origin/main` 按严重度列出缺陷，重点核查 RLS 与 `hasAccess()`、答案不提前下发、`entitlements` 仅 service role 可写、零注释、四种语言 key 一致、三套主题的语义变量和 375px 移动端、热点文件改动、单测和 PGlite 测试覆盖。
  - `content-editor`：只改 `content/` 下的题库 CSV、`passages.csv`（含作为 TTS 脚本的 `transcript`）和 `mocks.csv`，不改前端和 migration；完成前必须通过 `pnpm validate:content --base origin/main` 和 `pnpm build:mocks --check`。
- 并行任务各用独立的 worktree 和分支。`.worktreeinclude` 列出新 worktree 需要复制的未跟踪文件（`.env.local`）。
- 热点共享文件 `messages/*.json`、`AGENTS.md`、`tests/db/rls.test.ts`：开工前确认没有开放 PR 在改；只做必要的最小改动；提交前用 `git merge-tree --write-tree origin/main HEAD` 确认与 `main` 无冲突。
- migration 文件名的时间戳必须晚于 `main` 上最新的 migration，且不能与开放 PR 中的 migration 重复。合并前 `main` 新增了 migration 时，把本分支的 migration 改名排到最后再合并：`supabase db push` 不会应用排在已上线版本之前的 migration，重复的版本号会导致生产迁移失败。

## 自动化部署（CI/CD）
- **Vercel 绑定 GitHub 仓库**：
  - 推送到 `main` → 自动部署到生产环境（gokaku.me）
  - 每个 PR → 自动生成预览环境（Preview URL）
- **GitHub Actions**：
  - `.github/workflows/ci.yml`：每个 PR 和推送到 `main` 时跑 lint、typecheck、test、内容校验、build，不通过就不能合并（在仓库设置里开启 branch protection）
  - `.github/workflows/db-migrate.yml`：`supabase/migrations/` 有变更并合并到 `main` 时，自动执行 `supabase db push` 到生产库
  - `.github/workflows/content-import.yml`：`content/` 有变更并合并到 `main` 时，自动执行 `pnpm import:questions` 导入生产库
  - `.github/workflows/audio-generate.yml`：内容导入成功后、每天一次（UTC 18:30）以及手动触发（可填 ID）时执行 `pnpm generate:audio --upload`，只生成缺失或脚本变化的音频
  - `.github/workflows/schedule-dispatch.yml`：每天 JST 08:00 和 20:00 及手动触发时调用 `/api/cron/schedule`，生成 `/admin/schedule` 的当日草稿并发送审核与发布提醒邮件；不自动发布到任何平台（未设置 `CRON_SECRET` 时安全跳过）
  - `.github/workflows/social-video.yml`：手动触发（可填日期、考试和语言）或 PR 改到 `src/social/` 时执行 `pnpm social:munch`，成片作为 artifact 保留 14 天；不发布到任何平台
  - `.github/workflows/social-video-daily.yml`：每天 JST 06:00 及手动触发时执行 `pnpm social:munch --upload`，把当天的短片存到 R2 `social/{日期}/munch/` 并写入 `social_videos`（仅 service role 可读写），供 `/admin/social` 的「一键发布」使用；随后调用 `/api/cron/social-publish`（`CRON_SECRET` 鉴权），把英语版公开发布到后台已连接的 YouTube 频道和 Instagram 账号（Reel），每个平台每天最多一条，未配置或未连接时跳过，两个平台互不影响，任一发布失败时任务失败。连接信息在 `social_accounts`，发布记录在 `social_posts`，两表仅 service role 可读写
  - `/api/cron/study-reminder`（`CRON_SECRET` 鉴权，需每小时调用一次，由站长添加 `.github/workflows/study-reminder-dispatch.yml`，写法同 `schedule-dispatch.yml`）：给 `study_plans.reminder_enabled = true` 且当地时间到达 `reminder_hour`、当日未达标的用户发学习提醒邮件（发件人 `study@gokaku.me`，`reminder_sends` 保证每人每天最多一封，退订走 `/unsubscribe?token=` 和 `List-Unsubscribe` 一键退订）。总开关是 `app_settings` 中 key 为 `study_reminders` 的行，默认没有这行即关闭，接口只返回 `enabled: false`、不发信。站长在 Resend 验证 `study@gokaku.me` 并审定隐私条款后，在 Supabase SQL Editor 执行 `insert into public.app_settings (key, value) values ('study_reminders', '{"enabled": true}') on conflict (key) do update set value = excluded.value;` 开启；把 `enabled` 改为 `false` 即关闭
- **环境变量**：
  - 运行时变量放在 Vercel 的 Environment Variables 里，Production 和 Preview 分开设置
  - Supabase 数据库按环境严格隔离（上线前置条件与轮换手册见 `docs/SUPABASE_ENV_ISOLATION.md`）：生产密钥与生产 URL 只允许勾选 Vercel `Production`，绝不能共享给 `Preview` 或 `Development`。服务端依托平台不可继承的环境标识（`VERCEL=1` + `VERCEL_ENV`）与独立项目标识交叉校验目标库（绝不用 `NODE_ENV=production`、URL 自身或仅比较两个都可能被三环境继承的变量）：生产基准标识用 `SUPABASE_PROD_PROJECT_REF`（未设置时取已有的 `SUPABASE_PROJECT_REF`，Vercel 与 CI 相同），预览独立测试库同时要求 `SUPABASE_PROD_PROJECT_REF` 与不相等的 `SUPABASE_PREVIEW_PROJECT_REF`（Preview 不配任何 Supabase URL/密钥时走无凭据样本模式；未设预览 ref 且继承的目标均确认为生产时停用 Supabase、改用样本并在自检中告警，其余错配仍失败），本地连远程非生产开发库同时要求 `SUPABASE_PROD_PROJECT_REF` 与不相等的 `SUPABASE_DEV_PROJECT_REF`（本地 `127.0.0.1` / `localhost` / `[::1]` 回环无需设置）。CLI 导入与音频脚本在 CI 中须显式传入 `SUPABASE_TARGET_ENV`（生产作业限 GitHub Actions `refs/heads/main` 非 PR 事件及 `main` 上的 `workflow_run` 链 `Migrate database` → `Import content` → `Generate audio`，脚本亦可读取 `SUPABASE_URL`）；本地临时直连生产执行脚本须一次性传入 `SUPABASE_CONFIRM_PROD_WRITE=<prod-ref>`，严禁写入 `.env.local`
  - CI 用的密钥放在 GitHub Secrets 里：`R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`（内容校验）；`SUPABASE_ACCESS_TOKEN`、`SUPABASE_DB_PASSWORD`、`SUPABASE_PROJECT_REF`（migration，亦传入内容导入与音频生成做目标库校验）；`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`（内容导入）；`GOOGLE_TTS_API_KEY`（音频生成，另需上面的 R2 和 Supabase 密钥）。migration、导入和音频生成的 job 使用 GitHub 的 `production` environment
  - 运行时变量见 `.env.example`
  - `GOOGLE_TTS_API_KEY` 用于生成音频：放在 GitHub 的 `production` environment secret、本地 `.env.local` 以及 Vercel 运行时环境变量（供 `/admin/tts` 在线合成并下载 MP3，仅服务端使用）
  - `NEXT_PUBLIC_POSTHOG_KEY`（PostHog 项目 key，`phc_` 开头，公开 key）和 `NEXT_PUBLIC_POSTHOG_REGION`（`us` 或 `eu`，默认 `us`）只在 Vercel Production 设置，Preview 和本地不设，未设置时不加载统计脚本、不上报事件。统计经 `/ingest` 代理转发，前端用 cookieless 模式（需在 PostHog 项目设置里开启 cookieless），服务端事件（`signed_up`、`checkout_started`、`purchase_completed`）以用户 ID 为 distinct_id，事件属性不含邮箱等个人信息
  - `GITHUB_ACTIONS_TOKEN`（fine-grained token，只授予本仓库的 Actions 读写权限）和 `GITHUB_REPOSITORY`（`owner/repo`）是 Vercel 运行时变量，只在服务端使用：`/admin/import` 导入成功后用它们触发 `audio-generate.yml`。未设置时后台改为显示要运行的命令
  - `CRON_SECRET`、`RESEND_API_KEY`、`RESEND_FROM`、`ADMIN_NOTIFY_EMAIL` 是可选的服务端定时发布与邮件提醒变量：`CRON_SECRET` 同时配置在 Vercel 与 GitHub `production` environment secret，用于鉴权 `/api/cron/schedule`；`RESEND_API_KEY`、`RESEND_FROM`、`ADMIN_NOTIFY_EMAIL` 配置在 Vercel 用于发送排期审核与发布提醒邮件
  - `YOUTUBE_CLIENT_ID`、`YOUTUBE_CLIENT_SECRET` 是 `/admin/social` 连接 YouTube 用的 Google OAuth 应用，只在 Vercel Production 设置，未设置时后台显示未配置、自动发布跳过。YouTube 授权用 `YOUTUBE_CLIENT_SECRET` 派生的密钥加密后存库，更换该密钥后需重新连接。设置步骤见 `docs/SOCIAL_DAILY.md`
  - `META_APP_ID`、`META_APP_SECRET`、`INSTAGRAM_LOGIN_CONFIG_ID` 是 `/admin/social` 连接 Instagram 用的 Meta 应用和登录配置（Instagram API with Unified Login），只在 Vercel Production 设置，与网站 Facebook 登录的应用分开。三者缺一时后台显示未配置、自动发布跳过。授权用 `META_APP_SECRET` 派生的密钥加密后存库，更换该密钥后需重新连接；会过期的授权由每日任务在到期前 30 天内续期。设置步骤见 `docs/SOCIAL_DAILY.md`
  - `AI_API_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 是 AI 讲解追问（`/api/ai/followup`）的服务端变量，接任意 OpenAI 兼容的 Chat Completions 接口（`{AI_API_BASE_URL}/chat/completions`，流式并读取 `usage`）。三者缺一或 `app_settings` 中 `ai_followup_enabled` 不为 `true` 时，按钮不渲染、接口返回 404。`AI_INPUT_PRICE_PER_MTOK`、`AI_OUTPUT_PRICE_PER_MTOK`（美元/百万 token）用于全站每日约 $5 的成本上限；未设置时改为按全站每日请求数封顶（`AI_FOLLOWUP_SITE_DAILY_REQUESTS`，`src/ai/followup.ts`）。额度：登录用户每天 3 次免费，持有该内容通行证每天 30 次，JST 0 点重置；提问原文和回答保存 90 天后清空，token 记录保留
  - 仓库里只提交 `.env.example`（列出变量名，不含值）
- **Preview 环境**用 Stripe 测试模式的密钥，绝不能连生产支付。
- 新增环境变量时，同步更新 `.env.example` 和本文件。

## 常用命令
- `pnpm dev` — 本地开发
- `NODE_ENV=production pnpm build` — 生产构建（显式指定 `NODE_ENV=production`，避免 shell 环境变量为 `development` 时构建报错）
- `pnpm lint` / `pnpm typecheck` / `pnpm test` — 提交前必须通过（CI 跑同样的命令）
- `pnpm check:supabase-env [--mode auto|app|script] [--json]` — 只读自检当前 Supabase 环境与目标库配置（零网络请求、输出脱敏；`pnpm build` 自动前置执行）
- `pnpm check:font-preloads [--dir <dir>]` — 检查构建后的各语言首页：预加载的字体文件不超过 8 个，阻塞渲染的 CSS 压缩后不超过 90 KB（CI 在 build 之后执行）。M PLUS Rounded 1c 的四个字重在 `src/app/fonts.ts` 里合并成一次调用，并设 `preload: false`：每个字重单独调用会把同一张日文分片表重复四遍，CSS 多约 85 KB；合并调用但不关预加载，日文分片会全部被预加载，手机首屏多下载约 4 MB
- `pnpm test:e2e` — Playwright E2E 测试
- `pnpm validate:content` — 校验 `content/` 下的题目 CSV；`--base <git-ref>` 检查已有 ID 未被删除，`--root <dir>` 指定其他内容目录
- `pnpm import:questions` — 把 `content/` 下的题目 upsert 到数据库
- `pnpm build:mocks [--sets 3] [--check]` — 按官方构成从题库组出每级的模拟考试并写入 `mocks.csv`；`--check` 不写文件，已上线考试缺套时退出非零
- `pnpm blind:review sheet|grade --mock n3-01` — 生成不含答案的模拟考试答卷供盲答复核，或把盲答结果与答案对比
- `pnpm social:daily [--date YYYY-MM-DD] [--exam toeic] [--level n3] [--out .social]` — 生成当天的社媒素材，考试按 `src/social/rotation.ts` 轮换，只推已开放的考试：小红书、Instagram、X 的题目图片，≤ 20 秒的听力短视频和各平台文案，写入 `.social/{日期}/`。需要 ffmpeg、Playwright Chromium、R2 凭据和网络（Google Fonts），用法和发布顺序见 `docs/SOCIAL_DAILY.md`
- `pnpm social:munch [--date YYYY-MM-DD] [--exam toeic] [--language en] [--level n2] [--question N2-GRA-0100] [--stills 0,5,11]` — 用同一套模板把当天的一道题生成英、日、中、越四条竖屏动画短片（ワスレ吃掉错误选项）和一条不带网址的小红书版，写入 `.social/{日期}/munch/`。考试按同一张表轮换，每门考试合格的题用完一轮之前不重复。`--stills` 只截指定秒数的画面。需要 ffmpeg、Playwright Chromium 和网络，不需要任何密钥；`--upload` 存到 R2 和 `social_videos`，按已用记录选题，需要 R2 和 Supabase 密钥
- `pnpm share:cards [--out <dir>]` — 按 `messages/` 的文案和首页插画生成链接分享图（首页和每门已开放的考试，每种语言各一张，1200×630），写入 `src/assets/share/`。改首页标语、零食或开放考试后运行。需要 Playwright Chromium 和网络（Google Fonts）
- `pnpm generate:audio [--kind listening|reading|word|example] [--level n3] [ID ...] [--upload]` — 从数据库读取内容，用 Google Cloud Text-to-Speech（Chirp 3 HD）生成音频。默认写入 `.audio/` 供试听；`--upload` 只生成 R2 中缺失或脚本已变化的音频并上传。ID 可以是音频 ID（如 `N5-WORD-0001-EX1`）或词条/文章 ID（包含其例句）
