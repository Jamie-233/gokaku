# 题目数据格式

题目源文件是 UTF-8 CSV（带表头，逗号分隔，含逗号或换行的字段用双引号包住）。每个考试的每个级别一个目录 `content/{exam}/{level}/`，题目文件按 SECTION 的小写命名。考试、级别、SECTION 和 ID 前缀以 `src/domain/exams.ts` 为准，没有级别的考试用 `all`。JLPT 的目录如下：

```
content/jlpt/n3/
  voc.csv        文字・語彙
  gra.csv        文法
  rea.csv        読解
  lis.csv        聴解
  passages.csv   读解文章和听力音频组
  mocks.csv      模拟考试的组卷
```

其他考试的目录：

```
content/itpassport/all/   str.csv  mgt.csv  tec.csv  passages.csv  mocks.csv
content/toeic/all/        lis.csv  rea.csv  passages.csv  mocks.csv
content/eiken/{3,pre2,pre2plus,2,pre1,1}/   rea.csv  lis.csv  wri.csv  passages.csv  mocks.csv
```

ID 格式见 `AGENTS.md`（例如 `ITPASS-STR-0001`、`TOEIC-REA-G001`、`toeic-01`）。

`content/` 只放原创题（站长编写，或 AI 起草并经站长审核）。开发用的示例题放在 `tests/fixtures/content/`，不会导入生产库。

## 题目（voc / gra / rea / lis.csv）

| 列 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | `{LEVEL}-{SECTION}-{NNNN}`，例如 `N3-VOC-0001`。LEVEL 和 SECTION 必须与文件位置一致。导入后不可改。 |
| `question_type` | 是 | 题型代码，必须在下方题型表中，且属于该级别和该 SECTION。 |
| `group_id` | 否 | 所属文章或音频组，指向 `passages.csv` 的 `id`。読解题必填。 |
| `group_order` | 有 `group_id` 时必填 | 在组内的顺序，从 1 开始，组内不重复。 |
| `stem` | 是* | 题干（日语）。*只靠音频出题的听力题可以为空。 |
| `choice_1` ～ `choice_4` | 1～3 必填 | 选项。只有 3 个选项的题（如即時応答）`choice_4` 留空。 |
| `answer` | 是 | 正确选项序号 1～4，必须指向非空选项。 |
| `explanation_{语言代码}` | 见说明 | 每种语言一列，例如 `explanation_vi`。`src/i18n/languages.ts` 中 `explanationRequired` 为 true 的语言（目前是 vi、zh、en）必须有这一列且不能为空；其他已登记语言的列可以没有或留空，缺少时网站回退到英语解析。未登记的语言列会被拒绝。 |
| `audio_id` | 听力题按需 | 音频文件 ID，对应 R2 上的 `audio/jlpt/{level}/listening/{audio_id}.mp3`。为空时使用所属音频组的音频。 |
| `image_id` | 否 | 配图 ID，对应 R2 上的 `{image_id}.png`。例外：`src/content/localImages.ts` 登记的配图随仓库放在 `public/images/toeic/{image_id}.jpg`，目前只有 TOEIC Part 1 的 6 道免费题（`TOEIC-LIS-0085`～`0090`），只能填在与配图同 ID 的免费题行上。这类题在作答前不下发所属题组的 `body`（文字场景）和选项文字，文字场景由考生点按后加载。 |
| `is_free` | 是 | `true` / `false`。免费题未登录也可以看到题干，但作答仍需登录。 |
| `is_active` | 是 | `true` / `false`。不再使用的题设为 `false`，不要删除行。 |
| `tags` | 否 | 逗号分隔。`point:{词条 ID}` 指定这道题的考点，例如 `point:N2-GRAM-0011`，可以写多个；作答后显示该词条的例句和详情。词条必须在 `content/{exam}/study/` 中存在（`tests/scripts/pointTags.test.ts` 检查）。 |

## 文章和音频组（passages.csv）

| 列 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | `{LEVEL}-{SECTION}-G{NNN}`，例如 `N3-REA-G001`、`N3-LIS-G001`。 |
| `body` | 読解必填 | 文章正文（日语）。 |
| `audio_id` | 聴解必填 | 音频文件 ID，通常与组 ID 相同。 |
| `image_id` | 否 | 配图 ID（例如情報検索的图表）。 |
| `is_active` | 是 | `true` / `false`。 |

## 模拟考试组卷（mocks.csv）

| 列 | 必填 | 说明 |
| --- | --- | --- |
| `mock_id` | 是 | 小写，`{level}-{NN}`，例如 `n3-01`。也是权限 scope `mock:n3-01` 的名字。 |
| `position` | 是 | 在该套模拟题中的出题顺序，从 1 开始，不重复。 |
| `question_id` | 是 | 题目 ID。同一套模拟题中不能重复。 |

模拟题的试卷科目（試験科目）和时间按级别固定，见 `docs/PLAN.md`。题目按 `position` 顺序归入它 SECTION 对应的科目。

## 文本标记

题干、选项、文章和解析中可以用两种标记：

| 写法 | 显示 |
| --- | --- |
| `{漢字\|かんじ}` | 振り仮名，渲染为 `<ruby>漢字<rt>かんじ</rt></ruby>` |
| `[[語句]]` | 下划线，用于漢字読み、表記、言い換え等题型中考查的词 |

换行直接写在带双引号的字段里。不支持其他 HTML。

## 题型表

