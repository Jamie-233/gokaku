# 新增考试

首页、搜索、导航、今日题和页脚都从登记表读取，不为单门考试改组件。

## 1. 登记考试

在 `src/domain/exams.ts` 的 `EXAM_IDS` 和 `EXAMS` 中各加一项。未开放时：

- `status: "coming_soon"`，`sample`、`startingTarget`、`firstSet` 为 `null`，`targets` 为空数组。首页显示一行“准备中”，不可点。
- `category` 决定首页分类筛选。用到新分类时，在 `EXAM_CATEGORIES` 和 `messages/*.json` 的 `home.categories` 里同时加。
- `searchTerms` 写各语言里常用的叫法，名称本身不用重复。

开放时再填：`sample`（首页例题，免费、不属于题组，四种语言都要有解析和每个错误选项的说明）、`targets`（级别或目标分）、`startingTarget`（默认选中的一项）、`firstSet`（“免费做 10 题”打开的地址），并把 `status` 改为 `"live"`。

## 2. 零食

在 `src/components/home/snacks.tsx` 画一个零食，加进 `EXAM_SNACKS`。同一画风：单个零食、同样粗细的描边、同样的底色圆角，不用红点。零食上没有写字的位置时，首页自动挂一块级别牌；要把级别画进零食里，再加到 `LETTERED_SNACKS`。

## 3. 文案

四种语言都要写：`play.exams.{id}`（名称）、`play.exams.{id}Sub`（全称）、`play.examScale.{id}`（级别或满分）、`play.examRule.{id}`（判分规则）。判分规则以主办方公布的页面为准，不凭印象写。

## 4. 排序

`src/domain/examUi.ts` 按语言决定先后。日语先列面向日本考生的考试。

## 5. 搜索、AI 回答和分享图

未开放的考试也要有计分说明页和考试日程页（`/{exam}/scoring` 与 `/{exam}/schedule`）。做法和核对要求见 `docs/brand-facts.md` 的“新考试要让搜索和 AI 回答引用到”。

日程页只加数据和文案，不改组件：

- 在 `src/domain/examDates.ts` 登记 `lead`（页首回答当下最要紧的日期，按场次报名的考试用 `sittingLead()`）、`sections`（表格或日期列表）、`faq`、官方来源和核对日期。时间一律写日本时间，过期的行和日期自动隐藏，报名状态按当前时间自动切换。
- 文案先找 `examSchedule.{exam}` 下的键，没有再用 `examSchedule` 下的共用键。共用的开头、表头和标签能用就不用重写。
- 句子里的日期写成 `<date>{test}</date>`，手机上整个日期一起换行。中文的标签前后不加空格。

## 6. 开放前

- 题库和模拟考试按 `docs/QUESTION_FORMAT.md` 与 `docs/CONTENT_RULES.md`，数据库约束与登记表一致。
- 学习目标在 `src/practice/studyGoal.ts` 的 `GOAL_OPTIONS` 里加一项，否则不能保存目标。
- 考试页面建在 `src/app/[locale]/{id}/`，地址用 `src/practice/examContext.ts` 的函数生成。
- `pnpm test` 会检查登记项、文案和零食是否齐全。
