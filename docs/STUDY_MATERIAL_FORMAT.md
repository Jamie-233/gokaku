# 学习资料上传规则（高频词汇 / 语法清单 / 教材伴学 / MP3 音频）

除题库与模拟考（见 `docs/QUESTION_FORMAT.md`）外，后台 `/admin/import` 与命令行（`pnpm validate:study` / `pnpm import:study`）支持按统一标准批量上传学习资料，均按 ID / slug 做幂等 upsert，不删除既有数据。

> 版权规范：严禁直接复制或改写《大家的日语》等市售教材的原课文、原版录音或历年真题。教材模块采用「按课次进度对齐 + 原创词条详解、原创语法笔记与原创例句」的伴学模式。

## 1. 高频词汇表（Excel 工作表 `词汇` 或 `vocab.csv`）

| 列名（英文 / 中文表头均可） | 必填 | 格式与说明 |
| --- | --- | --- |
| `id` / `编号` | 是 | `{LEVEL}-WORD-{NNNN}`，例如 `N4-WORD-0001`，导入后不可改 |
| `level` / `级别` | 否* | `n5`～`n1`（可从 ID 自动推导） |
| `word` / `单词` | 是 | 词汇原文，如 `思う` |
| `reading` / `读音` | 否 | 假名读音，如 `おもう` |
| `pitch_accent` / `声调` | 否 | 音调标记，如 `②`、`⓪` |
| `part_of_speech` / `语法符号` / `词性` | 否 | 词性与动词分类，如 `動1・他動詞`、`な形容詞` |
| `meaning_en` / `英文释义` | 是 | 英文核心释义 |
| `meaning_zh` / `中文释义` | 是 | 中文核心释义 |
| `meaning_vi` / `越南语释义` | 是 | 越南语核心释义 |
| `meaning_ja` / `日语释义` | 否 | 日语释义（未填时前端自动回退英语） |
| `usage_zh` / `使用语境` / `usage_en` / `usage_ja` / `usage_vi` | 否 | 使用语境、搭配与辨析详解 |
| `example_ja` / `例句` | 否 | 原创日语例句（支持 `{漢字\|かな}` 振り仮名；多条可用换行或 `\|\|` 分隔） |
| `example_en` / `example_zh` / `example_vi` | 否 | 与 `example_ja` 对应的多语言翻译 |
| `audio_id` / `音频文件名` | 否 | 如 `N4-WORD-0001`（或 `N4-WORD-0001.mp3`），对应 R2 上的 `.mp3`；未上传 mp3 时前端自动用浏览器日语朗读兜底 |
| `frequency_tier` / `频率` | 否 | `high`（高频，默认） / `medium`（中频） / `low`（低频） |
| `frequency_rank` / `词频排名` | 否 | 正整数词频排序（参考频次表，越小越靠前） |
| `tags` / `标签` | 否 | 逗号分隔标签，如 `感情,核心動詞` |
| `textbook_slug` / `教材` | 否 | 关联教材代号，如 `minna-1`、`minna-2`、`jlpt-core` |
| `lesson_no` / `课次` | 否 | 1～200，对应教材第几课 |
| `sort_order` / `排序` | 否 | 正整数展示顺序 |
| `is_free` / `免费` | 否 | `true` / `false`（或 `是` / `否`），默认 `false` |
| `is_active` / `启用` | 否 | `true` / `false`，停用设 `false` 而非删行 |

## 2. 原创语法清单（Excel 工作表 `语法` 或 `grammar.csv`）

| 列名（英文 / 中文表头均可） | 必填 | 格式与说明 |
| --- | --- | --- |
| `id` / `编号` | 是 | `{LEVEL}-GRAM-{NNNN}`，例如 `N3-GRAM-0001` |
| `level` / `级别` | 否* | `n5`～`n1`（可从 ID 自动推导） |
| `pattern` / `语法点` | 是 | 句型名称，如 `〜たびに` |
| `reading` / `读音` | 否 | 读音假名 |
| `connection` / `接续方式` | 否 | 接续规则，如 `動詞辞書形／名詞の＋たびに` |
| `meaning_en` / `meaning_zh` / `meaning_vi`（`meaning_ja` 选填） | 是 | 各语言核心含义 |
| `usage_en` / `usage_ja` / `usage_zh` / `usage_vi` | 否 | 使用语境、限制与近义辨析 |
| `example_ja` + `example_en` / `example_zh` / `example_vi` | 否 | 原创例句与对应翻译（支持 `{漢字\|かな}`） |
| `frequency_tier` / `频率` | 否 | `high`（高频） / `medium`（中频） / `low`（低频） |
| `tags` / `textbook_slug` / `lesson_no` / `sort_order` / `is_free` / `is_active` | 否 | 与词汇表一致 |

## 3. 教材目录（Excel 工作表 `教材` 或 `textbooks.csv`）

| 列名 | 必填 | 说明 |
| --- | --- | --- |
| `slug` / `教材代号` | 是 | 小写字母、数字与连字符，如 `minna-1`、`minna-2` |
| `level_range` / `级别范围` | 否 | 如 `N5`、`N4`、`N5–N1` |
| `title_en` / `title_ja` / `title_zh` / `title_vi` | 至少一项 | 教材伴学名称 |
| `description_en` / `description_ja` / `description_zh` / `description_vi` | 否 | 简介与版权独立声明 |
| `lesson_count` / `总课数` | 否 | 1～200 |
| `sort_order` / `is_active` | 否 | 展示顺序与启用状态 |

## 4. MP3 音频上传规则（Cloudflare R2）

- 文件名必须严格匹配 ID 并以 `.mp3` 结尾，上传后自动放进 R2 的 `audio/jlpt/{level}/{分类}/` 目录：
  - 听力题目或音频组：`N3-LIS-0001.mp3`、`N3-LIS-G001.mp3`
  - 词汇发音：`N4-WORD-0001.mp3`
- 单个文件不超过 15 MB，推荐 64–128 kbps 单声道 MP3。
- 可直接在后台 `/admin/import` 的「MP3 音频上传」面板批量上传到 Cloudflare R2；付费条目的音频自动经 `/api/audio/[audioId]` 做 `hasAccess()` 权限校验后签发 5 分钟临时访问 URL。
