gokaku.me SEO → AEO → GEO 结构化交接摘要                

> 历史记录。当前工作看 [BACKLOG.md](BACKLOG.md)，产品与权限规则看 [AGENTS.md](../AGENTS.md)。旧计划不授予操作权限。
    - **生成日期**：2026-12-07                                                            
    - **来源依据**：`AGENTS.md`、`.agents/rules/AGENTS.md`、`docs/PLAN.md`、仓库源码核验及
    2026-12-07 实时检索抽检                                                               
    - **模型路由结论**：                                                                  
      - **主模型：Claude Opus 5.5** — 负责阶段 0《现状审计报告》《缺失信息清单》、阶段    
      1《90 天执行计划》、阶段 2 四语种非机翻 AEO 内容改造初稿、阶段 3《GEO               
      第三方引用建设清单》《AI 提及监测表》及阶段 4                                       
      复盘模板（纯文本策略、长报告、强结构与强指令遵循）。                                
      - **辅助模型：Gemini 4 Neon** — 负责代码仓库与 JSON-LD                              
      核验、批量技术改动与结构化校验，以及后续 GSC/GA4/SERP 截图或 PDF 的多模态预处理。   
    - **双规则红线**：                                                                    
      - 严格遵守 **P0 SEO 地基 → P1 AEO 答案位 → P2 GEO 品牌引用** 推进顺序，不得跳层。   
      - 兼顾 `AGENTS.md` 的多考试平台定位（JLPT 已上线，TOEIC / IT Passport / 英検        
      筹备中，不得把顶层架构写死为只服务 JLPT）与 `.agents/rules/AGENTS.md` 的现阶段 JLPT 
      增长优先策略（日文版「〜とは」AEO 优先）。                                          
      - 严格区分「已确认事实 / 待验证假设 / 缺失信息」，禁止编造搜索、流量或 AI           
      提及数据；禁止黑帽 GEO、机翻铺量、垃圾外链和伪造社区提及。                          
  
    ---
  
    ## 一、已确认事实（源码核验 + 2026-12-07 实时检索）                                   
  
    ### 1. 产品定位与商业事实（品牌事实表初版）                                           
    - **站点与定位**：`https://gokaku.me/`，多种考试的在线练习网站，当前已上线 JLPT       
    N5–N1，TOEIC、IT Passport、英検 筹备中。                                              
    - **差异化功能**：                                                                    
      - 按级别与科目分项练习（文字・語彙 / 文法 / 読解 /                                  
      聴解），每道题作答后提供多语解析（英语、中文、越南语；题面为日语）。                
      - 首页免登录试玩题与 `is_free = true`                                               
      免费题无需注册即可作答；登录后支持云端做题记录、云端错题本（复活道场，再次答对 ×2   
      XP）、个人学习统计。                                                                
      -                                                                                   
      高频分级词汇库（含音频发音、品词/语法符号、使用语境与双语例句）、原创语法清单（接续 
      方式、使用语境与原创例句）、教材同步伴学（`content/jlpt/study/textbooks.csv` 已包含 
      `minna-1`、`minna-2`、`jlpt-core`）。                                               
      - 模拟考试支持学习模式与按官方分科限时/听力单次播放的实战模式，按 JLPT 官方 0–180   
      分规则与单项基准分给出推定成绩。                                                    
      - 留存与交互机制：合格达摩目标进度、今日御神签（每日 5 题）、3                      
      套可切换主题（和风手账 `zen` / 达摩波普 `pop` / 暗夜街机 `arcade`）。               
    - **付费方案（`docs/PLAN.md`）**：全站通行证（`scope = all`）支持 4 币种本地定价，USD 
    基准为月付 `$7.99/月`、年付 `$49/年`、终身买断早鸟 `$59`（原价 `$119`）；同步支持 JPY 
    / CNY / VND。                                                                         
  
    ### 2. 技术 SEO 与多语言架构现状（代码级核验）                                        
    - **抓取控制（`src/app/robots.ts`）**：生产环境（`VERCEL_ENV === "production"`）允许  
    `/` 抓取，禁止 `/api/` 和 `/admin`，并声明 `sitemap:                                  
    https://gokaku.me/sitemap.xml`；非生产环境全站 `disallow: "/"`。                      
    - **规范域名重定向（`src/proxy.ts`）**：生产环境非 `gokaku.me` 主机统一 308 跳转至    
    `https://gokaku.me`。                                                                 
    - **多语言路由与                                                                      
    Hreflang（`src/i18n/languages.ts`、`src/i18n/routing.ts`、`src/seo/site.ts`、`src/seo/
    metadata.ts`）**：                                                                    
      - 已登记 4 语言：`en`（默认，无前缀，`localePrefix:                                 
      "as-needed"`）、`ja`（`/ja/...`）、`zh`（`/zh/...`，`hreflang="zh-Hans"`）、`vi`（`/
      vi/...`）。                                                                         
      - `pageMetadata()` 统一输出自指 `canonical`、4 语言 `hreflang` +                    
      `x-default`、OpenGraph、Twitter Card。                                              
    - **Sitemap 覆盖（`src/app/sitemap.ts`）**：覆盖 `/`, `/jlpt`, `/jlpt/schedule`,      
    `/jlpt/scoring`, `/jlpt/textbooks`, `/jlpt/textbooks/[slug]`, `/jlpt/{n5..n1}`,       
    `/jlpt/{n5..n1}/vocab`, `/jlpt/{n5..n1}/grammar`, `/pricing`, `/privacy`, `/terms`    
    的全部 4 语种 URL，附带 `alternates.languages`。                                      
    - **现有 JSON-LD 分布**：                                                             
      - 首页 `src/app/[locale]/page.tsx`：`WebSite` + `Organization`（缺少                
      `alternateName`、`description`、`sameAs`）。                                        
      - 级别页 `src/app/[locale]/jlpt/[level]/page.tsx`：`Course` + `FAQPage`（经         
      `src/components/Faq.tsx`），缺 `BreadcrumbList`。                                   
      - 计分页 `src/app/[locale]/jlpt/scoring/page.tsx`：`FAQPage`，缺 `BreadcrumbList`。 
      - 日程页 `src/app/[locale]/jlpt/schedule/page.tsx`：`Event`（2026 两回）。          
      - 词汇页 `src/app/[locale]/jlpt/[level]/vocab/page.tsx` & 语法页                    
      `src/app/[locale]/jlpt/[level]/grammar/page.tsx`：**仅有 `BreadcrumbList`**，无     
      `DefinedTermSet` / `DefinedTerm` / `FAQPage`。                                      
      - 教材详情页 `src/app/[locale]/jlpt/textbooks/[slug]/page.tsx`：仅有                
      `BreadcrumbList`。                                                                  
      - `/jlpt`、`/jlpt/textbooks`、`/pricing`：无 JSON-LD。                              
                                                                                          
    ### 3. 代码中已确认的高影响缺口                                                       
    1. **25+ 核心落地页 `<title>` 丢失品牌名**：`src/seo/metadata.ts` 第 24 行使用 `title:
    { absolute: title }`，绕过了 `src/app/[locale]/layout.tsx` 的 `%s · gokaku.me`        
    模板；导致 4 语种的 `seo.jlpt`、`seo.level`（N5–N1）、`seo.scoring`（见               
    `messages/{en,ja,zh,vi}.json`）的 `<title>` 中**完全未出现 `Gokaku` 或 `gokaku.me`**。
    2. **品牌实体标识单薄**：`src/seo/site.ts` 第 5 行 `SITE_NAME =                       
    "gokaku.me"`，全站未在结构化数据与元数据中稳定建立 `Gokaku (gokaku.me)` 与 `JLPT` /   
    多考试平台的实体共现。                                                                
    3. **词汇页 & 语法页缺少 AEO                                                          
    结构**：顶部仅有标题和一句话通用描述，缺少问题式标题、直接答案段落、比较/FAQ          
    模块；日文版尚未采用「〜とは」定义句式；且尚无单语法点/单高频词独立 URL。             
    4. **刷题页全量不可索引**：`src/app/[locale]/jlpt/[level]/practice/[section]/page.tsx`
    第 13 行设置 `export const metadata = PRIVATE_PAGE`（`noindex, nofollow`）。          
    5. **付费墙对未登录爬虫可见内容裁剪**：`src/server/studyContent.ts` 的                
    `loadVocabDeck`、`loadGrammarDeck`、`loadTextbookDetail` 对未授权访客（含搜索引擎与 AI
    爬虫）仅输出 `is_free = true` 的条目，其余折叠为 `lockedCount`。                      
    6. **对比页/选型资源页完全空白**：仓库内尚无任何竞品对比页或免费 JLPT 刷题选型指南页。
  
    ### 4. 实时搜索抽检事实（2026-12-07）                                                 
    - `site:gokaku.me` 与 `"gokaku.me" JLPT`：**已能检索到多个 `gokaku.me`                
    站内页面**（含首页、练习/模考、词汇、语法页）以及至少 1 条 Reddit                     
    关联页面；旧规则中“site:gokaku.me 返回零结果”的前提已发生变化。                       
    - `"Gokaku" JLPT`：**`gokaku.me` 未进入可见结果**，结果由同赛道同名平台               
    **`gokaku.tokyo`**、**`gokaku-nihongo.com`** 及同名 SRS 移动端 App 占据。             
    - `"JLPT 無料 模擬試験"`：**`gokaku.me` 缺席**，当前可见竞品包括                      
    **ヤキトリ日本語**、**Bunpro**、**JLPT Test Online**、**Let's Challenge JLPT** 及 JLPT
    官网。                                                                                
  
    ---                                                                                   
                                                                                          
    ## 二、待验证假设（不得当作已确认数据）                                               
                                                                                          
    1. **分语种与分引擎真实索引率**：Google（`en`/`ja`/`zh`/`vi`）、Yahoo! JAPAN、Bing PC 
    端的真实收录比例与“已抓取但未编入索引”页面清单。                                      
    2. **分地区品牌词 SERP 排名**：`"Gokaku"`、`"gokaku.me"`                              
    在日本、欧美、中文、越南市场移动端与桌面端的实际排名与点击率。                        
    3. **核心非品牌词排名基线**：`JLPT 無料 模擬試験`、`JLPT N5 文法 無料 問題`、`free    
    JLPT practice test with explanations`、`JLPT 免费刷题 带解析`                         
    等词的当前曝光与排名位置。                                                            
    4. **AI 引擎提及基线**：10–15 个核心问题在 ChatGPT、Perplexity、Gemini、Google AI     
    Overviews 中的品牌提及率、表述准确度与引用来源 URL。                                  
    5. **生产数据库免费条目厚度**：线上数据库中各级别（N5–N1）词汇/语法/教材伴学页的      
    `is_free = true` 实际条数是否足以支撑页面正文丰富度与 AEO 提取。                      
                                                                                          
    ---                                                                                   
                                                                                          
    ## 三、缺失信息清单（需站长补充，严禁编造）                                           
                                                                                          
    1. **Google Search Console 权限与数据**：索引覆盖率报告、未编入索引原因、Sitemap      
    读取状态、近 28/90 天展示与点击查询词。                                               
    2. **Bing Webmaster Tools & Yahoo! JAPAN 数据**：Bing PC 端收录状态、Yahoo! JAPAN     
    日文端收录与排名快照。                                                                
    3. **流量与转化分析数据**：GA4 或 Vercel Analytics                                    
    的分语种自然流量、试玩→注册→付费的辅助转化路径数据。                                  
    4. **AI 提及监测基线**：是否已有监测工具，或需先人工完成 10–15 个核心问题的 4         
    引擎首轮基线测试。                                                                    
    5.                                                                                    
    **生产库内容盘点**：线上各级别已发布的免费/付费题目数、词汇数、语法数、模考套数与教材 
    条目数。                                                                              
    6. **品牌官方外部账号清单**：官方 X / Instagram / YouTube / Reddit / GitHub /         
    第三方目录 URL（用于 `Organization.sameAs` 与 GEO 实体一致性排查）。                  
    7. **团队资源与 30/60/90                                                              
    天目标约束**：每周可用的开发及四语种原创内容工时、是否允许新增路由（单语法页/对比页） 
    、以及各阶段量化 KPI 目标。                                                           
                                                                                          
    ---                                                                                   
                                                                                          
    ## 四、6 条终审疑点（需 Claude Opus 5.5 论证 / 站长拍板）                             
                                                                                          
    1. **疑点 1｜同赛道同名竞品冲突（`gokaku.tokyo` /                                     
    `gokaku-nihongo.com`）下的品牌命名锚点**：                                            
       - 事实依据：2026-12-07 实测 `"Gokaku" JLPT` 已被                                   
       `gokaku.tokyo`、`gokaku-nihongo.com` 及同名 SRS App 占据，`gokaku.me` 未入选。     
       - 待决问题：全站 `<title>`、`Organization` JSON-LD 与外部共现应统一写为 **`Gokaku  
       (gokaku.me)`** 还是以 **`gokaku.me`** 为主品牌锚点，避免替同名竞品导流？           
    2. **疑点 2｜全考试平台定位（`AGENTS.md`）与 JLPT-First                               
    增长（`.agents/rules/AGENTS.md`）的口径分工**：                                       
       - 事实依据：`AGENTS.md` 禁止将网站/SEO 写死为只服务 JLPT，而增长规则要求强化       
       `"Gokaku JLPT"` 共现。                                                             
       - 待决问题：是否采用“首页 `/` 保持多考试母品牌定位、`/jlpt` 及下级页面强绑定       
       `Gokaku (gokaku.me) JLPT`”的分层口径？                                             
    3. **疑点 3｜`site:gokaku.me` 已有收录后，P0 第 1–30 天排错重心的重排**：             
       - 事实依据：实时检索已能返回多页站内结果，并非“全站零索引”，但缺少 GSC 覆盖率确认。
       - 待决问题：P0 是否立即优先执行“修复 25+ 核心页 `<title>` 丢失品牌名 + 补全        
       `Organization`/`BreadcrumbList` + 核查 GSC/Bing                                    
       分语种收录缺口”，而非沿用“零索引排障”脚本？                                        
    4. **疑点 4｜日文「〜とは」AEO 是否为高频语法/词汇新增独立详情页 URL**：              
       - 事实依据：当前词汇和语法全部聚合在 `/jlpt/[level]/vocab` 与                      
       `/jlpt/[level]/grammar`，无单语法点                                                
       URL，难以直接承接「〜たびにとは？」这类精确查询。                                  
       - 待决问题：阶段 2 应仅先在 5 个级别聚合页顶部加问答摘要 +                         
       FAQ，还是同步规划高频语法独立详情页（如 `/[locale]/jlpt/[level]/grammar/[slug]`）？
    5. **疑点 5｜词汇/语法页的 `is_free` 付费墙边界与爬虫可抓取正文深度**：               
       - 事实依据：`src/server/studyContent.ts` 对未登录访客/爬虫隐藏所有 `is_free =      
       false` 的词汇/语法/教材条目。                                                      
       - 待决问题：是否将词汇释义与语法接续/核心例句更大比例甚至全量免费开放作为 SEO/AEO  
       流量漏斗，把付费转化边界收敛在全量刷题、实战模考、语音与云端错题同步？             
    6. **疑点 6｜分项刷题页 `noindex` 取舍与对比/选型页的站内路由及合规边界**：           
       - 事实依据：分项刷题页全量标记 `PRIVATE_PAGE`（`noindex,                           
       nofollow`）；对比页尚无路由且 `AGENTS.md` 要求无确认来源不写入页面。               
       - 待决问题：(a) 分项刷题页是否维持 `noindex`、由 `/jlpt/[level]`                   
       承接流量，或拆出可索引科目介绍层？(b) 对比/选型页应挂在什么多考试可扩展路径（如    
       `/[locale]/jlpt/compare`），并如何建立竞品公开事实核验机制避免失实风险？           
                                                                                          
    ---                                                                                   
                                                                                          
    ## 五、草案的关键结论                                                                 
                                                                                          
    ### 1. 总体诊断结论                                                                   
    - gokaku.me 的技术 SEO 地基已完成约 **70%**（`robots`、`sitemap`、308 规范域名、4 语种
    `hreflang`/`canonical`、级别与计分 `FAQPage`、日程 `Event` 均已具备），并非从零开始。 
    - 当前制约搜索可见性与 AI 引用的三大核心瓶颈是：                                      
      1. **品牌实体断裂**：核心页 `<title>` 丢品牌名 + 同赛道同名竞品（`gokaku.tokyo`     
      等）抢占 `"Gokaku" JLPT` 实体。                                                     
      2. **AEO                                                                            
      答案结构缺口**：词汇/语法页缺少顶部问题式摘要、直接答案段、日文「〜とは」定义式结构 
      及 `DefinedTerm`/`FAQPage` JSON-LD，且缺少单语法点独立承接页。                      
      3. **对比选型内容与外部 GEO                                                         
      引用真空**：站内无对比/选型页，站外第三方评测、资源聚合页与真实社区提及极少。       
  
    ### 2. 分阶段执行核心路线（供 Opus 展开细化为可执行任务表）                           
    - **阶段 0（审计与基线）**：先向站长回收《缺失信息清单》；输出按「影响 ×              
    工作量」排序的《现状审计报告》；建立 10–15 个核心 AI 问题库并在 ChatGPT / Perplexity /
    Gemini / Google AI 模式完成首轮基线记录；锁定 4 语种《品牌事实表》。                  
    - **阶段 1｜P0（第 1–30 天｜SEO 地基与品牌消歧）**：                                  
      - 修复 `src/seo/metadata.ts` 与 4 语种 `messages/*.json` 中缺失品牌名的             
      `<title>`，确保全站公开页稳定呈现统一品牌锚点 `Gokaku (gokaku.me)`。                
      - 完善首页 `WebSite`/`Organization` JSON-LD（补充                                   
      `alternateName`、`description`、`sameAs`）及 `/jlpt/[level]`、`/jlpt/scoring` 的    
      `BreadcrumbList`。                                                                  
      - 接入并校验 GSC 与 Bing                                                            
      Webmaster（覆盖日本/欧美/中/越市场），逐语种确认核心页面索引率与 canonical/hreflang 
      无冲突。                                                                            
    - **阶段 2｜P1（第 31–60 天｜AEO 答案位改造，日文优先）**：                           
      -
      优先改造日文版词汇页、语法页（及视终审决策新增的高频单语法页）：顶部增加「〜とは」定
      义式摘要 + 一句话直接回答 + FAQ 模块，部署 `DefinedTermSet` / `DefinedTerm` /       
      `FAQPage` JSON-LD。                                                                 
      - 独立撰写中/英/越三语 AEO 改版内容（严禁机翻套用）。                               
      - 上线 1–2 个高意图对比/选型页（“带多语解析的免费 JLPT 刷题网站”“Gokaku vs 其他 JLPT
      练习工具”），只写可核验的差异化产品事实。                                           
    - **阶段 3 & 4｜P2（第 61–90 天｜GEO 第三方引用与监测迭代）**：                       
      - 在 P0/P1 达标后，针对 3–5 个现有 “Best Free JLPT Practice Tests” / “JLPT          
      备考工具对比” 页面提交结构化差异事实争取收录。                                      
      - 在 Reddit（r/LearnJapanese 等）、日语学习论坛及中/越学习者社区推动真实、非 spam   
      的自然使用提及，统一实体共现写法：`Gokaku（gokaku.me）— JLPT 免费刷题`。            
      - 持续维护《AI 提及监测表》、周度《执行看板》与月度《归因复盘》；任何动作 30        
      天无预期信号即给出“继续 / 调整 / 停止”决策。                                        
  
    ### 3. 明确不建议做的事项                                                             
    - 不得跳过 P0/P1 直接做 GEO 或外链铺量。                                              
    - 不得批量机翻铺设低质泛日语学习博客。                                                
    - 不得使用 PBN、垃圾外链、批量刷社区提及、伪造第三方评测或 AI 投毒。                  
    - 不得以“发布博客数”或“外链数”作为成功指标。                                          
  
    ### 4. 各阶段硬验收标准（不达标不得进入下一阶段）                                     
    - **P0（SEO）**：GSC 确认核心页（首页、`/jlpt`、N5–N1                                 
    级别/词汇/语法页、计分/日程/教材页）索引率 100%，canonical/hreflang                   
    无冲突，品牌词搜索出现官网稳定入口，结构化数据 0 报错。                               
    - **P1（AEO）**：核心词汇/语法页 100% 具备问题式标题 + 直接答案段落 +                 
    FAQ/定义摘要；至少 5 个核心页面进入 Google 精选摘要或 AI Overviews 来源。             
    - **P2（GEO）**：10–15 个核心问题中至少 2 个 AI                                       
    引擎准确提及品牌；第三方引用来源数量与质量提升；品牌词搜索量、直接访问与辅助转化出现可
    追踪正向变化。                                                                        