# Super Agent — 系统架构指南

- **Tier**: 1（核心系统架构）
- **Verified**: 2026-12-10
- **Review-After-Days**: 90

> **一套可复用的公开框架、一个独立演进的私人部署实例，以及一个持续吸收外部进步的开放生态。**

Super Agent 是一套**目的驱动、原生优先、Agent 中立**的个人数字系统框架。它追求一个朴素而长期有效的工程目标：

> **外部开源软件与 AI 模型发展得越快，你受益越多，自己需要维护的东西却越少。**

---

## 1. 五条第一性原理

1. **目的高于工具**：绝不为了迁就某款软件、模型或 Agent 框架而改变人的真实目标。
2. **数据高于软件**：优先守护不可重建的知识资产、档案与可验证备份，而非可重新下载的程序。
3. **原生优于自研**：成熟开源生态已解决的问题交给原生方案，保留上游官方升级路径，零 UI 魔改分支。
4. **价值高于规模**：仓库数量、代码行数与服务器数量不是成绩，更低的生命周期维护成本与持久杠杆才是。
5. **演进优于固化**：设备、主机、大模型、情报引擎与 AI Agent 均应支持独立替换与平滑升级。

---

## 2. 六层模块化契约

| 层级 | 核心职责 | 事实源 | 安全与可替换边界 |
| --- | --- | --- | --- |
| **L0 · 产品身份** | 对外展示品牌与稳定技术标识解耦 | `shared/identity.js` | 品牌改名无需迁移数据库或路由键 |
| **L1 · 领域扩展包（Field Packs）** | 领域目录、分组入口与可选情报槽位注册 | `shared/fields/registry.js` | 默认空白 `Core-only`；公开框架仅附最小虚构 `example` 示例包 |
| **L2 · 情报与溯源规范** | 溯源优先的信源标准与共享看板原语 | `shared/source-standard.js`、`shared/hot-tracker-kit/` | 外部引擎（如 **AIHOT**、RSS/Atom）独立部署、独立升级 |
| **L3 · Core 门户与适配缝** | 社区、认证/OIDC、应用目录与可选适配扩展缝 | `server/`、`web/`、`server/src/app-adapters.js` | 零主机特权依赖；未认证管理接口默认 Fail-Closed（`401`） |
| **L4 · 工程连续性与基础设施** | `ANECA` 交接状态机、活约束审计、运行登记、状态采集、轻量控制台、独立 MCP Operator | `modules/engineering-continuity/`、`modules/server-infrastructure/`、`ops/` | 可脱离门户单独安装，并与 Web Core 保持独立鉴权边界 |
| **L5 · 统一设计系统** | 面向自研壳层的现代极简浅色 `studio` Token 体系 | `DESIGN.md`、`web/src/theme*.css` | 统一自研界面一致性，绝不向第三方软件注入样式 |

---

## 3. 双模式同构拓扑（单机闭环 <-> 多机中枢）

Super Agent **不对用户的设备数量、硬件型号、操作系统或 AI 客户端做任何写死假设**。你不需要第一天就买服务器——同一套**三层同构契约**（AI 入口层 -> 规则与状态层 -> 执行主机层）可以在以下两种模式间零重构演进：

### 3.1 模式 A：单机闭环拓扑（零服务器门槛）

全部三层完整收口在一台个人电脑内部——适合先在单台笔记本上统一管理多个本地 AI 客户端（如 Codex、Antigravity、Claude Code、Cursor 等）：

```mermaid
flowchart TD
    subgraph HOST["单台个人工作站（单机闭环 · 无外部中枢）"]
        subgraph T1["第 1 层 · AI 入口层（会话彼此隔离）"]
            C1["桌面 / CLI 客户端 A<br/>薄指针 -> 中心规则"]
            C2["桌面 / CLI 客户端 B<br/>薄指针 -> 中心规则"]
            C1 -.-|"会话互不相通"| C2
        end

        subgraph T2["第 2 层 · 本机规则与状态层"]
            R["本地单一权威目录（Git）<br/>AGENTS.md · workflows/ · local skills/"]
            H["本地连续性<br/>Git 历史 · HANDOFF.md"]
        end

        subgraph T3["第 3 层 · 本地执行层"]
            FS["本地项目仓库 · 文件系统 · 终端执行"]
        end

        C1 -->|"加载规则 / 按技能子目录联接"| R
        C2 -->|"加载规则 / 按技能子目录联接"| R
        R --> H
        C1 -->|"直接读写本机"| FS
        C2 -->|"直接读写本机"| FS
    end
```

### 3.2 模式 B：多机中枢拓扑（常驻 Hub + 任意 N 台可替换工作站）

当扩展到多台电脑、网页/手机端 AI 或 7x24 运行服务时，只需将**第 2 层（规则与状态层）升维到一台常驻中枢节点（Hub）**，第 1 层与第 3 层即可平滑扩展为任意 N 个入口与任意 N 台可替换主机：

