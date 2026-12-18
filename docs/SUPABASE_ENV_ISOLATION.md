# Supabase 生产、预览与开发数据库隔离及轮换手册

本文档说明 gokaku.me 防止预览或开发环境误连生产 Supabase 数据库的代码防线、上线前置条件、Vercel 分环境配置、独立测试库搭建以及分阶段凭据轮换与回退步骤。文档中全部使用占位符（如 `<prod-project-ref>`、`<preview-project-ref>`），严禁在代码、日志或文档中写入真实项目标识或密钥。

## 1. 入口盘点与统一校验规则

全站所有 Supabase 访问路径与后台写入脚本统一由 `src/auth/config.ts` 校验，校验失败时在构造客户端或发出任何 HTTP 请求前立即抛出脱敏的 `SupabaseConfigError`：

| 类别 | 入口文件 | 校验行为 |
| --- | --- | --- |
| 环境与目标库解析 | `src/auth/config.ts` | 统一解析运行环境、独立预期项目标识、目标 URL 与密钥层级/项目声明 |
| 服务端匿名/会话客户端 | `src/auth/server.ts`（`createSupabaseServer`、`fetchEnabledProviders`） | 登录发码、验证码校验、OAuth 探测与会话读取前必须通过 `supabaseConfig()` |
| 浏览器端访问边界 | `src/auth/config.ts`（`isBrowser` 检查） | 本项目无浏览器直连 Supabase 客户端；若在浏览器上下文调用配置解析，直接以 `browser_context_forbidden` 拒绝，防止通过浏览器可伪造字段绕过服务端校验 |
| Next.js 中间件/代理 | `src/proxy.ts`（`refreshSession`） | 刷新 `sb-*` Cookie 会话前先调用 `supabaseConfig()`；配置非法时零请求阻断 |
| OAuth 发起与回跳 | `src/auth/oauth.ts`、`src/auth/actions.ts`、`src/app/api/auth/callback/route.ts` | `startOAuth` 在 Vercel Production 固定回跳 `https://gokaku.me/api/auth/callback`，在 Preview / Development 拒绝回跳至 `gokaku.me`；回调路由在 `exchangeCodeForSession` 前完成目标库校验 |
| 服务端特权客户端 | `src/server/admin.ts`（`createServiceClient`） | 通过 `supabaseServiceConfig()` 同时校验环境、目标 URL、预期项目 ref 与 `SUPABASE_SERVICE_ROLE_KEY` |
| 后台触发音频工作流 | `src/admin/audio.ts`（`dispatchAudioGeneration`） | 仅在 Vercel Production（`VERCEL=1` 且 `VERCEL_ENV=production`）允许触发 GitHub Actions `audio-generate.yml`（`ref: main`），防止 Preview / 本地误触发生产任务 |
| CLI 写入与音频脚本 | `scripts/import-questions.ts`、`scripts/import-study.ts`、`scripts/generate-audio.ts` | 入口首行调用 `supabaseScriptConfig()`；校验失败立即退出 `1`，保证零网络请求、零数据库写入、零 TTS 调用与零 R2 上传 |
| 只读自检与构建门禁 | `scripts/check-supabase-env.ts`、`package.json`（`build`） | `pnpm check:supabase-env` 与 `pnpm build` 前置执行零网络脱敏检查；CI 与生产构建配置异常时直接阻断构建 |
| GitHub Actions 工作流 | `.github/workflows/{ci,content-import,audio-generate,db-migrate}.yml` | 生产工作流限定 `refs/heads/main`（含 `Migrate database` → `Import content` → `Generate audio` 自动 `workflow_run` 触发链，校验 `head_branch == 'main'`）且非 PR 事件，直接复用 GitHub `production` 环境既有 `secrets.SUPABASE_PROJECT_REF` 注入 `SUPABASE_PROD_PROJECT_REF` 与 `SUPABASE_TARGET_ENV=production`，无需改动线上 GitHub Secrets |

核心判定原则：

