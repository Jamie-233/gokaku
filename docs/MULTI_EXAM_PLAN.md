# 多考试平台与通用管理端规划（JLPT / IT Passport / TOEIC / 英检）

本文档梳理 `gokaku.me` 从当前“仅支持 JLPT”升级为“通用多考试在线练习平台（首批扩展 IT Passport、TOEIC、英检）”所面临的代码与数据约束问题、完整改造方案、管理端通用化展示设计以及分 PR 实施路线，供审核决策。

---

## 1. 现状盘点

### 1.1 已具备的多考试基础

| 模块 | 现状 | 文件 |
| --- | --- | --- |
| 考试注册基础 | 已定义 `jlpt` / `toeic` / `itpassport` / `eiken` 四个 `ExamId` 及 `questionLanguage`、`status`、`levels`、`sections` | `src/domain/exams.ts` |
| 数据库复合索引 | `questions`、`passages`、`mocks` 已含 `exam` 列及 `(exam, level, section)` 复合索引；`questions` 已含 `tags`、`meta` | `supabase/migrations/20261205000000_multi_exam_and_transcript.sql` |
| 权限模型（考试级） | `entitlements` 表与 `hasAccess()` 已支持 `exam:jlpt` / `exam:toeic` / `exam:itpassport` / `exam:eiken` 与 `all` | `supabase/migrations/20261210000000_exam_scope.sql`、`src/domain/access.ts` |
| 品牌素材 | 已包含 4 门考试的图标资源 | `src/assets/wasure/exams/{jlpt,toeic,itpassport,eiken}.svg` |

### 1.2 当前阻塞多考试上线的具体问题

数据库枚举与 ID 约束、学习资料表约束、权限 scope 推导三项已在 PR 1 解决（`supabase/migrations/20261211000000_multi_exam_constraints.sql`、`src/domain/access.ts`），下表只列剩余问题。

| 优先级 | 层级 | 具体问题 | 涉及文件 |
| --- | --- | --- | --- |
| **P0** | 内容校验与导入 | 校验与导入入口只支持 `exam === "jlpt"`，后台导入动作直接拦截 `if (exam !== "jlpt") return unsupportedExam`；题型表仅包含 JLPT 题型 | `src/content/validate.ts`、`src/content/questionTypes.ts`、`src/admin/actions.ts` |
| **P1** | 音频路径与 TTS | `audioObjectKey()` 写死 `audio/jlpt/...` 且 `parseAudioId()` 只认 `^N([1-5])-`；`TTS_VOICES` 仅配置了 `ja-JP` 音色，缺少英文（美/英/澳口音）音色 | `src/audio/keys.ts`、`src/audio/tts.ts`、`src/audio/script.ts` |
| **P1** | 前台路由与计分 | 前台刷题/模考页面仅存在于 `/[locale]/jlpt/...`；计分器与模拟考时间结构只实现了 JLPT；错题本与首页统计未按 `exam` 维拆分 | `src/app/[locale]/jlpt/...`、`src/domain/jlptExam.ts`、`src/domain/jlptScore.ts` |
| **P1** | 管理端 `/admin` 写死 JLPT | 总览分布表、题库筛选、学习资料、批量权限、导入模板、用户手动授权、社媒卡片均直接依赖 `LEVELS` / `SECTIONS`（JLPT），且批量操作未按 `exam` 隔离，存在跨考试误改风险 | `src/admin/data.ts`、`src/app/admin/**`、`src/components/admin/**` |

---

## 2. 通用化架构与核心改造方案

### 2.1 统一 ID 命名规范（兼容现有 JLPT 数据）

为保证现有 JLPT 用户的 `attempts`、`mock_sessions` 和音频路径零迁移成本，保持 JLPT 现有 ID 不变，新考试统一带考试前缀：

