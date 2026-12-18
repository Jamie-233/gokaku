# 模考场次卷序快照上线说明

## 解决的问题

此前交卷、在途恢复和历史详情都按当前 `mock_questions` 取题。组卷替换、题目停用或同一题号改答案后，旧场次会按新卷计分和复核，已答记录对不上题，未答题也无法区分。

上线后每个有持久化记录的场次在开考时绑定完整卷序和题目版本，之后的恢复、交卷和历史详情都只按这份快照处理。

## 数据库改动

迁移文件：`supabase/migrations/20261219120000_mock_session_papers.sql`

| 对象 | 作用 | 权限 |
| --- | --- | --- |
| `mock_question_versions` | 题目内容的不可变版本（题干、选项、答案、文章、听力脚本、音频/图片 ID、各语言解析），按 `(question_id, fingerprint)` 去重 | RLS 开启；仅 service role 可读；不可直接写入，更新由触发器拒绝 |
| `mock_session_items` | 场次的完整卷序：`position → question_id → version_id`，含未答题 | 同上；随场次级联删除 |
| `mock_paper_secrets` | 计算卷面标识用的随机盐，迁移时生成 | RLS 开启；任何 API 角色都不可读 |
| `mock_sessions.paper_size` | 已绑定的题数；为空表示上线前的旧场次 | 设置后不可修改，绑定后 `mock_id`、`user_id`、`started_at` 也不可改 |
| `mock_sessions.voided_at` | 无法核实卷面的旧进行中场次被关闭的时间 | 只能用于未绑定、未交卷的场次；设置后不能再改状态或交卷 |

函数（`security definer`，`search_path = ''`，只授权 service role 执行，anon、authenticated 均无执行权）：

- `mock_paper(mock_id)`：用一条查询读出当前卷（只含 `is_active` 题），返回题目内容和卷面标识。卷面标识由盐、题号、位置和内容指纹计算，不含 `updated_at`，内容相同的全量重导入不会使草稿失效；内容（含答案）一变就会变化。
- `start_mock_session(user, mock, mode, expected_key, claim_free_run)`：在同一事务里核对页面卷面标识、占用免费实战名额、创建场次并绑定卷序。任何一步失败整体回滚，免费名额不会被消耗。页面卷面已过期时返回 `paper_changed`，不扣名额。
- `submit_mock_session(session, user, mock, choices, score, submitted_at)`：在同一事务里按快照答案写入 attempts、把场次标为已交卷并保存分数。写入失败时场次仍是 `in_progress`，已答选择不会被当作未答；重复交卷返回 `already_submitted`，不重复写 attempts。
- `void_unbound_mock_session(session, user)`：关闭本人一个没有卷序快照的进行中场次，不计分；如果它是实战模式，且该用户在同一考试、同一级别没有其他未作废的实战场次，就在同一事务里退回免费实战名额。
- `bind_mock_paper` 为内部函数，任何 API 角色都不可执行。

## 应用行为

- 开考：服务端鉴权后读取一次当前卷。页面带来的卷面标识必须与它一致，`start_mock_session` 也始终以它作为 `p_expected_key`，期间有题目停用或改答案就返回 `paperChanged`，不扣免费名额。事务成功后直接返回这份已脱敏的卷，标识为 `session:{场次 ID}`，不再做第二次查询，避免名额已扣而浏览器拿不到场次。
- 恢复：按场次快照返回题目。场次中已停用的题只显示题号和“已下线”提示，不再下发题面、选项或音频；已选答案仍按原卷计分。付费权限失效后不能恢复或交卷。数据库临时出错、快照不完整或权限无法确认时返回 `unavailable`，登录失效时返回 `signIn`：都不计分，浏览器保留草稿并提示重试或登录，只有用户二次确认才放弃。只有确认场次已交卷、不属于本人或已作废时才清除草稿。
- 交卷：有场次时只按快照评分，客户端提交的答案只取快照内的题号，答案和解析在交卷前不下发。无场次（匿名学习模式或样例卷）时必须带上卷面标识，与当前卷不一致就返回 `paperChanged`，客户端清掉旧草稿并提示重新开始。
- 历史详情：快照场次逐题列出答对、答错、未答，停用题显示“已下线”，权限失效时隐藏题面但保留作答和结果。旧场次见下文。
- 错题本：停用题和当前无权限的题单独列为“无法复习”并说明原因，不进入复习，仍可复习的题照常复习。
- 免费次数、通行证、计时规则和云端同步边界不变。

## 旧数据处理