1. **绝不用 `NODE_ENV=production` 判定正式环境**：Vercel Preview 构建与本地 `NODE_ENV=production pnpm build` 的 `NODE_ENV` 均为 `production`。应用运行时仅在 Vercel 平台容器注入的不可继承系统变量 `VERCEL=1` 且 `VERCEL_ENV=production`（且非 `GITHUB_ACTIONS`）时认定为 `production`；即便本地通过 `vercel env pull --environment=production` 拉下了 `VERCEL_ENV=production`，因缺少 `VERCEL=1`，本地仍会以 `untrusted_production_runtime` 拒绝。
2. **防止「仅比较两个都可能被三环境同时继承的变量」**：在 Vercel 中，任一自定义环境变量若按默认同时勾选了 `Production, Preview, Development`，三个环境会拿到完全相同的值。因此代码**绝不仅比较 `NEXT_PUBLIC_SUPABASE_URL` 与某单一预期变量**，而是结合平台不可继承的 `VERCEL_ENV` 强制三重不变量：
   - 远程托管库 URL 必须严格匹配 `https://<project-ref>.supabase.co`（无端口、路径、查询参数或用户信息，拒绝相似伪装域名）。
   - `production`：生产基准标识取 `SUPABASE_PROD_PROJECT_REF`，未设置时取已有的 `SUPABASE_PROJECT_REF`（下文「生产基准标识」均按此解析，Vercel 与 CI 相同）；两者都缺失、同时设置但不相等、或与 `ref(URL)` 不符时一律拒绝。
   - `preview`（使用远程测试库时）：**必须同时存在**生产基准标识与 `SUPABASE_PREVIEW_PROJECT_REF`，且强制两者不相等及 `ref(URL) == SUPABASE_PREVIEW_PROJECT_REF`（缺少生产基准标识时报 `missing_prod_project_ref_for_nonprod` 拒绝）。
   - `development`（使用远程开发库时）：**必须同时存在**生产基准标识与 `SUPABASE_DEV_PROJECT_REF`，且强制两者不相等及 `ref(URL) == SUPABASE_DEV_PROJECT_REF`。
   - 由此可得：即便 Vercel 中所有自定义变量均被误勾为三环境共享，单一 `NEXT_PUBLIC_SUPABASE_URL` 也绝不可能同时满足 `production`（`U == P`）与 `preview`（`U == V` 且 `V != P`）或 `development`（`U == D` 且 `D != P`）。
3. **合法本地回环与无凭据样本模式**：
   - `development` 允许严格回环地址（`http://127.0.0.1:<port>`、`http://localhost:<port>`、`http://[::1]:<port>`），无需设置 `SUPABASE_DEV_PROJECT_REF` 或 `SUPABASE_PROD_PROJECT_REF`；`preview` 与 `production` 严禁回环地址。
   - `development`、`preview` 与非生产 `ci` 在所有 Supabase URL、密钥及当前非生产预期 ref 均为空时进入**无凭据样本模式**（返回 `null`，使用仓库 `samples/` 数据，不发任何请求；即使此时环境里继承了 `SUPABASE_PROD_PROJECT_REF` 也不影响样本模式）；部分配置缺失或 `production` 缺配置一律报错阻断，绝不静默降级。
   - **Preview 继承生产配置的过渡**：仅当 `VERCEL=1` 且 `VERCEL_ENV=preview`、未设置 `SUPABASE_PREVIEW_PROJECT_REF`、所有已设置的 Supabase URL 都等于生产基准标识对应的地址，且密钥层级正确、JWT 密钥的 `ref` 均为生产项目时，应用停用 Supabase（不构造客户端、不发请求）并使用 `samples/`。自检退出 `0`，输出 `target=disabled`、`notes=inherited_production_target_disabled` 和 `[supabase-env:warning]`。新式密钥不含 `ref`，只校验层级。缺少生产基准标识、URL 或密钥指向其他项目、密钥层级放错、已设置预览 ref 却指向生产时仍然失败。CLI 脚本与 `development` 不适用此过渡，继承生产配置时一律失败。
4. **兼容迁移自动触发链（`Migrate database` → `Import content` → `Generate audio`）**：
   - 当 `supabase/migrations/**` 变更合并入 `main` 时，`db-migrate.yml`（`push`）完成后依次通过 `workflow_run`（`head_branch == 'main'`，`GITHUB_REF == 'refs/heads/main'`）自动触发 `content-import.yml` 与 `audio-generate.yml`。三个工作流均运行于 GitHub `environment: production`，直接复用线上已有的 `secrets.SUPABASE_PROJECT_REF`、`secrets.SUPABASE_URL` 与 `secrets.SUPABASE_SERVICE_ROLE_KEY`，无需新增任何 GitHub Secret。导入与音频工作流的密钥只注入自检和实际脚本的 step，不放在 job 级 `env`。

