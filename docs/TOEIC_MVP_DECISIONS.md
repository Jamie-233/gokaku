# TOEIC 练习 MVP 决策记录（分支 `feat/toeic-mvp`）

2026-12-14 起，站长授权由 Claude 自行决策、不逐项询问。每条记录决策内容和理由。站长审阅后可以逐条推翻。

## 工作范围

| # | 决策 | 理由 |
| --- | --- | --- |
| 1 | 本轮做 `docs/MULTI_EXAM_PLAN.md` PR 4 的第一块：TOEIC 按 Part 刷题（`/[locale]/toeic`、`/[locale]/toeic/practice/part-N`），在 `feat/toeic-mvp` 上继续 | 决策 7 定了 TOEIC 是下一门考试；PR 1～3（#51、#53、#54、#55）已合并，后端题型、英语音色和权限都已具备；这个分支上已经有未提交的 `src/domain/toeic.ts`，说明工作从这里开始 |
| 2 | 本轮不做：TOEIC 模拟考试、定价页 TOEIC Tab、首页考试选择卡片、错题本按考试分栏 | 先打通「题库 → 刷题 → 判分 → 记录」的最短闭环。模拟考试需要 Part 1 配图和整套 200 题，现在都没有。定价按考试分开售卖在 `feat/pricing-per-exam` 分支上，还没合并，在它之上做会把两个 PR 绑在一起 |
| 3 | `EXAMS.toeic.status` 保持 `coming_soon`。TOEIC 页面可以直接访问，但设为 `noindex`，不出现在导航和 sitemap 里 | 切换为 `live` 需要 Stripe 的 `exam:toeic` Price 和站长审过的题库（`docs/TOEIC_LAUNCH_PLAN.md` Step 4），AGENTS.md 也不允许页面承诺未上线的考试。直接访问让站长能在 Preview 环境验收 |
| 4 | Part 的 URL 用 `part-1`～`part-7` | 决策 4 定了单级别考试用扁平路径；Part 是 TOEIC 考生熟悉的单位，`part-5` 比 `rea` 更容易理解，也更适合搜索 |
| 5 | 刷题加载函数改为接收 `{ exam, level, section, questionTypes }`，JLPT 和 TOEIC 共用。混合相邻级别出题仍然只用于 JLPT | AGENTS.md 要求代码不能写成只服务 JLPT。共用一个加载函数，比再复制一份 TOEIC 版本好维护。TOEIC 没有相邻级别，混合出题对它没有意义 |
| 6 | Part 1、Part 2 采用「盲听」：作答前不显示题干和选项文字，只显示 (A)～(D)；作答后显示原文和解析 | 正式考试的试题册上 Part 1、2 不印选项（`docs/TOEIC_LAUNCH_PLAN.md` 注意点 1）。选项文字不是机密（答案和解析仍然要作答后才发送），所以随题目一起下发，只在界面上隐藏 |
| 7 | 选项标记写进考试注册表：JLPT 用 1～4，TOEIC 用 A～D | 选项标记取决于考试，不取决于组件。用注册表管理，以后加英検等考试时不用改组件 |
| 8 | TOEIC 界面文案放在新的 `toeic` 命名空间，Listening / Reading 在日语界面写作「リスニング」「リーディング」 | 共用的 `sections` 是 JLPT 用语（聴解、読解），TOEIC 考生不用这些说法 |
| 9 | 刷题界面里的考试、题目语言和字体从题目 ID 推导（`parseContentId`），不另加字段 | ID 本身已经包含考试，推导出来就不会和 ID 不一致，所有构造 `SessionQuestion` 的调用方也不用改 |
| 10 | 「下一个科目」链接改为由页面传给 `PracticeSession`，组件里不再写死 `/jlpt/...` | 组件不再依赖某一门考试。副作用：错题本复习结束后不再显示指向任意科目的「下一个科目」按钮。那个按钮按第一道错题的科目生成，本来就不准确 |

## 环境处理

| # | 决策 | 理由 |
| --- | --- | --- |
| 11 | 用 `git worktree repair` 修复 5 个兄弟 worktree 的链接 | 项目目录从 `~/Documents/github/` 移动到了 `gokaku-project/`，worktree 互相找不到。`repair` 只改写路径指针，不动代码 |
| 12 | 在本 worktree 用 `pnpm install --frozen-lockfile --force` 重装依赖 | 原 `node_modules` 是在 x64 下安装的，现在 Node 是 arm64，vitest 启动时找不到 rolldown 的原生绑定。依赖按 lockfile 重装，版本不变 |
| 13 | 不动 `gokaku/`（主 checkout，分支 `feat/growth-ux-perf-optimization`）里 103 个未提交文件 | 这些改动看起来已经拆成 #51～#57 合并，但删除不可恢复，留给站长确认 |
| 14 | 只在本地提交，不推送、不开 PR | 环境里没有 `gh`，也没有 GitHub 凭据（`git fetch` 要求输入用户名） |

