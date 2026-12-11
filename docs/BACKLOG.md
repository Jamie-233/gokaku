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

- 暂无阻塞的研发待办（JEES 公布 2027 年第 1 回日程后更新 `src/domain/jlptSchedule.ts`）。

## 以后（触发条件出现时再做）

- [ ] Cookie 同意框与 PostHog Cookie 模式：开始投放广告、需要广告像素或转化回传时加同意框，PostHog 改为 `cookieless_mode: "on_reject"`。在那之前保持 cookieless（决定见 `AGENTS.md`「统计和归因」）。
- [ ] 未登录访客跨天 A/B 测试：每周独立访客达到数千、开始做首页等实验时，用自有第一方 Cookie 记实验分组，不改 PostHog 的 cookieless 模式。

## 等站长

- [ ] 在 Stripe Dashboard 提交身份与网站审核材料后切入 Live 支付密钥并写入 Vercel Production。
- [ ] 在 Supabase 后台轮换旧的 service role key。
- [ ] Google、Facebook 登录的 OAuth 密钥。
- [ ] Supabase 后台 Authentication → Email Templates → Magic Link 模板加入 `{{ .Token }}`，否则邮件里只有链接没有验证码。
- [ ] Supabase 后台配置自定义 SMTP；默认发信每小时只有少量额度。
- [ ] N3、N2 等级别的原创题目和听力音频。
- [ ] 确认是否允许自动部署生产环境。