## 2. 密钥校验能力与新式密钥边界

| 密钥类型 | 格式特征 | 离线可校验项 | 离线不可校验边界与防护措施 |
| --- | --- | --- | --- |
| 传统 JWT 密钥 | `eyJ...`（三段 Base64URL） | 校验结构合法性、`role`（防止把 `service_role` 放入 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 或把 `anon` 放入 `SUPABASE_SERVICE_ROLE_KEY`）、以及载荷中的 `ref` 项目声明（拦截跨项目混配密钥，拦截把云端项目 JWT 发往本地回环） | 本地 `supabase start` 演示 JWT 无 `ref` 声明（`iss=supabase-demo`），`pnpm check:supabase-env` 会标注 `*_key_has_no_embedded_project_ref` |
| 新式不透明密钥 | `sb_publishable_*`、`sb_secret_*` | 校验前缀对应的权限层级（严禁 `sb_secret_*` 出现在 `NEXT_PUBLIC_SUPABASE_ANON_KEY`，严禁 `sb_publishable_*` 出现在 `SUPABASE_SERVICE_ROLE_KEY`） | **重要限制**：新式密钥本身不包含项目 `ref` 声明，代码无法在离线状态下仅凭密钥字符串判断某个 `sb_secret_*` 属于哪个 Supabase 项目（自检输出会标注 `anon_key_has_no_embedded_project_ref` / `service_role_key_has_no_embedded_project_ref`）。URL + 独立 `SUPABASE_PREVIEW_PROJECT_REF` / `SUPABASE_DEV_PROJECT_REF` 仍能阻止请求发往生产域名；但为防止生产 `sb_secret_*` 作为请求头被发往测试库网关，必须在 Vercel / GitHub 按环境严格隔离密钥范围 |

## 3. 部署前置条件与安全上线顺序（防止正式站停摆）

`VERCEL_ENV=production` 强制要求生产基准标识与 `NEXT_PUBLIC_SUPABASE_URL` 一致。Vercel `Production` 已有正确的 `SUPABASE_PROJECT_REF` 时即可合并，无需先新增变量。按以下顺序操作：

1. **合并前核对 Vercel `Production` 的生产基准标识**（`SUPABASE_PROJECT_REF` 或 `SUPABASE_PROD_PROJECT_REF` 至少一个，值为生产项目 ref；建议补上后者以明确用途）：
   - 打开 Vercel 项目 `Settings -> Environment Variables`。
   - 如新增 `SUPABASE_PROD_PROJECT_REF`，值为生产 Supabase 项目的 20 位小写 project ref（只填 `<prod-project-ref>`，不要填完整 URL；该标识本身不是密钥，勾选 `Production` 或 `Production, Preview, Development` 均安全——在 Preview / Development 中它会作为强制不相等的生产黑名单基准，且不影响无凭据样本模式）。
   - 核对 GitHub 仓库 `Settings -> Environments -> production` 中已有 `SUPABASE_PROJECT_REF`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`（现有 `db-migrate.yml` 与 `content-import.yml` 已配置；`SUPABASE_URL` 须为 `https://<prod-project-ref>.supabase.co`）。
2. **收窄 Vercel 现有生产密钥与生产 URL 的作用域**：
   - 在 Vercel `Environment Variables` 中编辑现有的 `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`（以及仅生产使用的 `GITHUB_ACTIONS_TOKEN`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`CRON_SECRET`），将它们的 Environment 从 `Production, Preview, Development` 改为 **仅 `Production`**。