## 题库

| # | 决策 | 理由 |
| --- | --- | --- |
| 15 | 采用旧 checkout（`gokaku/content/toeic/all/`，未跟踪）里已有的 54 道 TOEIC 草稿，只把题型代码改成注册表里的名字（如 `toeic_p5_sentence` → `toeic_incomplete_sentences`），放进 `content/toeic/all/`，同一份复制到 `samples/content/toeic/all/` | 题目已经写好，改名后 `pnpm validate:content` 0 错误。放进 `content/` 走正式的「PR → 站长审核 → 合并导入」流程（AGENTS.md：Claude 起草的题必须经站长审核）。`samples/` 让没有数据库的本地开发和单元测试也有 TOEIC 题 |
| 16 | 上线前另做一次盲答复核：另起一个 agent 在不看答案的情况下做完 54 题，再和答案对比 | 判错答案是题库产品最严重的缺陷，校验脚本查不出来。结果 53/54 一致 |
| 17 | 按复核结果修改 `TOEIC-REA-0016`：选项改为 However / Therefore / For example / Otherwise（答案仍为 2），文章空格改为 `[1], the previous`，四种语言的解析补上排除理由 | 原选项 In fact 也说得通，有两个可选答案；原空格写法会读成 "Therefore The previous"（大写、无逗号） |
| 18 | 54 题保持全部免费（`is_free = true`） | `exam:toeic` 还不能购买（决策 2、3），付费题在预览期没人能解锁。正式上线时由站长决定免费和付费的比例 |

## 验证方式

| # | 决策 | 理由 |
| --- | --- | --- |
| 19 | 本地 dev 服务器启动时清空 Supabase、Stripe、R2 的环境变量 | `.env.local` 里是线上 Supabase 的 service role key。清空后页面只读 `samples/`，验证过程不会读写线上数据库 |
| 20 | 用项目自带的 Playwright 驱动本机已安装的 Chrome，在 375px 宽度下截图和点击 | Claude in Chrome 连接了两台浏览器，要选择就得询问站长（站长要求不询问）；Playwright 的 arm64 浏览器没有下载，本机 Chrome 无需下载 |

## 第二轮（2026-12-14）

| # | 决策 | 理由 |
| --- | --- | --- |
| 21 | 不做错题本按考试分栏 | `docs/MULTI_EXAM_PLAN.md` 第 2.5 节判断海外学日语的用户和日本本地 TOEIC 考生几乎不重叠，同时练两门考试的人很少。错题卡片已经用「TOEIC · Listening」标出考试，分栏的收益不抵增加的界面 |
| 22 | Part 1、2 只在题目有音频时才隐藏文字 | 本地错题复习不带音频（`ReviewRunner` 传 `audioId: null`），原来的写法会让复习时的 Part 2 既听不到也看不到，没法作答。Chrome 里实测复现后修复 |
| 23 | Part 6 在文章里高亮当前题对应的空格（`[N]`），空格编号从题干读取 | 手机上文章很长，考生要自己找空格在哪。高亮用把文章按 `[N]` 切开再插入 `<mark>` 的方式实现，不改动标记语法：`[[ ]]` 已经表示下划线，`[1]` 包进去会解析错 |
| 24 | 修正第一轮复核提出的三处解析措辞，日语界面的「聴解スクリプトを見る」改为「スクリプトを見る」 | 「聴解」是 JLPT 用语；这个按钮 JLPT 和 TOEIC 共用 |
| 25 | 以上改动继续放在 PR #61，不另开 PR | #61 还没有人审，改的是同一个功能；另开一个叠在上面的 PR 只会增加审核步骤 |
| 26 | 调试改用 Claude in Chrome（Browser 1，macOS） | 站长指定用 Chrome 调试并选定了浏览器。本机 Chrome 能直接打开 localhost 的 dev 服务器，还能读取控制台和网络请求 |

## 第三轮（2026-12-14）