| 考试 | 题目 ID | 文章/音频组 ID | 模拟考 ID | 词条/术语 ID |
| --- | --- | --- | --- | --- |
| JLPT（保持不变） | `N3-VOC-0001` | `N3-REA-G001` | `n3-01` | `N3-WORD-0001` / `N3-GRAM-0001` |
| IT Passport | `ITPASS-STR-0001` | `ITPASS-TEC-G001` | `itpassport-01` | `ITPASS-WORD-0001` |
| TOEIC L&R | `TOEIC-LIS-0001` | `TOEIC-REA-G001` | `toeic-01` | `TOEIC-WORD-0001` |
| 英检（Eiken） | `EIKEN-2-REA-0001`、`EIKEN-PRE2-LIS-0001`、`EIKEN-PRE2PLUS-REA-0001` | `EIKEN-2-REA-G001` | `eiken-2-01` | `EIKEN-2-WORD-0001` |

### 2.2 数据库 Migration 改造

新增一份前向兼容的 migration，不破坏现有数据与 RLS policy：

1. **列类型与约束调整**：
   - 将 `passages`、`questions`、`mocks` 的 `level`、`section` 从 enum 转为 `text`，配合 `exam` 校验（例如 `exam in ('jlpt','toeic','itpassport','eiken')`，`level ~ '^[a-z0-9]+$'`，`section ~ '^[A-Z]{2,8}$'`）。
   - 放宽 `passages.id`、`questions.id`、`mocks.id`、`vocab_entries.id`、`grammar_entries.id`、`vocab_entries.audio_id` 的 CHECK 约束，允许 JLPT 旧格式及新考试前缀格式。
2. **权限 scope 扩展**：
   - 扩展 `entitlements.scope` 约束，支持 `all`、`exam:{exam}`、兼容 JLPT 旧 `level:n[1-5]` / `mock:n[1-5]-[0-9]{2}`，以及新考试 `level:{exam}:{level}` / `mock:{mock_id}`。
3. **可选：考试发布状态配置**：
   - 若需要后台一键灰度上下线，可在 `app_settings` 中增加 `exam_status` 配置项，默认回退 `src/domain/exams.ts` 中的静态定义。

### 2.3 考试注册表（Exam Registry）

扩展 `src/domain/exams.ts`（及按考试拆分的规格文件 `src/domain/specs/{jlpt,itpassport,toeic,eiken}.ts`），所有前后台模块只读取注册表，不再硬编码 JLPT 常量。

落地进度：`idPrefix`、`mockPrefix`、`levelScope` 已在 PR 1 完成；`hasLevels`、`questionTypes`、`capabilities` 在 PR 2 加入；`mockStructure` 与成绩统计在 PR 4 加入。

```ts
type ExamSpec = {
  id: ExamId;
  questionLanguage: "ja" | "en";
  status: "live" | "coming_soon";
  hasLevels: boolean;
  levels: readonly string[];
  sections: readonly string[];
  questionTypes: readonly ExamQuestionType[];
  capabilities: {
    hasAudio: boolean;
    hasFurigana: boolean;
    hasStudyVocab: boolean;
    hasStudyGrammar: boolean;
    hasTextbooks: boolean;
    vocabLabelKey: "vocab" | "glossary";
  };
  mockStructure: Record<string, readonly MockPartSpec[]>;
  scoreSummary: (input: ScoreInput) => ScoreSummary;
};
```

各考试业务规格（2026-12-11 按官方页面核对，来源见表后）：

| 考试 | 级别（`levels`） | 科目（`sections`） | 音频 | 结构与合格规则（官方） |
| --- | --- | --- | --- | --- |
| **JLPT** | `n5` / `n4` / `n3` / `n2` / `n1` | `VOC` / `GRA` / `REA` / `LIS` | 有（日语） | 已实现：`src/domain/jlptExam.ts`、`src/domain/jlptScore.ts` |
| **IT Passport** | `all`（无级别） | `STR`（策略）/ `MGT`（管理）/ `TEC`（技术） | 无 | 120 分钟，100 题，全部四选一。分野出题量约为 ストラテジ 35、マネジメント 20、テクノロジ 45；计分只用其中 92 题（ストラテジ 32、マネジメント 18、テクノロジ 42），另 8 题为试测题不计分。总合评价点与各分野评价点满分均为 1,000，合格条件为总合 ≥ 600 且三个分野各 ≥ 300 |
| **TOEIC L&R** | `all`（无级别） | `LIS`（Part 1–4）/ `REA`（Part 5–7） | 有（英语） | Listening 约 45 分钟 100 题：Part 1 照片 6 题（4 个选项）、Part 2 应答 25 题（3 个选项）、Part 3 对话 39 题（每段 3 题）、Part 4 独白 30 题（每段 3 题）。Reading 75 分钟 100 题：Part 5 30 题、Part 6 16 题（每篇 4 题）、Part 7 单篇 29 题 + 多篇 25 题，均为 4 个选项。L、R 各 5–495，总分 10–990，以 5 分为单位，不设合格线 |
| **英检（Eiken）** | `3` / `pre2` / `pre2plus`（準2級プラス，2025 年度新设）/ `2` / `pre1` / `1` | 一期 `REA` / `LIS`；二期 `WRI` | 有（英语） | 一次试验时长（读写 / 听力）：3 级 65 / 约 25 分钟，准 2 级 80 / 约 25，准 2 级プラス 85 / 约 25，2 级 85 / 约 25，准 1 级 90 / 约 30，1 级 100 / 约 35。一次合格基准 CSE：3 级 1103、准 2 级 1322、准 2 级プラス 1402、2 级 1520、准 1 级 1792、1 级 2028；二次（只看口语）：353、406、427、460、512、602 |