3. **配置 Vercel Preview 的目标模式（二选一）**：
   - **模式 A（无凭据样本模式，零额外数据库成本）**：Preview 不设置任何 `NEXT_PUBLIC_SUPABASE_*`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_PREVIEW_PROJECT_REF` 变量。Preview 构建自检会识别为 `environment=preview target=disabled`，免登录使用 `samples/` 题库渲染预览。
   - **模式 B（独立测试库模式）**：按第 5 节创建独立测试项目 `<preview-project-ref>` 后，确保 Preview 同时可见 `SUPABASE_PROD_PROJECT_REF=<prod-project-ref>`（用于证明测试库与生产库不相等），并在 Vercel 仅勾选 `Preview` 设置 `NEXT_PUBLIC_SUPABASE_URL=https://<preview-project-ref>.supabase.co`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`（测试库自己的密钥）及 `SUPABASE_PREVIEW_PROJECT_REF=<preview-project-ref>`。
4. **合并本分支到 `main` 并观察构建**：
   - **兜底保护**：生产基准标识缺失或与 URL 不符时，`pnpm build` 内置的 `scripts/check-supabase-env.ts` 也会在 **Vercel 构建阶段** 立即失败退出并输出 `[supabase-config:missing_expected_project_ref]` 或 `[supabase-config:project_ref_mismatch]`。Vercel 构建失败时不会切换线上流量，现有正式站 `gokaku.me` 保持原部署在线运行，不会出现无提示停摆。
5. **清理本地与工作区 `.env.local`**：
   - 注意仓库 `.worktreeinclude` 会把 `.env.local` 自动复制到新建的 Git worktree。收窄 Vercel 作用域后，清理本地所有工作区中曾由 `vercel env pull` 拉下的生产凭据，改为无凭据样本模式、本地 `supabase start` 回环配置或带 `SUPABASE_DEV_PROJECT_REF=<dev-project-ref>` 的独立开发库配置，并用 `pnpm check:supabase-env` 验证通过。

## 4. Vercel 与本地分环境设置矩阵

| 变量名 | Vercel `Production` | Vercel `Preview`（样本模式） | Vercel `Preview`（独立测试库） | 本地开发（回环 / 远程开发库 / 样本） |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<prod-project-ref>.supabase.co` | 不设置 | `https://<preview-project-ref>.supabase.co` | `http://127.0.0.1:54321` / `https://<dev-project-ref>.supabase.co` / 不设置 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 生产 anon / publishable key | 不设置 | 测试库 anon / publishable key | 本地演示 anon key / 开发库 anon key / 不设置 |
| `SUPABASE_SERVICE_ROLE_KEY` | 生产 service_role / secret key | 不设置 | 测试库 service_role / secret key（或留空） | 本地演示 service key / 开发库 service key / 不设置 |
| `SUPABASE_PROD_PROJECT_REF`（未设置时取 `SUPABASE_PROJECT_REF`） | `<prod-project-ref>` | 可选（不影响样本模式） | `<prod-project-ref>`（必填，证明与预览库不相等） | 回环与样本模式不设置；远程开发库必填 `<prod-project-ref>` |
| `SUPABASE_PREVIEW_PROJECT_REF` | 不设置 | 不设置 | `<preview-project-ref>` | 不设置 |
| `SUPABASE_DEV_PROJECT_REF` | 不设置 | 不设置 | 不设置 | 回环与样本模式不设置；远程开发库必填 `<dev-project-ref>` |
| `GITHUB_ACTIONS_TOKEN` | 仅 Production 设置 | 不设置 | 不设置 | 不设置 |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | 生产密钥 | 测试模式密钥或不设置 | 测试模式密钥（`sk_test_*`） | 测试模式密钥或不设置 |

## 5. 独立测试库（Preview / 远程 Dev）搭建步骤

1. 在 Supabase 创建独立非生产项目（区域建议同为 `ap-northeast-1`，命名区分 `gokaku-staging` 或 `gokaku-preview`，严禁导入任何真实用户或支付数据）。
2. 用 Supabase CLI 将仓库 `supabase/migrations/` 推送至该测试项目：
   ```bash
   supabase link --project-ref <preview-project-ref>
   supabase db push --linked
   ```