| 代码 | 名称 | SECTION | N1 | N2 | N3 | N4 | N5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `kanji_reading` | 漢字読み | VOC | 6 | 5 | 8 | 7 | 7 |
| `orthography` | 表記 | VOC | | 5 | 6 | 5 | 5 |
| `word_formation` | 語形成 | VOC | | 5 | | | |
| `contextual_definition` | 文脈規定 | VOC | 7 | 7 | 11 | 8 | 6 |
| `paraphrase` | 言い換え類義 | VOC | 6 | 5 | 5 | 4 | 3 |
| `usage` | 用法 | VOC | 6 | 5 | 5 | 4 | |
| `grammar_form` | 文法形式の判断 | GRA | 10 | 12 | 13 | 13 | 9 |
| `sentence_composition` | 文の組み立て | GRA | 5 | 5 | 5 | 4 | 4 |
| `text_grammar` | 文章の文法 | GRA | 5 | 5 | 5 | 4 | 4 |
| `short_passage` | 内容理解（短文） | REA | 4 | 5 | 4 | 3 | 2 |
| `mid_passage` | 内容理解（中文） | REA | 9 | 9 | 6 | 3 | 2 |
| `long_passage` | 内容理解（長文） | REA | 4 | | 4 | | |
| `integrated_reading` | 統合理解 | REA | 3 | 2 | | | |
| `thematic_reading` | 主張理解（長文） | REA | 4 | 3 | | | |
| `information_retrieval` | 情報検索 | REA | 2 | 2 | 2 | 2 | 1 |
| `task_listening` | 課題理解 | LIS | 5 | 5 | 6 | 8 | 7 |
| `point_listening` | ポイント理解 | LIS | 6 | 6 | 6 | 7 | 6 |
| `summary_listening` | 概要理解 | LIS | 5 | 5 | 3 | | |
| `verbal_expression` | 発話表現 | LIS | | | 4 | 5 | 5 |
| `quick_response` | 即時応答 | LIS | 11 | 12 | 9 | 8 | 6 |
| `integrated_listening` | 統合理解 | LIS | 3 | 4 | | | |

数字是一套考试中该题型的小题数（官方"小問数の目安"），空格表示该级别不考这个题型。数据和出处在 `src/content/examBlueprint.ts`，规则见 `docs/CONTENT_RULES.md`。某级别不考的题型只能出现在 `is_active = false` 的题里。

### 其他考试的题型

| 代码 | 名称 | 考试 | SECTION | 需要 `group_id` |
| --- | --- | --- | --- | --- |
| `toeic_photographs` | Part 1 Photographs | TOEIC | LIS | 否 |
| `toeic_question_response` | Part 2 Question-Response | TOEIC | LIS | 否 |
| `toeic_conversations` | Part 3 Conversations | TOEIC | LIS | 是 |
| `toeic_talks` | Part 4 Talks | TOEIC | LIS | 是 |
| `toeic_incomplete_sentences` | Part 5 Incomplete Sentences | TOEIC | REA | 否 |
| `toeic_text_completion` | Part 6 Text Completion | TOEIC | REA | 是 |
| `toeic_single_passages` | Part 7 Single Passages | TOEIC | REA | 是 |
| `toeic_multiple_passages` | Part 7 Multiple Passages | TOEIC | REA | 是 |
| `itpassport_strategy` | ストラテジ系 | IT Passport | STR | 否 |
| `itpassport_management` | マネジメント系 | IT Passport | MGT | 否 |
| `itpassport_technology` | テクノロジ系 | IT Passport | TEC | 否 |

TOEIC 的题型对应官方 Part 1–7，IT Passport 全部为四选一，按分野区分。英検各级的题型还没有登记，在登记之前英検的题目无法通过校验。官方结构和出处见 `docs/MULTI_EXAM_PLAN.md`。模拟考试组卷目标见 `src/content/examBlueprint.ts`。

## 校验规则（`pnpm validate:content`）

- 表头包含所有必需列，没有未知列或重复列；列的顺序不限。必填字段非空。
- `id` 格式正确，与文件所在考试、级别和 SECTION 一致，在整个 `content/` 中唯一。
- `question_type` 存在于题型表，且属于该考试和该 SECTION；JLPT 中 `is_active = true` 的题，题型还必须属于该级别的官方构成。
- 需要 `group_id` 的题型（JLPT 的读解，TOEIC 的 Part 3、4、6、7）必须填写 `group_id`。
- `answer` 在 1～4，且对应的选项非空。
- `group_id` 指向存在的 passage，同组 `group_order` 不重复。
- `is_free`、`is_active` 只能是 `true` / `false`。
- 标记成对闭合。
- `mocks.csv` 引用的题目存在且属于同一级别，`position` 连续且不重复。
- JLPT 的每套模拟考试与官方构成完全一致：题目都是 `is_active = true`，每个题型的题数等于题型表中的数字，按官方大问顺序排列；同一组（文章或音频组）的题全部收录、连续且按 `group_order` 排列；同一级别的两套模拟考试不共用题目。
- 引用的 `audio_id`、`image_id` 在 R2 中存在（需要 R2 凭证。本地没有凭证时跳过这一项并给出提示，CI 中必须检查）。随仓库打包的配图改为检查 `public/` 下的文件，并且只能用在登记的免费题上。
- 已经导入过的 `id` 不能从 CSV 中消失（需要 `is_active = false` 而不是删行）。CI 对比 `main` 上的 CSV 检查。
- `mocks.csv` 由 `pnpm build:mocks` 生成，导入时每套模拟考试整体替换（一次事务）。从 `mocks.csv` 中拿掉的模拟考试要在同一个 PR 里写 migration 把 `mocks.is_active` 设为 `false`。
