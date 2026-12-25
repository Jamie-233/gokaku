# 每日一题社媒素材

`pnpm social:daily` 从 `content/` 的题库里每天挑题，生成各平台的图片、听力短视频和文案。同一天重复运行结果相同。

## 命令

```bash
pnpm social:daily [--date YYYY-MM-DD] [--level n3] [--out .social]
```

- `--date`：默认是东京时间的今天。
- `--level`：只出一个级别；默认 N5～N1 各一题。听力视频也只从这个级别里选。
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
    listening/N4-LIS-0009.mp4     听力短视频（1080×1920，H.264 + AAC，≤ 20 秒）
```

图片 1080×1350。视频只从压缩停顿后能放进 20 秒的听力题里选（音频 + 倒计时 + 答案页，时长规则在 `src/social/timeline.ts`）；当天没有合适的题时不生成视频，`captions.md` 里会写明原因。

## 各平台怎么发

| 平台 | 文件 | 做法 |
| --- | --- | --- |
| 小红书 | `{级别}/xiaohongshu/1～4` | 图文笔记，按 1→4 顺序上传；标题和正文用 `captions.md` 的「小红书」段。正文和图片都不放网址，只说「主页简介有网址」。 |
| Instagram | `{级别}/instagram/1～4` | 轮播帖，按 1→4 顺序上传；用「Instagram」段的 Caption。 |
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

`pnpm social:munch` 用一套模板生成竖屏动画：ワスレ吃掉三个错误选项，剩下的就是正解，最后引导到该级别的免费诊断。换题、换语言都不用改动画。

```bash
pnpm social:munch [--date YYYY-MM-DD] [--language en] [--level n2] [--question ID] [--stills 0,5,11]
```

- 同一天四种语言用同一道题，标题、题型、说明、解析和结尾按语言切换，题干和选项保持日语。`--language` 可重复，默认全部语言。
- 选题在 `src/social/munch/pick.ts`：公开免费、四个短选项、短题干、四种语言都有短解析。合格的题按级别数量均匀穿插，全部用完才重复。每天的定时任务按 `social_videos` 里的记录选没用过的题，题库增减题目不影响；不带 `--upload` 时只按日期推算。
- 文案在 `src/social/munch/copy.ts`，时长随题干和解析长度变化，上限 20 秒。
- 文字放不下、字体没加载、尺寸或时长不对、没有声音时脚本报错，不留下可发布的清单。
- 输出 `munch/{版本}-{ID}.mp4` 和 `munch/manifest.json`（时长和各平台文案）。版本是四种语言，加上画面和文案都不出现网址的 `zh-plain`（小红书用）。说明里的链接带 `utm_campaign=munch` 和题目 ID，不写答案。
- 每天 JST 06:00 自动生成并存好。打开 `/admin/social` 的「一键发布」，选语言、点平台：手机打开系统分享面板并带上视频和文案，文案同时复制到剪贴板；电脑下载视频、复制文案并打开该平台的发布页。最后的发布由站长点。
- 不用脚本登录或操作各平台的网页，以免违反平台规则导致账号被封。能自动发布的平台只走官方接口。
- 声音由脚本合成，不使用外部素材。
- 本机没有 ffmpeg 时，在 GitHub 的 Actions 里手动运行 `Social video`，从 artifact 下载成片。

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
