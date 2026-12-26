# 每日一题社媒素材

`pnpm social:daily` 从 `content/` 的题库里每天挑题，生成各平台的图片、听力短视频和文案。同一天重复运行结果相同。

## 每天推哪门考试

- 一天只推一门考试。JLPT 每周五天，TOEIC 每周二和周五（东京时间），在 `src/social/rotation.ts` 的 `EXAM_BY_WEEKDAY` 改。图片、短片、后台排期草稿都按这一张表。
- 只推 `src/domain/exams.ts` 里已开放（`live`）的考试。未开放的考试没有推广资料，传给 `--exam` 会报错，文案测试会检查它们没有出现。
- 每个平台每天最多自动发一条，与考试数量无关。
- 每门考试各自计算用过的题，一门考试的题用完一轮才重复。
- 考试之间的差别（出题范围、图上的标签、练习链接、话题标签、技巧、怪兽手里的零食）都在 `src/social/exams/{考试}.ts`。TOEIC 只出 Part 5：英文句子，四个选项，选项标记 A～D，练习链接是 `/toeic/practice/part-5?set=10`。

## 命令

```bash
pnpm social:daily [--date YYYY-MM-DD] [--exam toeic] [--level n3] [--out .social]
```

- `--date`：默认是东京时间的今天。
- `--exam`：指定考试（`jlpt` 或 `toeic`），默认按当天轮到的考试。
- `--level`：只出一个级别；默认 N5～N1 各一题。听力视频也只从这个级别里选。不写 `--exam` 时按 JLPT 处理。TOEIC 不分级别，每次一题。
- `--out`：输出根目录，默认 `.social/`（已在 `.gitignore` 中）。

## 输出

```text
.social/
  audio-seconds.json              听力音频压缩停顿后的时长缓存（按 R2 键名）
  2026-12-07/
    captions.md                   当天所有文案和上传顺序
    n3/xiaohongshu/1-cover.png …  小红书 4 张（中文，不出现网址）
    n3/instagram/1-cover.png …    Instagram 4 张（英文，带 gokaku.me）
    n3/x-ja/2-question.png        X 日文帖的题目图和答案图（日文）
    n3/x-ja/3-answer.png
    toeic/xiaohongshu/1-cover.png …  TOEIC 日的图片，文件名与上面相同
    listening/N4-LIS-0009.mp4     听力短视频（1080×1920，H.264 + AAC，≤ 20 秒）
```

图片 1080×1350。视频只从压缩停顿后能放进 20 秒的听力题里选（音频 + 倒计时 + 答案页，时长规则在 `src/social/timeline.ts`）；当天没有合适的题时不生成视频，`captions.md` 里会写明原因。TOEIC 日没有听力短视频。

## 各平台怎么发