| # | 决策 | 理由 |
| --- | --- | --- |
| 27 | 把 `origin/main` 合并进本分支，`content/toeic/all/` 的冲突全部按 main 的版本解决，`samples/content/toeic/all/` 改为 main 题库的副本。决策 15～18 的 54 道草稿作废 | 站长已经合并 #62（TOEIC 第一期题库，184 题，其中 45 题免费），题号和本分支的草稿相同、内容不同。以站长审过的版本为准。本分支不再新增题目，题目的免费和付费比例按 #62 执行 |
| 37 | 第 01 套模拟考试里的题，音频对所有人免费，包括没登录的访客；只算启用中的模拟考试 | 站长决定免费。main 的规则本来就允许所有人用学习模式做第 01 套，听不到音频的话一半题没法做。所以不把音频限制在「正在进行的免费考试」里，否则学习模式会坏 |

## 首页考试选择卡片（分支 `feat/home-exam-picker`）

按 `docs/MULTI_EXAM_PLAN.md` 决策 8 和第 2.5 节第 3、8 条实现。

| # | 决策 | 理由 |
| --- | --- | --- |
| 28 | 卡片只在 `showsExamPicker()` 为真时显示：现在只有 `ja`，两门及以上上线后所有语言都显示。`en / zh / vi` 首页输出不变 | 决策 8：只有 JLPT 上线时，不在 JLPT 付费主漏斗前加一步 |
| 29 | 排序严格按「已上线在前，同一状态按收益」。现在 `ja` 是 JLPT → TOEIC → ITパスポート → 英検，TOEIC 上线后变成 TOEIC → JLPT → ITパスポート → 英検 | 决策 8 原文；按收益的顺序只决定同一状态内的先后 |
| 30 | TOEIC 还是 `coming_soon` 时，卡片仍标「近日公開」和官方构成，同时链接到 `/toeic`，并写明「プレビュー版で練習する」。ITパスポート、英検没有页面，卡片不可点 | `/toeic` 已经可以按 Part 做题（45 道免费题），页面自带预览版提示，且保持 `noindex`。不链接的话，日本用户看到的只有「近日公開」，没有下一步 |
| 31 | 不做等待名单（邮箱表单、`exam_waitlist` 表、server action），旧 checkout 里的草稿不采用 | 计划第 2.5 节第 6 条要求上线前先更新隐私政策、在表单旁写同意说明、通知邮件带退订链接，这三样都还没有。草稿 migration 只有 `revoke` / `grant`，没有 policy，不符合 AGENTS.md，而且合并后会自动应用到生产库。需求先看 `exam_selected` 事件 |
| 32 | 记住选择：点击卡片时写入 `localStorage`（`gokaku:exam:v1`），水合后只给所选卡片加描边和勾号（`aria-current`），不折叠、不重排、不跳转 | 服务端按语言输出固定首页（构建结果仍是 SSG）。水合后折叠或重排卡片会让回访用户的整页内容跳动；勾号和箭头占同一位置，布局不变 |
| 33 | `ja` 首页把卡片放在最上方，并去掉底部的道场一行（`DojoRow`）。`en / zh / vi` 仍显示道场一行 | 卡片是给多数不考 JLPT 的日本用户的入口，放在 JLPT 主视觉下面要先滚过一屏；道场一行展示的是同样四门考试，两处并存是重复 |
| 34 | 已上线考试活跃题数 `< 100` 时显示卖点「解説つきのオリジナル問題」，不显示题数；未上线考试只显示官方构成。JLPT 题数用首页已有的 `countAllQuestions()` 合计，不新增查询 | 计划第 2.5 节第 8 条「冷启动期不晒小数字」 |
| 35 | 点击卡片时上报 `track("exam_selected", { exam, kind, source: "home_picker" })`，不带个人信息 | AGENTS.md 统计规则 |
| 36 | 本 PR 不做顶栏考试切换（草稿 `ExamSwitcher`），也不做「访问考试路径时更新记忆」 | 顶栏切换是计划第 2.5 节第 4 条，单独一个 PR；路径记忆要改各考试页面，和首页卡片无关 |

## 已知但本轮不处理

- Part 1（照片题）需要配图，练习界面还不显示 `image_id`，本轮没有 Part 1 的题，Part 1 卡片显示「问题准备中」。
- 听力音频要合并后由 `audio-generate.yml` 根据 `transcript` 生成。在那之前，Part 2～4 的播放器显示「音声はまだ利用できません」。
- 导航和 sitemap 还没有 TOEIC 入口（决策 3）。`ja` 首页的考试选择卡片链接到 TOEIC 预览页（决策 29）。
- Part 6、7 在手机上，文章在题目上方，长文要来回滚动。`docs/TOEIC_LAUNCH_PLAN.md` 注意点 4 提到的「桌面左文右题、手机文章抽屉」留到有 Part 7 多篇文档的题时再做。
- 答对时的鼓励语（すごい！）在所有界面语言下都是日语，这是 JLPT 时期的品牌设定，TOEIC 是否沿用由站长决定。