3. 在测试项目的 Supabase Dashboard `Security Advisor` 确认所有表 RLS 均已开启、无高危告警。
4. 导入仓库题库与学习词条到测试项目（显式声明 `preview` 目标环境）：
   ```bash
   SUPABASE_TARGET_ENV=preview \
   SUPABASE_PROD_PROJECT_REF=<prod-project-ref> \
   SUPABASE_PREVIEW_PROJECT_REF=<preview-project-ref> \
   NEXT_PUBLIC_SUPABASE_URL=https://<preview-project-ref>.supabase.co \
   SUPABASE_SERVICE_ROLE_KEY=<preview-service-key> \
   pnpm import:questions

   SUPABASE_TARGET_ENV=preview \
   SUPABASE_PROD_PROJECT_REF=<prod-project-ref> \
   SUPABASE_PREVIEW_PROJECT_REF=<preview-project-ref> \
   NEXT_PUBLIC_SUPABASE_URL=https://<preview-project-ref>.supabase.co \
   SUPABASE_SERVICE_ROLE_KEY=<preview-service-key> \
   pnpm import:study
   ```
5. 在测试项目的 `Authentication -> URL Configuration` 中：
   - `Site URL` 设为测试预览域名（不要填 `https://gokaku.me`）。
   - `Redirect URLs` 仅配置 Vercel Preview 通配地址（如 `https://*-<vercel-scope>.vercel.app/api/auth/callback`）与本地 `http://localhost:3000/api/auth/callback`，绝不添加 `https://gokaku.me/**`。

## 6. 密钥依赖全量清单

轮换任何生产 Supabase 凭据前，必须同步核对以下全部消费方：

| 凭据名称 | 所在平台与环境 | 依赖的功能或任务 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel `Production` | 全站登录、OAuth 回调、中间件会话刷新、服务端题库/模拟考/权限读取（注意 `NEXT_PUBLIC_*` 变更后需重新构建部署） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel `Production` | 登录发码、验证码校验、OAuth 探测与回调、`src/proxy.ts` 会话刷新 |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel `Production` | 付费题与模拟卷服务端读取、`free_exam_runs` 原子占用、`/api/audio/[audioId]` 鉴权、`/api/stripe/webhook` 写入 `entitlements`、`/api/cron/schedule`、`/api/cron/study-reminder`、`/api/reminders/unsubscribe`、`/api/ai/followup`、`user_attributions`、`/admin/*` 后台 |
| `SUPABASE_PROD_PROJECT_REF` 或 `SUPABASE_PROJECT_REF` | Vercel `Production` | 生产构建与运行时目标库一致性校验 |
| `SUPABASE_URL` | GitHub Secrets（`production` environment） | `.github/workflows/content-import.yml`、`.github/workflows/audio-generate.yml`、`.github/workflows/db-migrate.yml` 目标库交叉核验 |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets（`production` environment） | `.github/workflows/content-import.yml`（题目与学习材料导入）、`.github/workflows/audio-generate.yml`（读取待合成脚本） |
| `SUPABASE_PROJECT_REF` | GitHub Secrets（`production` environment） | `.github/workflows/db-migrate.yml`、`content-import.yml`、`audio-generate.yml` 独立目标库标识 |
| `SUPABASE_ACCESS_TOKEN`、`SUPABASE_DB_PASSWORD` | GitHub Secrets（`production` environment） | `.github/workflows/db-migrate.yml`（`supabase link` 与 `supabase db push`） |

## 7. 生产备份核验步骤（切换与轮换前必做）

实际执行云端配置修改或密钥轮换前，站长先完成以下备份与基线核验：

1. **核验自动备份与时间点恢复（PITR）**：
   - 登录生产 Supabase Dashboard -> `Database -> Backups`，确认最近一次每日备份状态为成功（或 PITR 最新可恢复时间点在当前时刻数分钟内）。
2. **记录只读业务基线**：
   - 在生产后台或 SQL Editor（只读查询，不导出明文隐私到代码库）记录当前核心表行数基线：`profiles`、`entitlements`、`free_exam_runs`、`mock_exam_sessions`、`questions`（`is_active = true`）、`study_plans`。
   - 检查 `Security Advisor` 与 `Performance Advisor` 当前无新增异常。
3. **确认无正在运行的写入作业**：
   - 打开 GitHub Actions，确认 `Migrate database`、`Import content`、`Generate audio` 当前无运行中的任务。

## 8. 分阶段密钥轮换方案（站长确认后另行执行）

由于历史 Vercel 配置曾将 `SUPABASE_SERVICE_ROLE_KEY` 与 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 同时暴露给 `Preview` 与 `Development` 范围，完成第 3 节的环境隔离与第 7 节的备份核验后，由站长确认并在低峰期按以下阶段轮换：

