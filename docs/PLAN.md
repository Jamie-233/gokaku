# gokaku.me 实施计划

> 历史记录。当前工作看 [BACKLOG.md](BACKLOG.md)，产品与权限规则看 [AGENTS.md](../AGENTS.md)。旧计划不授予操作权限。

## 第一期范围

1. 骨架：Next.js、next-intl（en / ja / zh / vi）、字体、CI。
2. 数据库：Supabase migration，所有表开启 RLS。
3. 内容：CSV 格式（见 `docs/QUESTION_FORMAT.md`）、`validate:content`、`import:questions`。
4. 登录：Supabase Auth（Google、Facebook、邮箱验证码）。
5. 刷题和错题本：按级别和 SECTION 刷题，服务端判题。
6. 模拟考试：按官方科目和时间限时作答，交卷后计分。
7. 付费：Stripe Checkout 和 webhook，写入 `entitlements`。

每一项是一个分支和一个 PR，按顺序叠加。

## 页面

| 路径 | 内容 | 登录 |
| --- | --- | --- |
| `/[locale]` | 首页 | 否 |
| `/[locale]/login` | 登录 | 否 |
| `/[locale]/jlpt` | 级别列表 | 否 |
| `/[locale]/jlpt/schedule` | 官方考试日期与报名期限（JST） | 否 |
| `/[locale]/jlpt/[level]` | 该级别的 SECTION、题型和模拟考试列表 | 否 |
| `/[locale]/jlpt/[level]/practice/[section]` | 刷题（免费题可试玩，付费题和云端同步需登录） | 否 / 付费题是 |
| `/[locale]/jlpt/[level]/mock/[mockId]` | 模拟考试 | 是 |
| `/[locale]/jlpt/[level]/mock/[mockId]/result/[sessionId]` | 模拟考试成绩 | 是 |
| `/[locale]/mistakes` | 错题本（未登录用本地，登录后读云端） | 否 / 云端是 |
| `/[locale]/pricing` | 会员和单次购买 | 否 |
| `/[locale]/account` | 会员状态和购买记录 | 是 |

## 数据模型

所有表开启 RLS。下表中“客户端”指使用 anon key 的浏览器请求。

| 表 | 内容 | 客户端可读 | 写入方 |
| --- | --- | --- | --- |
| `profiles` | user_id、role（`user` / `admin`）、界面语言 | 本人 | 本人（role 除外） |
| `questions` | 题目（解析除外） | 否 | 导入脚本 |
| `question_explanations` | 题目解析，每题每种语言一行 | 否 | 导入脚本 |
| `passages` | 文章和音频组 | 否 | 导入脚本 |
| `mocks` / `mock_questions` | 模拟考试组卷 | 否 | 导入脚本 |
| `attempts` | 每次作答：user_id、question_id、选项、是否正确、mock_session_id | 本人 | 服务端 |
| `mock_sessions` | user_id、mock_id、状态、开始和交卷时间、成绩 | 本人 | 服务端 |
| `entitlements` | user_id、scope、expires_at、Stripe 来源 | 本人 | 仅 Stripe webhook |
| `stripe_events` | 已处理的 Stripe event ID | 否 | 仅 Stripe webhook |

- 题目内容一律由服务端读取：先 `hasAccess()`，再只返回题干和选项。正确答案和解析在作答提交后由服务端返回。
- 错题本不单独建表：某题本人最近一次作答错误即在错题本中，答对后自动移出。
- 题目永不物理删除，`attempts` 外键指向题目，题目停用后记录仍然有效。

## 权限

- `hasAccess(user, scope)` 是唯一的判断入口。`all` 覆盖一切，`exam:jlpt` 覆盖 JLPT 的全部级别和模拟题，`level:n3` 覆盖 N3 的刷题和全部 N3 模拟题，`mock:n3-01` 只覆盖这一套模拟题。
- 有效条件：`expires_at` 为 null 或晚于当前时间。
- `is_free = true` 的题不需要权限。

## 付费