官方没有公开、不能写进成绩统计的内容：
- TOEIC：原始答对数换算成 5–495 分的对照表不公开，站内只能给出「答对率」，不能标成 TOEIC 分数。
- IT Passport：评价点按 IRT 计算，换算方法不公开，站内只能给出各分野答对率，不能标成评价点。
- 英检：各级各技能的 CSE 满分官方页面没有列出数字，原始分到 CSE 的换算也不公开，站内只能给出答对率。
- 以上三项如果要显示「推定分」，需要站长决定口径并在页面上标明为站内估算。

来源：
- IT Passport：[试验内容・出题范围](https://www3.jitec.ipa.go.jp/JitesCbt/html/about/range.html)、[FAQ](https://www3.jitec.ipa.go.jp/JitesCbt/html/reference/faq.html)
- TOEIC：[Test Format and Content](https://www.iibc-global.org/english/toeic/test/lr/about/format.html)、[About the test](https://www.iibc-global.org/english/toeic/test/lr/about.html)、[Score](https://www.iibc-global.org/english/toeic/test/lr/guide05.html)
- 英检：[英検CSEスコア](https://www.eiken.or.jp/cse/)、各级页面（[3 级](https://www.eiken.or.jp/eiken/exam/grade_3/)、[准 2 级](https://www.eiken.or.jp/eiken/exam/grade_p2/)、[准 2 级プラス](https://www.eiken.or.jp/eiken/exam/grade_p2plus/)、[2 级](https://www.eiken.or.jp/eiken/exam/grade_2/)、[准 1 级](https://www.eiken.or.jp/eiken/exam/grade_p1/)、[1 级](https://www.eiken.or.jp/eiken/exam/grade_1/)）

### 2.4 内容校验、音频与 TTS 通用化

1. **内容目录与校验**：
   - 目录结构统一为 `content/{exam}/{level}/{section}.csv`、`passages.csv`、`mocks.csv`（单级别考试同样带级别目录：`content/itpassport/all/str.csv`、`content/toeic/all/lis.csv`，与数据库 `level = 'all'` 和 R2 的 `audio/{exam}/{level}/...` 保持同一层级）。
   - `validateContent()` 按 `exam` 查找 `ExamSpec`，校验 `section`、`level`、`question_type`、ID 格式和组题引用。
   - `explanation_{lang}` 回退机制保持不变，所有考试共用 `question_explanations` 表。
2. **音频与 TTS**：
   - `src/audio/keys.ts`：`parseAudioId()` 返回 `{ exam, kind, level, ... }`，`audioObjectKey()` 统一输出 `audio/{exam}/{level}/{folder}/{id}.mp3`。
   - `src/audio/tts.ts`：新增 `languageCode` 维度（`ja-JP`、`en-US`、`en-GB`、`en-AU`），为 TOEIC 与英检提供英文 Chirp 3 HD 音色列表及对话角色预设。

### 2.5 前台路由、多考试交互与商业化

核心判断：受众按语言分层。海外 `en/zh/vi` 用户以 JLPT 为主，`zh/vi` 的非英语母语者也是 TOEIC 的目标用户；日本 `ja` 用户以 TOEIC、IT Passport、英検为主。每个用户每次只聚焦一门考试，首页不同时铺开四门考试的级别卡。所有取舍以收益为准：先保护现有 JLPT 付费漏斗，再为下一门付费考试积累需求。

1. **上线顺序**（按第 5 节收益排序，2026-12-11 采纳）：JLPT（持续）→ TOEIC → 基本情報 / 応用情報（候选，接入前确认官方结构）→ IT Passport（免费引流）→ 英検。TOEIC 先上：日本考生规模最大、付费习惯成熟，后端题型与英语音色已具备。
2. **路由**：保持子目录结构 `/[locale]/jlpt/...`、`/[locale]/toeic/...`、`/[locale]/itpassport/...`、`/[locale]/eiken/...`。刷题器、模拟考运行器、结果页、错题复习抽离为考试无关的通用组件，各考试路由只作为薄封装层传入 `exam`。
3. **首页考试选择**（`src/domain/examUi.ts`、`src/components/exams/HomeExamHub.tsx`）：
   - **排序**：已上线考试在前，同一状态内按收益排。`ja`：TOEIC → IT Passport → 英検 → JLPT；`en / zh / vi`：JLPT → TOEIC → IT Passport → 英検。
   - **只有一门考试上线时**：`en / zh / vi` 首页不显示考试选择卡片，直接是 JLPT 首页和试玩题，不在付费主漏斗前加一步；`ja` 显示选择卡片，因为 `ja` 用户多数不考 JLPT，卡片把他们引导到等待名单。两门及以上上线后，所有语言首次访问都显示选择卡片。
   - **记住选择**：未登录存 `localStorage`，登录后同步账户。服务端始终按语言输出固定首页，记忆只在客户端水合后应用；不按记忆重定向，首页保持可缓存，SEO 和首屏速度不受影响。
   - 首页默认试玩题和每日签运取排序最前的已上线考试，新用户不用先选就能做第 1 题。
4. **顶栏常驻考试切换**：Logo 旁常驻当前考试入口（图标 + 考试名），桌面下拉，手机底部抽屉，展示各考试的状态徽章与进度。`en / zh / vi` 用户也能从这里进入未上线考试的等待名单。
5. **各考试按原生结构引导**：
   - **JLPT**：`N5–N1` → 4 科目刷题与模考。
   - **TOEIC L&R**：一期按 `Part 1–4 (LIS)` / `Part 5–7 (REA)` 切入；题库补齐难度标签后，可按目标分（600 / 730 / 860+）组织练习。目标分只作为学习目标，不做分数预测或定级测验（官方不公开换算，少量题目也估不出分数，见决策 5）。
   - **IT Passport**：不分级，按 `STR` / `MGT` / `TEC` 三分野 + 整套模考；定位为免费引流内容。
   - **英検**：`3 / pre2 / pre2plus / 2 / pre1 / 1` → 一期 `REA` + `LIS`，二期 `WRI`。
6. **未上线考试等待名单**（`exam_waitlist`，带 RLS）：
   - 卡片标「即将上线」，点击后展示官方结构预告和「上线时通知我」邮箱表单；`track("waitlist_joined", { exam })` 上报 PostHog，事件不带邮箱。
   - 上线当天先通知名单用户，配合该考试的早鸟价，拿第一批付费转化。
   - 各考试的名单人数作为上线顺序的修正依据，与第 5 节的收益判断一起看。
   - 上线前补齐：隐私政策写明收集邮箱的用途，表单旁有同意说明，通知邮件带退订链接；页面不承诺上线日期和价格。
7. **商业化与 Stripe**：每门考试独立售卖 `scope = exam:{exam}` 通行证（价格在 Stripe Dashboard 维护，文案不承诺未上线考试包含在现有通行证内）；`/[locale]/pricing` 按已上线考试分 Tab 展示各考试通行证与全站捆绑包（`all`）。
   - **早鸟**（已采纳，2026-12-11）：早鸟名额按 Price 的 `scope` 分考试计数（`countLifetimeClaims(scopes)`，只计 Stripe 购买），`all` 捆绑包不做早鸟。新考试上线时是否开早鸟看 JLPT 早鸟的销售数据再定；规则见 `docs/PLAN.md` 付费一节。
   - **捆绑包 `all`**：学日语的海外用户和日本本地用户几乎不重叠，捆绑包不主动推广。是否做跨考试组合，等两门以上付费考试上线后看购买数据再定。
8. **工程护栏**：
   - **URL 优先于本地记忆**：访问 `/[locale]/toeic` 等具体考试路径时以 URL 为准并更新记忆；只有访问根路径 `/[locale]` 时读取记忆。
   - **冷启动期不晒小数字**：某考试活跃题量 `< 100` 时，首页卡片不显示具体题数，改显示卖点标签。
   - **按考试隔离**：错题本、统计、定价与早鸟名额按 `exam` 分开（定价与早鸟已在 `/[locale]/pricing` 实现），日语错题和英语错题不混在一起。

---

## 3. 管理端 `/admin` 通用化展示设计

### 3.1 核心设计原则

1. **统一考试上下文（Exam Switcher）**：在管理端各业务页顶部提供统一的考试切换栏（`全部考试` | `JLPT` | `IT Passport` | `TOEIC` | `英检`），状态写入 URL query（`?exam=itpassport`），保证筛选、分页、刷新和批量操作上下文一致。
2. **配置驱动 UI**：页面中所有级别选项、科目名称、题型提示、学习资料 Tab、CSV 模板、权限 scope 下拉项均从 `EXAMS` 注册表动态生成，彻底消除管理端对 `src/domain/jlpt.ts` 的直接耦合。
3. **批量操作防误伤**：所有批量修改（免费/付费、启用/停用、前 N 题免费）必须显式绑定 `exam`，避免在“全部考试”视图下误覆盖其他考试的付费策略。

### 3.2 各页面详细展示方案

#### 1. 总览页 `/admin`（`src/app/admin/page.tsx`）
- **全局核心指标卡**：总用户数、管理员数、本周全站作答数、有效通行证总数、全站活跃题目数。
- **考试状态与入口矩阵（4 张卡片）**：每张卡片展示：
  - 考试名称、题目语言标识（`JA` / `EN`）、上线状态（`已上线` / `筹备中`）
  - 该考试的活跃题量、学习词条数、本周作答数、有效通行证数
  - 快捷操作：点击直达该考试的题库页（`/admin/questions?exam=...`）或导入页（`/admin/import?exam=...`）
- **按考试动态渲染的题目分布表**：
  - 顶部提供考试 Tab（`JLPT` / `IT Passport` / `TOEIC` / `英检`），切换后按该考试自己的 `levels × sections` 动态渲染表格（单级别考试直接展示科目行/列汇总）。
- **低正确率质量预警表**：
  - 新增「考试」徽章列；题干单元格按对应考试的 `questionLanguage` 动态设置 `lang="ja"` 或 `lang="en"` 与对应字体。

#### 2. 题库管理 `/admin/questions`（`src/app/admin/questions/page.tsx`）
- **三级联动筛选栏**：
  - `考试`（全部 / 具体考试）→ `级别`（选择单级别考试如 IT Passport / TOEIC 时自动隐藏或禁用）→ `科目`（随考试动态变化）→ `免费/付费` → `启用/停用`
- **列表列定义**：
  - `ID` | `考试`（彩色徽章） | `级别/科目` | `题型` | `题干`（日语用 `font-jp` + `<Markup>` 假名渲染，英语用拉丁字体） | `免费` 开关 | `启用` 开关 | `更新时间（JST）`
- **批量权限栏（`BulkAccessBar`）**：
  - 传入当前 `exam`、`level`、`section`；若未选中具体考试，禁用批量按钮并提示“请先选择具体考试后再执行批量操作”。

#### 3. 学习资料 `/admin/study`（`src/app/admin/study/page.tsx`）
- **考试切换 + 能力驱动 Tab**：
  - 根据 `EXAMS[exam].capabilities` 动态显示 Tab：
    - JLPT / 英检 / TOEIC：显示「词汇」/「语法（或句型）」
    - IT Passport：将 `vocab_entries` 展示为「高频术语」，自动隐藏「语法」Tab（避免空壳页面）
- **级别筛选药丸与批量操作**：按当前考试的 `levels` 动态生成（无级别考试自动隐藏级别药丸），批量操作严格限定在当前 `exam`。

#### 4. 内容导入 `/admin/import`（`src/app/admin/import/page.tsx` & `ImportForm.tsx`）
- **第一步：必选目标考试**（不再写死拦截非 JLPT）。
- **选择考试后动态联动**：
  - 级别选择器自动切换为该考试的 `levels`（单级别考试默认 `all` 且无需手选）。
  - 允许上传的 CSV 文件名提示自动更新（例如 IT Passport 显示 `str.csv / mgt.csv / tec.csv / passages.csv / mocks.csv`）。
  - 模板下载按钮按考试生成对应字段与示例行的 CSV 模板。
  - 音频 Tab：无音频考试（如 IT Passport）提示“该考试无需音频”；有音频考试自动按 `audio/{exam}/...` 校验与上传，并按考试语言触发对应 TTS 生成任务。

#### 5. TTS 工坊 `/admin/tts`（`src/app/admin/tts/page.tsx` & `TtsStudio.tsx`）
- 新增**语言/口音选择器**（`日语 ja-JP` / `美式英语 en-US` / `英式英语 en-GB` / `澳式英语 en-AU`），联动过滤下方可选音色。
- 文件名输入框支持按考试 ID 前缀快捷提示（如 `TOEIC-LIS-0001`、`EIKEN-2-LIS-0001`），方便手动试听与上传。

#### 6. 用户与权限 `/admin/users`（`src/app/admin/users/page.tsx` & `UserGrantForm.tsx`）
- **手动授权表单**：`scope` 下拉框从 `EXAM_IDS` 动态生成，分组展示：
  - 全站：`all`（全站通票）
  - 考试通行证：`exam:jlpt`、`exam:itpassport`、`exam:toeic`、`exam:eiken`
  - 单级别（仅对多级别考试生成）：如 `level:n5..n1`、`level:eiken:2` 等
- **用户列表**：权限徽章按考试区分展示，并支持按“全部 / 付费用户 / 指定考试通行证”筛选。

#### 7. 社媒卡片 `/admin/social`（`src/app/admin/social/page.tsx`）
- 顶部增加按 `exam` 和 `level` 筛选题目；卡片预览与导出自动匹配对应考试的品牌图标、标题标签和题干语言字体。

---

## 4. 推荐上线顺序与分 PR 实施计划

建议采用 **“底座先行 + 按收益逐个上线”** 的策略（顺序见第 2.5 节第 1 条和第 5 节），每个阶段拆成独立 PR 并通过完整 CI（`lint` / `typecheck` / `test` / `validate:content` / `build`）：

| PR 序号 | 范围 | 核心交付物 | 验收标准 |
| --- | --- | --- | --- |
| **PR 1** | 数据库与领域底座 | 新 Migration（去 enum、放宽 ID/scope 约束）；扩展 `ExamSpec` 注册表；更新 `access.ts` 与 RLS/单测 | 现有 JLPT 全部单测与 PGlite RLS 测试通过；新考试 ID 与 scope 单测通过（已完成：`20261211000000_multi_exam_constraints.sql`、`tests/db/examConstraints.test.ts`） |
| **PR 2** | 内容校验、导入与音频底座 | `validate.ts`、`importPlan.ts`、`audio/keys.ts`、`audio/tts.ts` 多考试通用化 | 含 IT Passport / TOEIC / 英检 fixture 的 `validate:content` 与音频 key 单测全绿（已完成：#53 内容校验与导入，#54 音频路径、英语音色与按考试的权限检查） |
| **PR 3** | 管理端 `/admin` 通用化 | 全部 7 个管理端页面支持 Exam Switcher、动态筛选、安全批量操作、多语言 TTS 与动态授权 | 管理端无 JLPT 写死依赖；各考试视图切换、模板下载、校验预览均正常（已完成：题库筛选和批量操作限定单个考试、总览按考试分布、授权范围按注册表生成、TTS 工坊支持英语口音；学习资料和社媒卡片仍只服务 JLPT，等对应考试有学习资料时再扩展） |
| **PR 4** | 前台通用刷题/模考引擎 + **TOEIC L&R 上线** | 抽离通用刷题/模考组件；英文题干排版、Part 1–7 配图与长文章组题、英文多口音音频链路、Listening / Reading 答对率统计、错题本按考试筛选、`/[locale]/toeic` 路由与首批题库 | TOEIC 从后台导入 → 前台刷题/模考 → 错题本 → `exam:toeic` 权限与购买全链路打通；音频签名缓存、成绩统计单测全绿 |
| **PR 5** | **基本情報 / 応用情報**（候选） | 在 `src/domain/exams.ts` 与数据库约束登记考试；按官方出题范围确认科目与题型（基本情報科目 B 需要新题型） | 接入前另行确认官方结构 |
| **PR 6** | **IT Passport 上线**（免费引流） | `/[locale]/itpassport` 路由、三分野答对率统计、首批题库 | 刷题/模考全链路打通，作为免费内容引流 |
| **PR 7** | **英检（Eiken）一期上线** | 多级别（`3 / pre2 / pre2plus / 2 / pre1 / 1`）路由 `/[locale]/eiken/[level]`、`REA` + `LIS` 题型与答对率统计、英文音频链路 | 英检各级别刷题/模考、权限校验与多语言文案（en/ja/zh/vi）完整上线 |
| **PR 8** | 英检写作（`WRI`）二期（可选） | 开放式写作作答 UI、字数统计、范文对比或评分方案 | 独立评审后实施 |

---

## 5. 考试优先级（按收益，2026-12-11 调研）

所有考试都保留在规划中（JLPT、TOEIC、IT Passport、英検，新增候选 基本情報技術者、応用情報技術者）。上线顺序按收益排，而不是按实现难易排。数据来源见本节末尾，标「未核实」的只作参考。

| 考试 | 年度考生规模 | 竞品价格（含税） | 我们的差异化 | 收益判断 |
| --- | --- | --- | --- | --- |
| JLPT | 全球（现有主业务） | — | 多语解析，面向英语国家等付费意愿强的用户 | 主收入，继续优先 |
| TOEIC L&R | 日本 196.4 万人（2025 年度，公开测试 + IP 测试，申込者基准） | 付费 App 约 ¥3,300～3,700/月（abceed Pro ¥3,300/月、¥23,800/年；スタディサプリ约 ¥3,700/月，后者来自第三方评测） | 中、日、越解析；考生是非英语母语者 | 规模最大、付费习惯成熟，竞争也最激烈。后端已具备（题型、英语音色） |
| 基本情報技術者 | 约 13.4 万受験者（2024 年度，个人博客数字，未核实） | 网课 ¥24,800（スタディング）～ ¥84,000（TAC） | 在日中国、越南 IT 工程师的母语解析；通过可计入高度专门职 IT 告示（行政书士网站转载告示，未对照官方原文） | 单价可做到 IT Passport 的 3～5 倍。科目 B（算法伪代码）需要新的题型 |
| 応用情報技術者 | 12.1 万应募者（2024 年度春 55,569 + 秋 65,667，IPA 公布） | 网课 ¥43,800（スタディング）～ ¥87,000（TAC） | 同上；合格率约 24～29%，题库价值高 | 单价最高。午后为记述式，四选一只能覆盖午前 |
| IT Passport | 30.7 万应募者（2025 年度，IPA 公布） | 网课 ¥8,500～26,000；免费真题与免费 App 充足 | 考生几乎都是日本人，多语解析用处小 | 难以收费，适合做免费引流内容 |
| 英検 | 未调研 | 未调研 | 中、日、越解析 | 题型尚未登记，后续调研 |
| MOS | — | 网课 ¥44,000～59,800 | — | 实机操作考试，四选一题库无法覆盖，不纳入 |

顺序（决策 7，2026-12-11 采纳）：JLPT（持续）→ TOEIC → 基本情報 / 応用情報 → IT Passport（免费引流）→ 英検。TOEIC 排在 基本情報 之前：考生规模约 196 万对约 13 万，付费习惯成熟，后端已具备。

接入 基本情報 / 応用情報 需要在 `src/domain/exams.ts` 新增考试、在数据库约束中登记前缀，并按官方出题范围确认科目与题型；接入前需另行确认官方结构。

定价原则：按考试的付费意愿定价，不以“比市面便宜”为唯一目标。只卖题库与模拟考、不含视频课的产品，价格以同类在线题库为参照，而不是以视频网课为参照。具体价格由站长决定。

来源：
- TOEIC：[IIBC TOEIC Program DATA & ANALYSIS 2026](https://www.iibc-global.org/hubfs/library/default/toeic/official_data/pdf/program-data-analysis-2026.pdf)、[App Store：abceed](https://apps.apple.com/jp/app/id1060016132)、[スタディサプリTOEIC 料金（第三方）](https://eikaiwa.weblio.jp/ninja-eikaiwa/study-sapuri-toeic-cost/)
- 基本情報：[アルク：基本情報技術者の通信講座比較 2026](https://www.alc.co.jp/license/kihon-joho/)、[IPA 基本情報 月次统计](https://www.ipa.go.jp/shiken/reports/ps6vr70000016ew6-att/202510_fe_toukei.pdf)
- 応用情報：[IPA 令和6年度春期应募者数](https://www.ipa.go.jp/news/2023/shiken/ex20240313.html)、[IPA 令和6年度秋期应募者数](https://www.ipa.go.jp/news/2024/shiken_20240904.html)、[アルク：応用情報技術者の通信講座比較 2026](https://www.alc.co.jp/license/ouyou-joho/)
- IT Passport：[@IT：应募者 2 年连续超过 30 万](https://atmarkit.itmedia.co.jp/ait/spv/2606/09/news055.html)、[アルク：ITパスポート通信講座比較 2026](https://www.alc.co.jp/license/it-passport/)
- IT 告示（二手来源）：[行政书士网站转载的 IT 告示](https://solution-supporter.jp/visa/itkokuji20250114)
- MOS：[TAC MOS 讲座](https://www.tac-school.co.jp/kouza_pc/pc_crs_tushin_mos_challenge_campaign.html)、[ユーキャン MOS 讲座费用](https://www.u-can.co.jp/course/data/in_html/158/cost/index.html)

## 6. 待审核决策清单

PR 1 已完成。以下决策在对应 PR 开始前确认：

- [x] **决策 1（ID 规范）**（已采纳，2026-12-11）：确认保持 JLPT 现有 ID 不变，新考试采用带前缀格式（`ITPASS-STR-0001`、`TOEIC-LIS-0001`、`EIKEN-2-REA-0001`）。
- [ ] **决策 2（英检一期范围）**：确认英检一期先上线客观题（`REA` + `LIS`），写作题（`WRI`）放到二期独立设计。
- [ ] **决策 3（上线开关方式）**：确认各考试的 `live` / `coming_soon` 状态是继续由代码 `src/domain/exams.ts` 控制，还是写入 `app_settings` 表允许管理端一键切换。
- [x] **决策 4（单级别考试 URL 与目录）**（数据库 `level = 'all'` 已采纳，2026-12-11；前台 URL 随各考试上线落地）：IT Passport 和 TOEIC 无级别分层，确认前台 URL 采用扁平路径（如 `/[locale]/itpassport/practice/STR`、`/toeic/mock/toeic-01`），数据库 `level` 统一存 `'all'`。
- [ ] **决策 5（推定分）**：TOEIC、IT Passport、英检只显示答对率，还是另外显示标明「站内估算」的推定分（990 分制、评价点、CSE）。确认前各考试只做答对率。
- [x] **决策 6（早鸟）**（已采纳，2026-12-11）：早鸟名额按考试分开计数，`all` 捆绑包不做早鸟；JLPT 早鸟在名额满或下一回 JLPT 日本国内报名截止时结束（先到为准）。
- [x] **决策 7（上线顺序）**（已采纳，2026-12-11）：先上考生多、容易收费的考试。JLPT 之后先上 TOEIC，然后是 基本情報 / 応用情報（候选）、IT Passport（免费引流）、英検；等待名单人数可修正顺序。
- [x] **决策 8（首页考试选择）**（已采纳，2026-12-11）：只有一门考试上线时，`en / zh / vi` 首页不显示考试选择卡片，`ja` 显示；两门及以上上线后所有语言都显示。排序为已上线在前、同状态按收益。
