# 待办

按顺序推进。每项一个分支和一个 PR。标「等站长」的项由站长处理，其余可自动推进。

## 已完成

- [x] 登录：账户页邮箱验证码登录和退出，`proxy` 刷新会话（分支 `feat/auth`）。

## 待做

- [ ] 做题记录同步（需要先导入题目到数据库并执行迁移，`attempts.question_id` 外键指向 `questions`）：登录后作答写入 `attempts`，首次登录把浏览器本地进度合并到云端。完成后刷题和错题本改为需要登录。
- [ ] 错题本读云端数据，未登录时继续用本地数据。
- [ ] 考试日期和报名期限页：日期以官方公布为准，按 JST 显示并标明时区。
  2026-12-04 查询 info.jees-jlpt.jp（jlpt.jp 维护中）：2026 年第 2 回 12 月 6 日实施，MyJLPT 成绩 2027 年 1 月下旬可查，2027 年的考试日期和报名期限尚未公布。JEES 公布 2027 年第 1 回日程后再做。
- [ ] 成绩分享卡：练习或模拟考试结束后生成可分享图片。
- [ ] 付费：Stripe Checkout 和 webhook 写入 `entitlements`（测试模式）。

## 等站长

- [ ] 生产库执行迁移（`supabase/migrations`）。
- [ ] 在 Supabase 后台轮换旧的 service role key。
- [ ] Google、Facebook 登录的 OAuth 密钥。
- [ ] Supabase 后台 Authentication → Email Templates → Magic Link 模板加入 `{{ .Token }}`，否则邮件里只有链接没有验证码。
- [ ] Supabase 后台配置自定义 SMTP；默认发信每小时只有少量额度。
- [ ] N3、N2 等级别的原创题目和听力音频。
- [ ] 推送仓库到 GitHub，绑定 Vercel 与 GitHub 仓库。
- [ ] 确认是否允许自动部署生产环境。
