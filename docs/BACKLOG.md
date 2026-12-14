# 待办

按顺序推进。每项一个分支和一个 PR。标「等站长」的项由站长处理，其余可自动推进。

## 已完成

- [x] 登录：账户页邮箱验证码登录和退出，`proxy` 刷新会话（分支 `feat/auth`）。
- [x] 日语界面（`ja`）与语言优先级顺序（`en` / `ja` / `zh` / `vi`）。
- [x] 题库读库、服务端 `hasAccess()` 权限检查、做题记录同步（`attempts`）与云端错题本（未登录继续用本地数据）。
- [x] 付费：`/pricing` 三档定价页、Stripe Checkout、Customer Portal、`/api/stripe/webhook` 幂等写入 `entitlements` 以及账户页会员状态（JST 显示）。
- [x] 三套主题系统（`zen` / `pop` / `arcade`）、手绘矢量达摩图标与带文字标签的桌面/移动端导航。
- [x] 管理后台：质量雷达、手动开通权限、Excel (`.xlsx`) 导入以及 IG/YouTube 社媒内容工坊。
- [x] 模拟考试：按官方科目与时间限时作答、交卷后推定计分（按 `jlpt.jp/guideline/results.html` 核对）及持久化成绩页。
- [x] 考试日期和报名期限页（`/[locale]/jlpt/schedule`）：以 JEES 官方公告为准，按 JST 显示并标明时区；2027 年未公布时明确标示。
- [x] 成绩分享卡：刷题结果页与模拟考试成绩页均可生成品牌成绩卡并下载 PNG 或分享。
- [x] 听力签名音频接口（`/api/audio/[audioId]`）：校验 `hasAccess()` 后返回有时效的 Cloudflare R2 签名 URL。
- [x] 生产库已执行现有迁移（`supabase/migrations`）。
- [x] 独立登录页（`/[locale]/login`）、Node 版本约束（`.nvmrc` + `package.json` `engines`）以及认证/计费 E2E 测试（`e2e/auth.spec.ts`、`e2e/billing.spec.ts`）。
- [x] 学习资料体系（高频词汇、原创语法清单、教材分课、个人学习统计、R2 MP3 音频上传与后台管理）。
- [x] 题库与模拟卷扩充：N5–N1 合计 680 题、35 篇阅读/语法文章、21 套模拟卷（含 2016–2024 年 N2 真题归类标签 `tags`）及标准 CSV 归档。

## 待做

- JEES 公布 2027 年第 1 回日程后更新 `src/domain/jlptSchedule.ts`。
- [ ] 清理主目录（`feat/growth-ux-perf-optimization`）未提交的 Umami 草稿（`src/analytics/{client,server,utm}.ts`、`AnalyticsTracker`、layout 里的 Umami 脚本和各组件的 `trackEvent` 调用）。原因：站长 2026-12-11 决定统计只用 PostHog；草稿与已合并的 PR #57 同名文件冲突，留着会让那条分支合并时覆盖或打乱 PostHog 埋点。时机：该分支的会话停止后再清，避免打断正在进行的工作。
- [ ] 在 PostHog 搭漏斗看板：着陆（`$pageview`）→ 试玩（`trial_answered`）→ 注册（`signed_up`）→ 发起结账（`checkout_started`）→ 付款（`purchase_completed`），并按 `source` / `country` 拆分。原因：前端的步骤（着陆、试玩、点击购买）只有 PostHog 有，数据库漏斗（`/admin/growth`）从注册才开始；两者合起来才能看出流失发生在注册前还是注册后。时机：上线后积累 1～2 周数据，否则样本太少看不出结论。
- [ ] 多考试上线时为新考试补埋点：所有事件带 `exam` 属性，等待名单用 `track("waitlist_joined", { exam })`。原因：按考试售卖通行证后，要能分别看每门考试的转化，用等待名单人数决定先补哪门题库（见 `docs/MULTI_EXAM_PLAN.md` 2.5）。
- [ ] 薄弱题型卡片加 TOEIC：按 Part 统计（现在从题号只能拿到 LIS/REA），并补 Part 名称文案。原因：#71 只做了 JLPT，数据结构已留好位置。
- [ ] 模拟考试成绩页加「练这个 Part」链接。原因：增长计划里的一项，#78 没做，因为当时 #66 还没合并。
- [ ] TOEIC 免费模拟考试次数查询（`src/server/mockAccess.ts` 按 exam 过滤）补测试，并检查第 01 套音频放行时停用的模拟卷不算数。原因：#66 复核留下的未测项。
- [ ] 定价页 TOEIC 文案：现在写了题库里没有的 Part 1，「全部考试」套餐文案仍是 JLPT 的。时机：TOEIC 正式收费前。
- [ ] 首页考试卡片：日语界面主按钮在首屏之下，「近日公開」标签对比度偏低（#65 复核）。
- [ ] 学习计划云端同步、薄弱题型卡片的登录态流程只在单元测试和测试库里验证过，没在真实数据库的浏览器里走过。上线后用测试账号走一遍。
- [ ] 提醒邮件已知小缺口：发信中途进程崩溃时这个用户当天收不到；离线时改的计划会覆盖另一台设备之后的修改。只少发、不多发，先观察。

## 以后（触发条件出现时再做）

- [ ] Cookie 同意框与 PostHog Cookie 模式：开始投放广告、需要广告像素或转化回传时加同意框，PostHog 改为 `cookieless_mode: "on_reject"`。在那之前保持 cookieless（决定见 `AGENTS.md`「统计和归因」）。
- [ ] 未登录访客跨天 A/B 测试：每周独立访客达到数千、开始做首页等实验时，用自有第一方 Cookie 记实验分组，不改 PostHog 的 cookieless 模式。

## 等站长

- [ ] AI 讲解追问：#74、#76 已于 2026-12-14 用 Jamie-233 账号合并，数据库开关 `ai_followup_enabled` 已是 true，但 Vercel 没有 `AI_API_BASE_URL` / `AI_API_KEY` / `AI_MODEL`，所以功能实际关闭。站长决定暂不上线。上线时要：填这三个变量（可选两个单价变量，不填则每天 200 次封顶），并把 #83 删掉的隐私政策「AI 追问」条款加回来。
- [ ] 错题本筛选后「开始复习」仍复习全部错题（#78），确认是否要按题型复习。
- [ ] 主目录 `gokaku` 的 103 个未提交文件已过时（内容都已在 main 或被取代），确认后归档或丢弃。
- [ ] 在 Stripe Dashboard 提交身份与网站审核材料后切入 Live 支付密钥并写入 Vercel Production。
- [ ] 在 Supabase 后台轮换旧的 service role key。
- [ ] Google、Facebook 登录的 OAuth 密钥。
- [ ] Supabase 后台 Authentication → Email Templates → Magic Link 模板加入 `{{ .Token }}`，否则邮件里只有链接没有验证码。
- [ ] Supabase 后台配置自定义 SMTP；默认发信每小时只有少量额度。
- [ ] N3、N2 等级别的原创题目和听力音频。
- [ ] 确认是否允许自动部署生产环境。