- 已交卷的旧场次（`paper_size` 为空）：保留原分和 attempts，不回填快照，也不用当前卷补齐。详情页说明这是快照上线前的记录：已答题按题号列出，题目仍有效且当前答案与当时判定一致时显示当前版本并标注；题目已停用、权限失效或答案已改的只显示作答和判定。未答题无法确定题号，按原分中的题数减去已答数显示为“无法还原”。题型分析不再根据当前卷重算。
- 上线时仍在进行的旧场次（以及迁移后、新代码部署前由旧代码新开的场次）：没有开考时的卷序，无法证明作答对应的是哪一版卷面。即使已答题都还在当前卷里，被换掉的也可能全是未答题，同一题号也可能改过答案，所以一律不按当前卷计分。恢复或交卷时调用 `void_unbound_mock_session` 关闭场次，提示用户这次作答无法核实、没有计分；占用过的免费实战名额按上面的规则退回，用户可以重新开考。检查点不再写入这类场次。迁移本身不批量处理在途场次，因为部署前旧代码仍可能正常交卷。
- 浏览器里上线前的无场次草稿没有卷面标识，会被丢弃并提示重新开始。

## 上线步骤

迁移必须先于代码上线，建议拆成两个 PR 依次合并：

1. 合并前确认 `main` 上没有更晚的 migration；如有，把本迁移改名排到最后。
2. 只含迁移的 PR 合并到 `main`，等 `db-migrate.yml` 执行完 `supabase db push`。迁移只新增表、函数、可空列和只约束新列的触发器，旧代码照常开考和交卷，可以单独发布并长期停在这一步。
3. 再合并代码 PR，由 Vercel 部署。新代码依赖 `mock_paper` 等函数：函数不存在时模考页会显示“无法加载”，不能开考或交卷（配置了数据库时，读取出错不再退回样例卷），所以不能先于迁移上线，也不要把迁移和代码放在同一次合并里，否则 Vercel 部署可能早于迁移完成。迁移到部署之间由旧代码新开、部署时还没交卷的场次，会按上面的旧场次规则关闭并退回免费名额，所以这段间隔应尽量短，并放在低峰时段。
4. 用测试账号核对：开考后在 Studio 查到 `mock_session_items` 行数等于题数；中途刷新后题目不变；交卷后历史页的答对、答错、未答数量与作答一致；匿名浏览器旧草稿提示“试卷已更新”。
5. 观察 `mock_question_versions` 增长：每次内容实际变化才新增版本，重复导入不应增加。

## 回退

- 只回退代码：旧代码不读新表，可直接回退。回退期间新开的场次没有快照，与上线前的行为相同；已作废的场次在旧代码下交卷会因触发器失败而不保存。
- 回退数据库（一般不需要）：先回退代码，再执行

```sql
drop function public.void_unbound_mock_session(uuid, uuid);
drop function public.submit_mock_session(uuid, uuid, text, jsonb, jsonb, timestamptz);
drop function public.start_mock_session(uuid, text, public.mock_mode, text, boolean);
drop function public.bind_mock_paper(uuid, jsonb);
drop function public.mock_paper(text);
drop trigger mock_sessions_paper_immutable on public.mock_sessions;
drop table public.mock_session_items;
drop table public.mock_question_versions;
drop table public.mock_paper_secrets;
drop function public.reject_mock_paper_change();
alter table public.mock_sessions drop constraint mock_sessions_voided_unbound;
alter table public.mock_sessions drop column voided_at;
alter table public.mock_sessions drop column paper_size;
```

删除后已绑定场次的卷序无法恢复，历史详情会回到按 attempts 展示，回退前应导出 `mock_session_items` 和 `mock_question_versions`。生产环境的回退也要写成新的 migration 提 PR，不在线上手动执行。

## 验证范围

- 已验证：PGlite 上执行全部真实迁移；`tests/db/mockPapers.test.ts` 覆盖 A 卷开考、部分作答、换 B 卷、恢复与交卷、B 卷作答、回切 A、两次历史共 16 条作答、未答、同题号改答案、重复交卷、跨用户与跨考试拒绝、旧场次、旧进行中场次作废并退回免费名额、权限失效、停用题与错题本、同内容重导入、失败路径和权限；`src/server/mockActions.test.ts` 覆盖免费次数、通行证、并发开考和开考失败不扣名额。
- 剩余风险：`start_mock_session` 已提交、但响应在数据库到服务端或服务端到浏览器之间丢失时，免费名额已占用而浏览器没有场次 ID。现有迁移不能区分这种情况，需要时另做按用户查找未作答场次的恢复入口。
- 未验证：真实 Supabase 上的迁移执行、PostgREST 对新 RPC 的调用（本地用 PGlite 适配器模拟 service client），以及真实生产数据中旧场次的分布。上线后按第 4 步核对。
- 音频不做版本化：R2 中的音频按 ID 存放，同一 ID 的音频被重新生成后，旧场次复核会播放新音频；已停用题不再下发音频 ID。