### 阶段 A：创建新密钥并切换生产写入方（零停机并行过渡）

1. 在生产 Supabase Dashboard -> `Project Settings -> API Keys` 创建新的 Secret key（`sb_secret_...`）与（如需同时轮换公开键）新的 Publishable key（`sb_publishable_...`），此时**暂不撤销**旧密钥。
2. 更新 Vercel `Production` 环境变量（确认仅勾选 `Production`）：
   - 将 `SUPABASE_SERVICE_ROLE_KEY` 更新为新 Secret key。
   - 如一并轮换公开键，将 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 更新为新 Publishable key。
3. 更新 GitHub `Settings -> Environments -> production` 中的 `SUPABASE_SERVICE_ROLE_KEY` 为同一新 Secret key。
4. 在 Vercel 触发一次 `Production` 重新部署（Redeploy），确认构建日志中 `[supabase-env:ok] mode=app environment=production target=hosted` 通过。

### 阶段 B：生产功能回归核验

1. 访问 `https://gokaku.me` 验证：
   - 免登录免费练习、第 01 套学习模式与听力音频（`/api/audio/[audioId]` 返回 302 签名 URL）正常。
   - 邮箱验证码登录、OAuth 登录回调、已登录态刷新与通行证权益读取正常。
   - `/admin` 后台统计页读取正常。
2. 在 GitHub Actions 手动对 `main` 触发一次只检查无变更音频的 `Generate audio`（`keys` 填单个已存在音频 ID，确认脚本读取生产库成功且 `0 generated, 1 unchanged, 0 failed`）。
3. 若 `SUPABASE_DB_PASSWORD` 或 `SUPABASE_ACCESS_TOKEN` 也曾被拉取到本地或非生产环境，在 Supabase Dashboard 重置数据库密码 / 重新签发个人或组织 Access Token，并同步更新 GitHub `production` environment 中的 `SUPABASE_DB_PASSWORD`、`SUPABASE_ACCESS_TOKEN`。

### 阶段 C：停用并撤销旧密钥

1. 在 Supabase Dashboard `Logs -> API Gateway` 观察至少 15～30 分钟流量，确认无新部署仍在使用旧密钥后，在 `Project Settings -> API Keys` 将旧 Secret / legacy `service_role` 密钥停用（Deactivate / Revoke）。
2. 若轮换了公开 anon key，确认新构建已全量生效且旧静态缓存过期后再停用旧 anon key。

## 9. 验证旧凭据已失效

旧密钥撤销后，在本地终端以不落历史记录的方式执行只读验证（切勿将真实密钥直接写在明文命令行历史中）：

```bash
read -r -s OLD_KEY
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "apikey: ${OLD_KEY}" \
  -H "Authorization: Bearer ${OLD_KEY}" \
  "https://<prod-project-ref>.supabase.co/rest/v1/questions?select=id&limit=1"
unset OLD_KEY
```

验收标准：

- 返回状态码必须为 `401`（或 `403`），绝不能返回 `200`。
- 本地及 Preview 环境运行 `pnpm check:supabase-env` 均通过且不指向生产库。
- 生产核对第 7 节记录的核心表行数基线无异常波动，Stripe Webhook 最近事件无 `503` / `500` 失败。

## 10. 故障回退步骤

1. **Vercel 构建阶段自检失败**：
   - 线上现有生产部署未受影响；根据 Vercel 构建日志中的 `[supabase-config:<code>]` 代码修正 Vercel 对应环境的变量名、作用域或项目 ref 后重新部署。
2. **合并后新部署出现运行时异常**：
   - 在 Vercel `Deployments` 页面对上一个健康的 Production 部署执行 **Instant Rollback**（回滚前确认 Vercel `Production` 下的 `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY` 仍指向有效生产凭据）。
3. **停用旧密钥后发现遗漏消费方**：
   - 若处于刚停用（Deactivated）窗口，可在 Supabase `API Keys` 临时恢复或将漏改的一处（Vercel `Production` 或 GitHub `production` Secret）补更为新密钥并重跑失败任务（如在 Stripe Dashboard 重放失败的 Webhook 事件），确认恢复后再彻底删除旧密钥。
