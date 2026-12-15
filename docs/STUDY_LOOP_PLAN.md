# 学习闭环升级计划：SRS 智能复习 · 交互小测 · 每日备考计划

> 历史记录。当前工作看 [BACKLOG.md](BACKLOG.md)，产品与权限规则看 [AGENTS.md](../AGENTS.md)。旧计划不授予操作权限。

## 1. 背景与定位

对比通用语言学习产品（如 Busuu），`gokaku.me` 的核心优势在于**考场级全真模拟考试、多语深度解析与跨考试扩展能力**，而当前在日常留存与学习路径上存在三项高价值缺口：

1. 词库与语法仅有静态列表和基础翻卡，缺乏科学的**间隔重复（SRS）抗遗忘调度**；
2. 320 词、150 条语法及已合成的 Google Cloud TTS 音频尚未被**交互式小测（听音辨词、看义选词、例句/接续匹配）**盘活；
3. 用户进入级别页后需自行决定学习顺序，缺少根据**考试日期与每日可用时长**自动生成的**每日备考任务清单**。

本计划不引入重运维的社交社区或真人视频课，聚焦以上三项最贴合「应试提分 + ワスレ抗遗忘」的高 ROI 能力，分阶段落地。

---

## 2. 分期范围与具体效果

### 一期（本次落地，零数据库侵入、零冲突并行上线）

| 模块 | 核心实现 | 用户可见效果 |
| --- | --- | --- |
| **A. SRS 智能复习引擎** | `src/study/srs.ts` + `src/study/useStudySrs.ts` + `SrsReviewPanel.tsx` | 词库与语法页新增「智能复习」模式并带到期数量角标；翻卡后提供 4 档记忆评分（重来 / 困难 / 良好 / 简单），实时显示下次复习间隔（10 分钟 / 1 天 / 3 天 / 7 天…），按记忆曲线自动计算强度（新词 / 薄弱 / 巩固 / 牢固）并同步云端 `learning` / `mastered` 状态。 |
| **B. 词汇 & 语法交互小测** | `src/study/quiz.ts` + `StudyQuizPanel.tsx` | 词汇支持 3 种混合题型（看词选义、**听音辨词**直接播放 Google TTS 音频、看义选词）；语法支持 3 种混合题型（句型选义、看义选句型、接续/例句辨析）。答错自动按 SRS 记为 `again` 排入复习，答对自动延长复习间隔；结束后展示正确率、连击数与错题一键重练。 |
| **C. 每日备考计划页** | `src/study/plan.ts` + `StudyPlanView.tsx` + `/[locale]/jlpt/[level]/plan` | 用户选择目标考试日期与每日时长（10 / 20 / 30 / 45 分钟），自动拆解今日任务配额（到期 SRS 复习 + 新词 + 新语法 + 刷题），展示预计学完词库/语法天数，提供一键直达词汇复习、语法小测、分科刷题与模拟考试的行动卡片。 |

### 二期（已落地：跨设备 SRS 云同步 + 3 分钟四科弱项诊断）

- **SRS 云端跨设备同步**（已实现）：
  - `supabase/migrations/20261215000000_study_srs.sql` 在 `user_study_progress` 增量追加 `srs_due_at`、`srs_interval_days`、`srs_ease`、`srs_reps`、`srs_lapses`、`srs_last_reviewed_at` 与局部索引，完全复用既有 RLS，并在 `tests/db/studySrs.test.ts` 通过 PGlite 全量迁移与 RLS 校验；
  - `src/study/srs.ts` 新增 `mergeSrsMaps` / `diffUnsyncedSrs` / `sanitizeSrsCard`，`src/server/studyActions.ts` 新增 `loadStudySrsCards` / `saveStudySrsCard` / `syncLocalStudySrs`（具备生产库未 push migration 前的优雅降级回退）；
  - `useStudySrs(kind, signedIn)` 登录后自动拉取云端与本地按最新复习时间合并，并增量回传本地记录。
- **3 分钟考前摸底诊断**（已实现）：
  - 新增 `src/study/diagnostic.ts`、`src/components/study/DiagnosticSession.tsx` 与 `/[locale]/jlpt/[level]/diagnostic`，每个级别从 `VOC / GRA / REA / LIS` 各抽取 3 道短题（共 12 题，含听力音频与阅读短文），复用服务端 `checkAnswer` 实时判分与解析；
  - 输出四科熟练度报告（扎实 / 待巩固 / 薄弱项）并自动写入本地档案，驱动 `/[locale]/jlpt/[level]/plan` 每日刷题任务一键定向至最薄弱科目。

### 三期（后续规划）

- **多考试复用**：待 TOEIC 词库与 IT Passport 术语表接入 `study` 体系后，直接复用同一套 SRS、交互小测、3 分钟诊断与每日计划引擎。

---

## 3. 工程设计要点

### 3.1 SRS 调度算法（`src/study/srs.ts`）
- 采用简化 SM-2 规则，全部为纯函数，便于单测验证且时间可注入（无隐式 `Date.now()` 耦合）：
  - `again`：重置连续次数为 0，计 1 次遗忘（`lapses + 1`），10 分钟后到期，记忆状态映射为 `learning`。
  - `hard`：若为首次复习设为 1 天，否则按 `max(1, round(interval * 1.2))`，ease 微降（下限 1.3）。
  - `good`：连续次数 0→1 天、1→3 天、之后 `round(interval * ease)`；达到 2 次连续且间隔 ≥ 7 天时自动同步为 `mastered`。
  - `easy`：首次 4 天，之后 `round(interval * ease * 1.3)`，ease 微升，直接同步为 `mastered`。
- 队列排序优先级：已到期且最久未复习的条目优先 → 标记为 `learning` 但尚未评分的条目 → 新条目。

### 3.2 交互小测生成器（`src/study/quiz.ts`）
- 同级别条目内智能抽取 3 个不重复干扰项，避免释义重复导致多解。
- 词汇「听音辨词」题型直接复用现有 `SpeakButton`（`/api/audio/{wordId}`，走 Google Cloud TTS Chirp 3 HD + R2 整点缓存），作答前隐藏汉字与假名，作答后立即展开词形、假名、释义与例句发音。
- 单轮默认 10 题（不足 10 项则取全部可用条目），移动端单手大按钮（高度 ≥ 48px），支持键盘数字键 `1–4` 快速作答与 `Enter` 下一题。

### 3.3 每日学习计划计算（`src/study/plan.ts`）
- 根据每日分钟数（10 / 20 / 30 / 45 min）与剩余备考天数分配时间预算：
  - 优先保障到期 SRS 复习（防遗忘雪球）；
  - 剩余时间按 35% 词汇、25% 语法、40% 刷题换算为具体每日任务数（向上取整且设有合理上下限）；
  - 实时结合当前已掌握词/语法进度与到期复习数，给出「今日完成度」与「距离考前剩余天数（JST）」。

### 3.4 规范与兼容性检查清单
- 零代码注释；
- 全部新增文案同步写入 `messages/{en,ja,zh,vi}.json`（key 完全一致）；
- 全部 UI 使用 `globals.css` 主题语义变量，兼容 `zen` / `pop` / `arcade` 三套主题与 375px 移动端；
- 单元测试覆盖 `srs.test.ts`、`quiz.test.ts`、`plan.test.ts`；
- 提交前跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`NODE_ENV=production pnpm build`。
