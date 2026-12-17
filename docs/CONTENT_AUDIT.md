# 题库质量审计

`scripts/audit-content.ts` 只读 `content/` 下的 CSV，按题号列出待人工复核的线索。它不连接数据库或 R2，不读环境变量，不改题库，也不作为 CI 门槛。`pnpm validate:content` 仍是唯一的合并校验。审计发现问题时退出码仍为 0；只有 CSV 无法读取或 `--out` 不安全时退出 1。

```
node scripts/audit-content.ts                       审计工作区
node scripts/audit-content.ts --ref origin/main     审计某个 git 版本的 CSV
node scripts/audit-content.ts --out .context/audit  指定输出目录（默认 .context/content-audit）
```

`--out` 相对当前目录解析，与 `--root` 无关。输出目录只能不存在、为空或只含本脚本的报告文件，否则拒绝写入并列出无关文件；重复运行会覆盖上一次的报告。

CSV 先经 `src/content/model.ts` 的 `loadContent()` 读取，读取失败时只报错退出，不产出报告。读取成功后再跑一遍 `validateContent()`（不含 R2 检查），错误列在 `summary.md` 的"结构校验"一节。检查规则在 `src/content/audit.ts`，输出格式在 `src/content/auditReport.ts`。

## 范围

只审计 `src/domain/exams.ts` 中状态为 `live` 的考试里 `is_active = true` 的题。停用题和未上线考试（目前是 IT Passport）的题只计数，不进待审清单。例外：已上线考试的模考引用的停用题和不存在的题，分别以 `mock_question_unavailable`、`mock_question_missing` 列出。

"免费卷"指对未购买用户开放的模考：收费考试（JLPT）的第 01 套，或免费考试（TOEIC）的任意一套。"首套"只表示套号为 01。

## 产物

产物写在 `.context/` 下，不提交到仓库。所有产物都不含题干、选项、文章或脚本原文。

| 文件 | 内容 |
| --- | --- |
| `summary.md` | 范围、结构校验结果、四类汇总、每项检查按级别和"其中在免费卷"的题数、待审队列各优先级题数、每套模考与练习池的重合 |
| `summary.json` | 同上的机器可读版本 |
| `items.csv` | 明细：每题每项检查一行，含 `id`、考试、级别、科目、题型、CSV 文件和行号、`is_free`、所在模考、分类、检查、说明 |
| `review-queue.csv` | 按题号合并去重的待审队列：优先级、考试、级别、`id`、分类、检查、所在模考、其中的免费卷 |
| `mock-overlap.csv` | 每套模考每个位置的题号，是否在练习池、`is_free` |

汇总中的计数一律按题号去重。

待审队列按题目命中的最高优先级排序，同级内免费卷的题在前：

1. 在免费卷中，且待核来源（`source_suspect`）或全部语言只有答案模板（`answer_only_explanation`）
2. 其他题的待核来源或答案模板
3. 技术错误
4. 缺解析（`answer_only_translation`、`optional_explanation_missing`）
5. 缺素材和其他待核实项
6. 其他教学风险（重复、多套共用）

模考题同时出现在练习池是现行组卷方式的结果，只在汇总里统计，不进入待审队列。

## 分类

分类只说明线索的性质，不代表结论。

| 分类 | 含义 |
| --- | --- |
| 技术错误 | 数据之间不一致，网站会出错或缺内容。其中模考引用停用或不存在的题、必填语言缺解析、听力题没有 `audio_id` 也没有音频组，`validate:content` 也会拦截；题组 passage 已停用（含因此失去音频）则只有本审计报告 |
| 缺素材 | 题目能用，但缺图片、脚本或某种语言的有效解析 |
| 待核实 | 机器无法判断，需人工查来源或线上资源 |
| 教学风险 | 能正常显示，但讲解或出题方式可能误导学习者 |

## 检查项

| 检查 | 分类 | 判定方式 |
| --- | --- | --- |
| `group_unavailable` | 技术错误 | `group_id` 指向的 passage 不存在或已停用 |
| `listening_no_audio_source` | 技术错误 | 听力题没有 `audio_id`，所属组也没有可用音频 |
| `mock_question_missing` | 技术错误 | `mocks.csv` 引用的题号不在任何题目 CSV 中 |
| `mock_question_unavailable` | 技术错误 | `mocks.csv` 引用了停用的题，多套引用只记一次 |
| `required_explanation_missing` | 技术错误 | `explanationRequired` 为 true 的语言缺解析 |
| `optional_explanation_missing` | 缺素材 | 选填语言（目前是 ja）缺解析，读者回退到英语 |
| `answer_only_translation` | 缺素材 | 部分语言只有"正解は N「…」です"这类答案模板，其他语言有讲解 |
| `listening_no_transcript` | 缺素材 | 听力组有 `audio_id` 但没有 `transcript`，音频要靠手动上传，答后也无法显示脚本 |
| `photograph_no_image` | 缺素材 | TOEIC Part 1 的题和所属组都没有 `image_id`。组里有文字场景时说明中注明 |
| `listening_manual_audio` | 待核实 | 题目单独的 `audio_id` 不对应任何启用且带脚本的组（音频生成只读启用的组），只能靠 R2 手动音频 |
| `source_suspect` | 待核实 | 标签是考试场次（如 `2023-07`）或含"真题""過去問""official"等字样，或解析中引用"JLPT N2 2023.07"这类场次 |
| `answer_only_explanation` | 教学风险 | 每种已有语言的解析都只有答案模板 |
| `duplicate_question` | 教学风险 | 同一考试内题干、选项集合、所属材料和题目音频规范化后完全相同。没有文章或脚本的组按组号区分，不会因同为空而判为重复 |
| `duplicate_stem` | 教学风险 | 不挂组、非听力的题题干规范化后相同、选项不同。同一题干超过 3 题视为题型指示语，不报 |
| `duplicate_passage` | 教学风险 | 不同组的文章或听力脚本规范化后相同 |
| `question_in_multiple_mocks` | 教学风险 | 同一题出现在多套模考 |

规范化指去掉振り仮名和下划线标记、做 NFKC、转小写并删除空白和标点。

答案模板的判定：去掉开头的"正解は／Correct answer:／正确答案为／Đáp án đúng là＋选项号"、紧随其后的正确选项原文（可带引号或括号），以及含考试名或年月的括号和"JLPT N2 2023.07 · …"这类场次引用后，剩余不超过 4 个字符。写在括号里的理由和正文里再次出现的选项文字不会被删掉。

## 局限

- 都是启发式规则，只提示线索。命中不等于有错，没命中也不等于合格。来源、答案唯一性、译文语义、难度是否合适，仍按 `docs/CONTENT_RULES.md` 人工复核和盲答。
- 不审计未上线考试和停用题；它们的问题要等上线或重新启用前另行检查。
- 不检查 R2 中音频和图片是否存在，这由 CI 的 `validate:content` 负责。
- 只能发现完全相同或规范化后相同的重复，近似改写、换词重写的题和与外部题集的相似度都查不出。
- 来源疑点只看标签和解析文字。没有标签的题不代表来源已核实，清空标签也不能消除疑点。
- 练习池按 CSV 的 `is_active` 和 `is_free` 推算。线上数据库、后台导入的题和登录用户的权益不在计算范围内。
- 答案模板只识别 en、ja、zh、vi 四种写法。新增语言后要在 `src/content/audit.ts` 补上对应写法。