- 商品和价格只在 Stripe Dashboard 中维护，代码不保存 Price ID。每个 Price 在 metadata 里写 `scope`（考试通行证为 `exam:jlpt` 等，所有考试捆绑包为 `all`，也兼容 `level:n3`、`mock:n3-01`），可选写 `plan`（`monthly` / `annual` / `lifetime`）、`compare_at_amount`（划线原价，最小货币单位）、`early_bird_limit`（早鸟名额上限，按 Price 的 `scope` 分开计数，只计 Stripe 购买的终身权限；只对 `exam:{exam}` 通行证生效，`all` 捆绑包不做早鸟，写了也忽略）和 `early_bird_ends_at`（早鸟截止时间，ISO 8601 带时区，如 `2027-04-07T17:00:00+09:00`）。名额满或到截止时间（先到为准）后早鸟价不再展示、不能结账，同档改为展示不带早鸟 metadata 的原价 Price，所以每种币种都要同时建好原价 Price。JLPT 早鸟截止时间取下一回 JLPT 日本国内报名截止时间（JEES 公布后填写）。以后每门考试上线时是否开早鸟，按 JLPT 早鸟的销售数据决定；开的话名额独立，JLPT 早鸟用户不自动获得其他考试，可另发 promotion code。
- `/pricing` 按通行证分标签（`?exam=jlpt|toeic|itpassport|eiken|all`），每个标签只取同一 `scope` 的 Price 选月付、年付、终身三档，不同考试的价格互不影响。考试在 `src/domain/exams.ts` 里不是 `live` 时，即使 Stripe 已建 Price 也不展示、不能结账；考试改为 `live` 并在 Stripe 建好 `scope = exam:{exam}` 的 Price 后，标签自动出现，不用改代码。「在售」要两个条件同时成立：`live` 保证页面卖的内容已经上线，Stripe Price 是价格的唯一来源，代码里不写价格；只有其中一个时标签不出现，`?exam=` 指向未在售的通行证时显示第一个标签。Stripe 不可用时只预览 JLPT 价格，不预览其他考试。各通行证的文案（标题、免费内容、各档权益）在 `messages/*.json` 的 `pricing.passes.{key}`，只写该考试已经提供的内容：TOEIC 上线时只有按 Part 刷题，文案不提模拟考试和分数预测。
- JLPT 通行证三档（`scope = exam:jlpt`，按界面语言自动切换本地币种并在 Stripe Checkout 按同币种结算，未建币种时回退 USD）：
  - **USD（en）**：月度冲刺 `$7.99 / 月` · 年度会员 `$49 / 年` · 终身买断早鸟 `$59`（原价 `$119`）。
  - **JPY（ja）**：月度冲刺 `¥1,200 / 月` · 年度会员 `¥7,400 / 年` · 终身买断早鸟 `¥8,800`（原价 `¥17,800`）。
  - **CNY（zh）**：月度冲刺 `¥58 / 月` · 年度会员 `¥348 / 年` · 终身买断早鸟 `¥428`（原价 `¥858`）。
  - **VND（vi）**：月度冲刺 `199,000₫ / 月` · 年度会员 `1,199,000₫ / 年` · 终身买断早鸟 `1,490,000₫`（原价 `2,990,000₫`）。
- 订阅型 Price 对应会员，`expires_at` 取订阅当前周期结束时间，续费和取消由 webhook 更新；订阅管理通过 Stripe Customer Portal 提供。一次性 Price 对应买断，`expires_at` 为 null。
- `/pricing` 从 Stripe 读取带有效 `scope` metadata 的有效 Price 列表来展示，并支持 Stripe Checkout（含卡、Apple Pay、Google Pay）。
- webhook（`/api/stripe/webhook`）校验签名，按 event ID 在 `stripe_events` 表幂等处理。Preview 环境只用测试模式密钥。

## 模拟考试

试卷科目和解答时间（出处：JEES「2026年第2回試験実施案内」 https://info.jees-jlpt.jp/info/2026-2jisshiannnai.html ）：

| 级别 | 科目和解答时间 |
| --- | --- |
| N1 | 言語知識（文字・語彙・文法）・読解 110 分；聴解 55 分 |
| N2 | 言語知識（文字・語彙・文法）・読解 105 分；聴解 50 分 |
| N3 | 言語知識（文字・語彙）30 分；言語知識（文法）・読解 70 分；聴解 40 分 |
| N4 | 言語知識（文字・語彙）25 分；言語知識（文法）・読解 55 分；聴解 35 分 |
| N5 | 言語知識（文字・語彙）20 分；言語知識（文法）・読解 40 分；聴解 30 分 |

- 模拟考试状态：`in_progress` → `submitted`。服务端记录开始时间，超时后自动按已答部分交卷。
- 计分按官方的得点区分进行：在每个得点区分内按答对比例折算到该区分的满分，再按总分合格点和各区分基準点判定。官方的实际计分是等化后的尺度得点，模拟成绩页面会标明“推定”。

得点区分、合格点和基準点（已按官方 https://www.jlpt.jp/guideline/results.html 核对）：

| 级别 | 得点区分（满分） | 总分合格点 | 各区分基準点 |
| --- | --- | --- | --- |
| N1 | 言語知識 60 / 読解 60 / 聴解 60 | 100 / 180 | 各 19 |
| N2 | 言語知識 60 / 読解 60 / 聴解 60 | 90 / 180 | 各 19 |
| N3 | 言語知識 60 / 読解 60 / 聴解 60 | 95 / 180 | 各 19 |
| N4 | 言語知識・読解 120 / 聴解 60 | 90 / 180 | 38 / 19 |
| N5 | 言語知識・読解 120 / 聴解 60 | 80 / 180 | 38 / 19 |

## 时间显示

数据库存 UTC。会员到期时间等一律按 Asia/Tokyo 显示并标注 JST。

## 测试

- 单元：计分和合格判定、`hasAccess()`、webhook 处理、内容校验和导入、RLS policy（在 PGlite 中执行全部 migration 后以 anon 和 authenticated 角色查询）。
- E2E（Playwright）：登录、刷题作答、模拟考试交卷、购买并开通权限。需要 Supabase 项目和 Stripe 测试模式密钥才能运行。