```mermaid
flowchart TD
    subgraph T1["第 1 层 · 任意 N 个多端操作入口"]
        W1["网页 AI（独立直连 MCP）<br/>Hub MCP + 可选单机 MCP"]
        W2["网页 / 手机 AI（中枢中转）<br/>HTTPS MCP -> Hub"]
        IM["IM / 自有智能助理<br/>受控工作区 · 最小权限"]
        OP["运维与产品控制台<br/>Core 门户 · 轻量控制台"]
    end

    subgraph T2["第 2 层 · 常驻中枢节点（唯一事实源 Hub）"]
        HUB["共享规则与运行事实面<br/>AGENTS.md · WORKFLOWS.md · ANECA 交接 · Git<br/>独立 MCP Operator · Core 门户 · 原生服务"]
    end

    subgraph T3["第 3 层 · 任意 N 台可替换工作站"]
        N1["工作站 1<br/>本地客户端（薄指针）· 本地资产"]
        N2["工作站 2<br/>本地客户端（薄指针）· 专业原件"]
        NN["工作站 N<br/>本地客户端（薄指针）· 备用 / 实验环境"]
        N1 x-.-x|"互不直连（经 Hub 中转）"| N2
        N2 x-.-x|"互不直连（经 Hub 中转）"| NN
    end

    W1 -->|"Hub MCP"| HUB
    W1 -.->|"可选单机直连 MCP"| N1
    W2 -->|"HTTPS MCP（查工作站经反向 SSH 跳转）"| HUB
    IM -->|"受控所有者通道"| HUB
    OP -->|"鉴权 HTTPS"| HUB

    N1 -->|"正向 SSH + 反向隧道保活"| HUB
    N2 -->|"正向 SSH + 反向隧道保活"| HUB
    NN -->|"正向 SSH + 反向隧道保活"| HUB
    HUB -->|"回环反向 SSH（独立定向密钥）"| N1
    HUB -->|"回环反向 SSH（独立定向密钥）"| N2
    HUB -->|"回环反向 SSH（独立定向密钥）"| NN
```

### 3.3 通用「入口 x 主机」连接矩阵

| 入口类别 | 单机模式（1 台主机） | 多机模式 -> 中枢节点（Hub） | 多机模式 -> 远端工作站 |
| --- | --- | --- | --- |
| **桌面 IDE / CLI 客户端** | 本机直接读写（薄指针共享规则） | Remote SSH 直连，或本机 Shell 执行 `ssh hub` | 当前所在机本机直连；跨机经 Hub 反向 SSH 跳转 |
| **网页 / 手机 AI（MCP）** | 非必需（可选本地桥接） | 鉴权 HTTPS / 私有隧道 MCP 直连 | 可选单机独立 MCP 直连，或经 Hub MCP + 反向 SSH 中转 |
| **IM / 自有智能助理** | 不适用 | 运行在 Hub 最小权限沙盒内 | 仅在所有者授权范围内经 Hub 受控查询（不绕过原生审批） |
| **原生终端（OpenSSH）** | 本机 Shell 直连 | 正向 SSH 直连（`ssh hub`） | 本机 Shell；跨机经 Hub 中转（传文件用 `scp -3` 流式转发） |
| **Web 门户 / 轻量控制台** | 可选本地预览 | 鉴权 HTTPS 访问 Hub | 仅做只读运行观测，绝不把个人工作站暴露到公网 |

### 3.4 从单机零重构演进到多机中枢的 3 步路径

1. **单机起步**：把全局规则、按主题拆分的工作流与少量本地工具型技能收拢到同一个本地 Git 目录；各客户端全局入口放**几行薄指针**（支持跨盘且 `git pull` 不断链），本地工具技能按**具体技能子目录**做目录联接/软链，不覆盖客户端内置 `.system` 目录。
2. **中枢上云**：把同一份 Git 仓库原封不动克隆到常驻服务器，启用 `ANECA`（`modules/engineering-continuity/`）与独立 `MCP Operator`（`modules/server-infrastructure/operator/`）。
3. **入口切云端指针**：将各工作站本地入口换成 5 行“联网优先读中枢、离线回退读本地”指针（`ssh hub 'ops context'` / MCP `server_context`）——**客户端零重装、资产零迁移、随时可替换**。

- **设备与角色解耦**：更换个人电脑、新增移动终端或迁移云/物理主机，均不会中断进行中的工程任务或锁定个人数据。
- **权限面严格分离**：面向公网的 Web Core（`L3`）永不持有主机 `root`/`sudo` 权限；主机诊断与受控操作收拢在独立鉴权的基础设施与 MCP Operator 平面（`L4`）。
- **无 N x N 脆弱网状互联**：工作站对外零开放 SSH 端口、彼此互不直连，统一通过出站反向隧道挂载到 Hub 并使用正反向分离密钥。
---

