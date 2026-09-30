# Changelog

面向**使用者 / 升级者**的发布说明（Keep a Changelog 风格）。
开发过程流（grill、决策、plan 启停）见 [`docs/roadmap.md`](docs/roadmap.md) → **Recent Changes**。

格式：
- 按 `VERSION` 与 **Git tag** 分节（tag = 可检出的发布/回滚锚点）。最新在上。
- 节内按 **plan id** 小标题。
- 发版或打检查点 tag 时：**必须**在下方 Tags 表登记，并在正文有对应节（或注明落入哪一节）。
- Plan 完成（`status: completed`）时写入 `[Unreleased]`；`/archive-plan` 时必写或润色，同一 plan 不重复两条。

## Tags（发布 / 回滚锚点）

| Tag | 日期 | 含义 |
|-----|------|------|
| [`v2.09`](https://github.com/testfree2023/airein/releases/tag/v2.09) | 2026-09-30 | **Release**：VERSION 2.09（alicr 审查引擎 + bash-timeout 门禁 + review 报告落盘门禁） |
| [`v2.08`](https://github.com/testfree2023/airein/releases/tag/v2.08) | 2026-07-31 | **Release**：VERSION 2.08（Dashboard 口令门禁 + 文档备注定位 + handbook 分组） |
| [`v2.07`](https://github.com/testfree2023/airein/releases/tag/v2.07) | 2026-07-21 | **Release**：VERSION 2.07（progress 审批门禁 + 货架/安装 UX + P009 L1 plugin） |
| [`v2.06`](https://github.com/testfree2023/airein/releases/tag/v2.06) | 2026-07-20 | **Release**：VERSION 2.06（Dashboard 首页 + 文档模板说明 + P008 Agent Teams v0）；货架用 SemVer tag |
| [`2026-07-18`](https://github.com/testfree2023/airein/releases/tag/2026-07-18) | 2026-07-18 | 检查点：合并 P006/P007 前的 `main`（`63dfd08`，含 VERSION 2.03–2.05） |
| [`2026-07-13`](https://github.com/testfree2023/airein/releases/tag/2026-07-13) | 2026-07-13 | **Release**：P004 统一安装编排（`airein setup/update`、内核 `.airein`、Dashboard） |
| [`pre-p004-2026-07-11`](https://github.com/testfree2023/airein/releases/tag/pre-p004-2026-07-11) | 2026-07-11 | **回滚锚点**：P004 合入前的稳定 `main`（已含 P001–P003） |

回滚示例：`git checkout pre-p004-2026-07-11` 后 `airein update --source <该 tag 的 archive>`（详见 deployment）。版本发布优先用 **`vX.YY`** tag（与根 `VERSION` 对齐）。

## [Unreleased]

相对 **VERSION 2.09** 之后、尚未打进下一 VERSION / tag 的变更。

## [2.09] - 2026-09-30

### alicr 审查引擎（Alibaba open-code-review 适配）

- 装了 `ocr` CLI（@alibaba-group/open-code-review）自动启用；缺席回退 tech-lead 手工审查（`AIREIN_ALICR_DISABLE=1` 强制回退）
- `scripts/alicr-review.js` 入口 + `scripts/lib/alicr-adapter.js` 纯函数路由；alicr 启用时首行 banner 声明引擎与版本
- `tech-lead` mode:review 报告必含 `Engine:` 行（子代理 stdout 用户不可见，报告是唯一可见面）

### bash-timeout 门禁（PreToolUse）

- 长任务命令（`alicr-review.js` / `ocr` / `open-code-review` 执行）须设 ≥10min timeout，否则 exit 2 阻断——防 subagent 默认 2min 超时杀掉审查引擎静默回退
- 锚定「执行位置」正则 + 只读命令豁免（`git diff` / `grep` 等提及文件名不误伤）；`run_in_background` 放行；数字字符串 timeout 归一

### review 报告落盘门禁（marker + Stop gate）

- Task 派发 tech-lead mode:review → 登记 `.airein/review-pending.json`（30min TTL）
- Stop 时 marker 在且无报告 → exit 2 阻断；报告落盘 `docs/reviews/R{YYYYMMDD}-{seq}.md`（须含 `## Findings` 非空、`- Engine:`、`- Verdict:`）自动消费 marker
- code-review 不能没有报告——从 prompt 约定升级为 hook 强制

### 其他

- `.airein/`（运行时一次性审批/review 凭据）加入 `.gitignore`
- `scripts/cleanup-androws-admin.ps1`：管理员提权守卫 + 残留进程/服务状态报告

## [2.08] - 2026-07-31

### Dashboard 口令门禁（opt-in）

- 默认关闭；须同时给出开关（`--auth` / `DASHBOARD_AUTH=1` / `config.dashboard.auth.enabled`）与口令
- 登录签发短期 HMAC token（HttpOnly Cookie + Bearer）；未认证 `/api/*` → 401
- 文档：[dashboard/README.md](dashboard/README.md)、[docs/deployment.md](docs/deployment.md)

### 文档旁路备注 + 定位

- View 模式选中文字 → 右键添加备注；页底备注列表；点击按 quote+前后文定位并高亮
- 旁路 JSON 存储（不改正文 md）：plan `.notes/<doc>.json`、项目 docs `.notes/...`

### Handbook 分组 + plan listing

- Dashboard 项目首页对 `docs/*-handbook/` 分组展示（隐藏 `_legacy` / `_templates`）
- `scripts/lib/plan-listing.js`：标准 `PNNN-slug` id、归档态识别；`planWorkflow.maxActivePlans` 配置项

## [2.07] - 2026-07-21

### Progress 审批门禁（文档 Status 先行）

- `progressApprovalGate`：progress 将 phase 标 `approved` 前，要求对应文档 `## Status: approved`（只卡审批，不解析每次 tasks 编辑）
- 审批 `tasks` 时额外要求面板契约格式正确；Dashboard Approve 共用同一前提
- `testsLedger` 默认关闭；未 `enabled` 时 Progress 不显示测试台账 Tab
- `templates/docs/tasks.md` 补 `## Status: draft` 页脚，减少 Status 漂移

### Docs / install UX

- README 名称释义：AI + rein（缰绳）= 用规格与 hook 驾驭 AI 编程
- 一键完整安装：`scripts/install.sh`（curl|bash）与 `scripts/install.ps1`（irm|iex）→ `airein setup --yes`

### P009-marketplace-readiness

- R1 三车道文案（README 中/英）：完整=`airein setup`；CC plugin=发现；skills≠完整
- `.claude-plugin/` L1 包装（thin SessionStart bridge，不含全量铁律 hooks）
- `kernel-ready` 检测 + SessionStart / plugin-bridge 缺核硬提示（INV-NO-HALVES）
- SUPPORT 链冷启动 SLA；Anthropic Plugin Directory 已提交（pending review；macOS E3 未跑 → 不标硬上架）

### 货架与信任基建

- README 顶部 30 秒安装 / 信任要点；SUPPORT.md；docs/demo.md；SECURITY 版本表对齐；topics/Release 脚本 `scripts/update/publish-storefront-meta.sh`

## [2.06] - 2026-07-20

### Dashboard 项目首页 + 文档模板说明

- 项目首页：AI 基础文档 / Roadmap 两卡 + 四份双语核心说明书（含「发布运维说明书」）；固定两列与限宽留白
- README（中/英）补充「文档模板」小节：模板作用、Dashboard `#/templates` 在线打磨、升级覆盖注意
- 速查：[docs/templates-and-dashboard.md](docs/templates-and-dashboard.md)

### P008-pipeline-roles（Agent Teams v0）

- main = PM + `tech-lead` 专长角色编排；session-start banner / pipeline roles
- 测试台账（`tests.md`）与 roadmap 契约/门禁；Dashboard 计划文档链接修正
- 安装路径：sync 清单、`agents/` 交付到 CC、清理 legacy ECC agents

### tech-lead role (2026-07-18)

- 合并 `architect` / `code-reviewer` / `security-reviewer` 为单一角色 `tech-lead`（mode：design / review / security）
- `/code-review`、铁律 perTaskReview / 安全 STOP 改为派 `tech-lead` 对应 mode

### Whitelist internalization (2026-07-18)

- 重写为 airein 短角色卡 / 薄命令；ECC 致谢改为「曾使用」
- 删除 `tdd-guide`；`/verify` 对齐 Verification Before Completion、`/code-review` 仅派 `tech-lead` / 薄入口

### ECC surface trim (2026-07-18)

- `agents/` / `commands/` 收缩为文档与规格驱动进展主链
- 产品定位明确：宿主内 skills/plugin；通用 Agent 工具箱交用户自选或自装 ECC

### P007-task-pickup-progress-sync (2026-07-18)

- 空档时自动把下一 ready 任务标为 `in_progress`（progress-sync + session-start）
- Progress 面板高亮当前任务；可配置 `taskPickup.onBlocked`
- `progress.md` 的 Stats / Active Task 与 `tasks.md` 同源同步

### P006-dashboard-progress-panel (2026-07-17)

- Dashboard Progress：**面板 / 文本**双 Tab，按 `tasks.md` 契约展示任务与状态
- 依赖关系用 Mermaid DAG 可视化（首屏即渲染；忽略 `Depends on` 注解里的幽灵 ID）
- 旧任务模板给出明确「暂不支持」提示，避免假进度图

## [2.05] - 2026-07-15

含于 tag **`2026-07-18`** 检查点（该 tag 无单独 2.05 date-tag）。

### Design / test-plan 分档 + Win32 hooks

- design / test-plan 按 pipeline 分档（s/m/l）；`m-feature` 流水线纳入 test-plan
- Windows 上 Claude Code hooks 优先 `node` 直调，减轻 WSL bash 泄漏
- Dashboard Markdown 预览支持 Mermaid；TDD skill 内核对齐

## [2.04] - 2026-07-15

含于 tag **`2026-07-18`** 检查点。

### TDD skill kernel

- 以 airein `skills/tdd`（规格绑定）作为默认 TDD 路径
- SessionStart / hook 注册在 Win32 上更稳健

## [2.03] - 2026-07-15

含于 tag **`2026-07-18`** 检查点。

### P005-requirements-prd-templates

- Requirements 按 pipeline 提供 s/m/l **产品需求说明书**模板
- Dashboard 模板分类修正（项目文档 vs 计划文档）
- new-plan / 工作流明确：计划内 requirements = PRD，禁止写成简易需求摘要

## tag `2026-07-13` — Release（P004）

Git tag **`2026-07-13`** @ `1525b56`。安装/升级见 [docs/install-hosts.md](docs/install-hosts.md)、[docs/deployment.md](docs/deployment.md)。

### P004-unified-install-orchestrator

- 统一入口：`airein setup` / `update` / `uninstall`（内核 `~/.airein` + 按 profile 注册宿主）
- 一条命令覆盖 Claude Code 与 Cursor 等已登记宿主，不再分记两套安装脚本
- Dashboard 随内核同步安装/更新

## tag `pre-p004-2026-07-11` — 回滚锚点（P001–P003）

Git tag **`pre-p004-2026-07-11`** @ `2931be3`：P004 之前可回滚的稳定面。

### P003-multi-host-commands

- 16 个 slash commands（如 `/tdd`、`/plan`）部署到 Cursor / CodeBuddy / OpenCode
- 与 skills/hooks 同一分发链；Codex 因平台限制标为 N/A
- 修复跨项目误写审批/日志的 `getProjectDir` 缓存问题

### P002-local-source-install

- 支持 `airein setup|update --source <dir|tar.gz|zip>`（网络不畅时用本地包升级）
- 根目录 `VERSION` 守卫：拒绝静默降级；同版可修复重装
- 废弃不可靠的 pack/unpack 手抄包流程

### P001-cross-platform

- 同一 airein 内核可装到 **Cursor / Codex / CodeBuddy / OpenCode**（skills / rules / hooks）
- `install-host` 分发 + `verify-airein --host` 校验；Claude Code 配置与其它宿主物理隔离
- Windows/Cursor 上 hook 入口改为可靠的 `node` 路径，避免 bash 误启导致 fail-open