| 平台 | 文件 | 做法 |
| --- | --- | --- |
| 小红书 | `{级别或 toeic}/xiaohongshu/1～4` | 图文笔记，按 1→4 顺序上传；标题和正文用 `captions.md` 的「小红书」段。正文和图片都不放网址，也不说网址在哪里，只请人关注和评论。个人简介里也不要放网址：小红书 2025-03-12 起施行的《交易导流违规管理细则》把用户资料列为常见违规位置（[光明网转载](https://m.gmw.cn/2025-03/12/content_1303989067.htm)，2026-12-26 核对）。 |
| Instagram | `{级别或 toeic}/instagram/1～4` | 轮播帖，按 1→4 顺序上传；用「Instagram」段的 Caption。 |
| X（英文） | `instagram/2-question.png`，`instagram/3-answer.png` | 先发 Post 1 配题目图（或改用投票选项）；几个小时后在同一串里回复，配答案图，回复里才有答案和练习链接。 |
| X（日文） | `x-ja/2-question.png`，`x-ja/3-answer.png` | 同上，用「X（ja）」段的文案。 |
| TikTok / YouTube Shorts / Instagram Reels | `listening/{ID}.mp4` | 竖屏视频，按语言用对应段落的文案；只有 Shorts 的说明里放带 UTM 的链接。 |

## 运行环境

- Node 和 `pnpm install` 后的依赖。
- Playwright Chromium：`pnpm exec playwright install chromium`。
- ffmpeg 和 ffprobe 在 PATH 里（macOS：`brew install ffmpeg`）。
- `.env.local` 里有 `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`，用来下载听力音频；没有时只出图片和文案，`captions.md` 写明跳过视频。音频缺失时先跑 `pnpm generate:audio --upload`。
- 能访问 `fonts.googleapis.com`：图片用网站同款字体（Baloo 2、M PLUS Rounded 1c、Noto Sans JP）加中文用的 Noto Sans SC，渲染时从 Google Fonts 加载，不依赖本机字体。字体没加载成功时脚本直接报错，不会出错字的图。

## 每日清单

1. `pnpm social:daily`，看终端列出的文件和视频 ID。
2. 打开 `captions.md`，确认题目、答案和解析没有问题；如果写了「今天不发视频」，当天跳过短视频。
3. 小红书和 Instagram：按 1→4 顺序上传图片，粘贴对应文案。
4. X：先发英文和日文的 Post 1，几个小时后各自回复答案图和回复文案。
5. TikTok、Shorts、Reels：上传 `listening/` 里的视频，粘贴对应语言的文案。

## 动画短片

`pnpm social:munch` 用一套模板生成竖屏动画：ワスレ吃掉三个错误选项，剩下的就是正解，最后一屏写「每天 10 题，饿扁忘题怪。」（各语言版本见 `src/social/copy.ts`），并引导到免费练习：JLPT 是该级别的诊断，TOEIC 是 Part 5 十题。怪兽拿着当天考试的零食，零食上写级别或 Part：JLPT 是芝麻饭团，TOEIC 是甜甜圈。换题、换语言都不用改动画。

```bash
pnpm social:munch [--date YYYY-MM-DD] [--exam toeic] [--language en] [--level n2] [--question ID] [--stills 0,5,11]
```

- 同一天四种语言用同一道题，标题、题型、说明、解析和结尾按语言切换，题干和选项保持考试本身的语言。`--language` 可重复，默认全部语言。
- 选题在 `src/social/munch/pick.ts`：公开免费、四个短选项、短题干、四种语言都有短解析。字数上限按考试设定。合格的题按级别数量均匀穿插，全部用完才重复。每天的定时任务按 `social_videos` 里的记录选没用过的题，题库增减题目不影响；不带 `--upload` 时只按日期推算。
- `--exam`、`--level`、`--question` 只用于本地预览，不能和 `--upload` 一起用。
- 文案在 `src/social/munch/copy.ts`，时长随题干和解析长度变化，上限 20 秒。
- 文字放不下、字体没加载、尺寸或时长不对、没有声音时脚本报错，不留下可发布的清单。
- 输出 `munch/{版本}-{ID}.mp4` 和 `munch/manifest.json`（时长和各平台文案）。版本是四种语言，加上画面和文案都不出现网址的 `zh-plain`（小红书用）。说明里的链接带 `utm_campaign=munch` 和题目 ID，不写答案。
- 每天 JST 06:00 自动生成并存好。打开 `/admin/social` 的「一键发布」，选语言、点平台：手机打开系统分享面板并带上视频和文案，文案同时复制到剪贴板；电脑下载视频、复制文案并打开该平台的发布页。最后的发布由站长点。
- 不用脚本登录或操作各平台的网页，以免违反平台规则导致账号被封。能自动发布的平台只走官方接口。
- 声音由脚本合成，不使用外部素材。
- 本机没有 ffmpeg 时，在 GitHub 的 Actions 里手动运行 `Social video`（可填日期、考试和语言），从 artifact 下载成片。

## 新增考试

考试在 `src/domain/exams.ts` 开放之后才做：

1. 在 `src/social/exams/` 新建一个 `SocialProfile`，写明出哪些题型、图上的标签、练习链接、各平台话题标签、技巧、短片的字数上限和引导文字。没有听力短视频时 `listening` 填 `null`。
2. 在 `src/social/profile.ts` 的 `SOCIAL_PROFILES` 把该考试的 `null` 换成它。
3. 需要新的零食图案时加到 `src/social/snacks.ts`。画面里不用红色圆点。
4. 在 `src/social/rotation.ts` 的 `EXAM_BY_WEEKDAY` 给它分配星期，并更新 `src/social/profile.test.ts` 里的星期表。
5. 运行 `pnpm test`，再用 `--exam` 出图，短片加 `--stills 1,6,9,12,16`，逐张看有没有放不下或断行难看的地方。

## YouTube 自动发布

每天的短片存好后，自动把英语版公开发布到 `/admin/social` 里连接的频道。同一天只发一条：先在 `social_posts` 占位再上传，YouTube 明确拒绝时记为失败、可以重试，结果不明时不重发，需到频道确认。

首次设置由站长完成：

1. 用频道所属的 Google 账号打开 [Google Cloud](https://console.cloud.google.com/)，新建一个单独的项目，不要用网站登录所在的项目。
2. 在该项目启用 YouTube Data API v3。
3. 在 Google Auth Platform 填写应用名称和邮箱，受众类型选外部（External）。在「品牌塑造」填应用首页 `https://gokaku.me`、隐私权政策 `https://gokaku.me/privacy`、服务条款 `https://gokaku.me/terms`，已获授权的网域填 `gokaku.me`，不上传徽标（上传后需要送审），保存。再到「目标对象」点「发布应用」，状态变为正式版；停留在测试状态时授权 7 天后失效。
4. 新建 OAuth client，类型选 Web application，回调地址填 `https://gokaku.me/api/admin/social/youtube/callback`。密钥只在创建时显示一次，设置可能要几分钟到几小时后才生效。
5. 把 Client ID 和 Client secret 填到 Vercel 的 `YOUTUBE_CLIENT_ID`、`YOUTUBE_CLIENT_SECRET`，只勾选 Production，然后重新部署。
6. 打开 `/admin/social` 点「连接 YouTube」，选 Gokaku 频道。应用没有送审，Google 会提示「未经验证」，点「高级」继续，两项权限都勾上。

授权失效时自动发布停止，每日任务会失败，后台显示重新连接。

## Instagram 自动发布

每天的短片存好后，同一个任务把英语版公开发成 `/admin/social` 里连接的账号的 Reel，只走 Meta 官方接口。规则与 YouTube 相同：同一天只发一条，Meta 明确拒绝时记为失败、可以重试，结果不明时不重发，需到账号确认。两个平台互不影响。

Meta 的应用和接口不收费。只发自己的账号不需要提交 App Review。

首次设置由站长完成，按顺序做：

1. 在 Instagram 把账号切换成专业账号（商业或创作者），并保持公开。
2. 用自己的 Facebook 账号打开 [Meta Business Suite](https://business.facebook.com/)，确认这个 Instagram 账号所在的商业资产组合由你完全控制。
3. 用同一个 Facebook 账号打开 [新建应用](https://developers.facebook.com/apps/creation/)，第一次使用时先注册开发者。用例选 Manage messaging & content on Instagram。商业资产组合一步选 Create a business portfolio，给应用单独建一个：Meta 要求它和 Instagram 账号所在的组合不是同一个。不要改动网站 Facebook 登录正在用的应用。
4. 在应用里打开 Use cases > Manage messaging & content on Instagram > Customize > API setup with Unified login，展开 Configure your app，点 Create new configuration：
   - 授权有效期选永不过期。
   - 点 Edit permissions，保留 `instagram_basic` 和 `instagram_content_publish`，去掉广告和评论权限。`instagram_manage_messages` 是 Meta 固定带上的，去不掉，本站不使用。
   - 只能选 60 天有效期时，另外加上 `business_management`，每日任务用它自动续期。
   - 点 Use this configuration。Redirect URL 填 `https://gokaku.me/api/admin/social/instagram/callback`，点 Save。
   - 复制 Login URL，其中 `config_id=` 后面的数字就是配置编号。
5. 打开 App settings > Basic，隐私政策和数据删除说明的网址都填 `https://gokaku.me/privacy`，上传图标，类别选教育。在这一页记下 App ID 和 App secret，不要用名称带 Instagram 的那一组。
6. 打开左侧的 Publish，把应用发布。Meta 文档写明，未发布的应用产生的内容可能只有应用成员看得到。如果这一步要求 App Review 或商业验证，先停下，不要提交。
7. 把三个值填到 Vercel，只勾选 Production，然后重新部署：App ID 填 `META_APP_ID`，App secret 填 `META_APP_SECRET`，配置编号填 `INSTAGRAM_LOGIN_CONFIG_ID`。
8. 打开 `/admin/social` 点「连接 Instagram」，用创建应用的 Facebook 账号登录，选 Instagram 账号所在的组合，只选这一个 Instagram 账号，广告账号跳过。
9. 第一条发出后，用没有登录 Instagram 的浏览器打开账号主页，确认能看到这条 Reel。看不到时先断开连接。

不需要做的事：提交 App Review、设置 Webhooks、投放广告、把 Instagram 密码或授权码填到任何地方、每天手动操作或定期续期。

授权失效时自动发布停止，每日任务会失败，后台显示重新连接。没有发出去时，后台的记录会显示原因代码：

| 代码 | 含义 |
| --- | --- |
| `meta_9004_2207052` | Meta 没有取到视频 |
| `container_2207026` | Meta 不接受视频格式 |
| `container_timeout` | Meta 处理视频超过 2 分钟，没有发布，可以重试 |
| `meta_9_2207042` | 当天通过接口发布的数量到了上限 |

其他代码见 [Meta 错误代码](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/error-codes)。

在后台断开后，还可以到 Meta 商业设置的 Integrations > Connected apps 移除这个应用。