## 4. 工程连续性（`ANECA`）与 Interoperable Context

2026 年底，包括 **Interoperable Context** 在内的开放倡议围绕 `AGENTS.md`、`MCP`、`Agent Skills` 与 `Agent Plugins` 加速了跨厂商的*静态*上下文互通；同时社区对 *File-over-App* 的强调表明，真正的数据主权必须建立在开放的本地文件之上，而非封闭云端 API。

Super Agent 原生采纳开放静态规范（`AGENTS.md` + `MCP`），扎根于**本地 Git、Markdown 与 SQLite**，并补齐了静态规范缺失的两个动态工程闭环：

1. **动态执行连续性（`ANECA`）**：
   - 确定性交接状态机：`active ◀──▶ paused ──▶ done`，配合追加式事件审计记录；
   - 跨平台独占写锁（POSIX `fcntl` + Windows `msvcrt`）与乐观并发版本校验（`revision` CAS）；
   - 单写者 Git worktree 边界核验，防止多 Agent 并发覆盖彼此修改。
2. **受治理自演进（活约束 Living Constraints）**：
   - 约束文件显式标注 `Tier`、`Verified: YYYY-MM-DD`、`Review-After-Days` 与 ADR `## Review Triggers`；
   - 可运行审计器（`python3 -m aneca.living_constraints --strict`）自动识别过期基线，促使 AI Agent 在认知或上游演进时主动提交循证**演进提案（Evolution Proposal）**，由人机共决后同步更新代码、约束与测试（详见 [`EVOLUTION-AND-LIVING-CONSTRAINTS.md`](EVOLUTION-AND-LIVING-CONSTRAINTS.md)）。

---

## 5. 原生生态与外部情报引擎集成

Super Agent 将**通用编排契约**与**垂直业务引擎**彻底解耦：

- **外部原生情报引擎**：Field Pack 可按需通过显式 HTTPS Origin 环境变量（`SUPER_AGENT_HOT_<ID>_PUBLIC_ORIGIN`）绑定独立部署的原生情报引擎（例如 **AIHOT** 或标准 RSS/Atom 服务）。未配置时槽位自动隐藏，Core 绝不内置任何硬编码实例。
- **共享看板与分类原语（`shared/hot-tracker-kit/`）**：沉淀档案学溯源、分面分类方法论与共享看板组件契约，帮助任意垂直领域保持专业级一致体验，而不固化特定私人业务。
- **可选原生应用**：第三方开源工具保留各自仓库、容器/服务、许可与升级节奏；如需轻量服务端路由桥接，统一挂载于 `server/src/app-adapters.js` 扩展缝，保证 Core `server/src/app.js` 始终纯粹。

---

## 6. 独立模块验收矩阵

| 模块 | 运行依赖 | 独立运行 / 测试命令 |
| --- | --- | --- |
| `modules/engineering-continuity/` | 仅 Python 3.11+ 标准库 | `PYTHONPATH=modules/engineering-continuity python3 -m unittest discover -s modules/engineering-continuity/tests -v` |
| `modules/server-infrastructure/console/` | 仅 Node 22+ 标准库 | `cd modules/server-infrastructure/console && npm start`（`npm test`） |
| `modules/server-infrastructure/operator/` | Node 22+（`@modelcontextprotocol/sdk`、`zod`） | `cd modules/server-infrastructure/operator && npm test` |
| `modules/server-infrastructure/`（登记与状态采集） | 仅 Python 3.11+ 标准库 | `PYTHONPATH=modules/server-infrastructure python3 -m unittest discover -s modules/server-infrastructure/tests -v` |
| `server/` + `web/`（Core 门户） | Node 22+、SQLite、Vite 7 | `docker compose -f compose.example.yaml up --build` |

---

## 7. 公开框架与私人部署覆盖层

**源码归一，实例独立；能力共享，资产私有。**

| 维度 | 公开框架（`Super Agent`） | 私人部署实例 |
| --- | --- | --- |
| **包含内容** | Core 门户、`ANECA`、活约束审计、便携基础设施、`studio` 规范、Field Pack 契约与虚构 `example` 示例包 | 真实领域包、精选信源库、提示词、历史数据、密钥、真实主机拓扑与个人应用 |
| **分发方式** | MIT 开源公开，零密钥、零私有锚点 | 私有 Git 仓库 + 运行期 `/etc/` 与持久化数据卷 |
| **持续演进** | 通用架构能力持续向上游公开更新 | 通过构建/运行期配置与私有覆盖层叠合，无需魔改 Core |

---

## Review Triggers

当出现以下任一情况时，应主动复审本架构文档：
1. 动态运行期 Field Pack 发现机制替代构建期静态注册表导入；
2. `Interoperable Context` 或 `MCP` 形成被广泛采纳的跨 Agent 动态交接标准，可与 `ANECA` 对接或演进；
3. Core 存储或部署原语超出单机 SQLite + Compose/systemd 默认形态。
