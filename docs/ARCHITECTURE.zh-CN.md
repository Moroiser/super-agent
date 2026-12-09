# Super Agent — 系统架构指南

- **Tier**: 1（核心系统架构）
- **Verified**: 2026-12-09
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

## 3. 多入口、N 设备解耦协作模型

Super Agent **不对用户的设备数量、硬件型号、操作系统或 AI 客户端做任何写死假设**。任意数量的人类操作入口与 AI Agent 均通过统一、可审计的工程与运行面协作：

```mermaid
flowchart LR
    subgraph ENTRY["任意 N 个操作入口（可随时增删替换）"]
        D1["多台个人终端与工作站<br/>CLI · IDE · SSH"]
        D2["Web 与移动端浏览器<br/>统一门户 · 轻量控制台"]
        D3["任意 AI Agent / 大模型<br/>Claude · Codex · Gemini · MCP"]
    end

    subgraph CORE["共享工程与运行事实面"]
        A["ANECA 工程连续性存储<br/>带锁 JSON 交接 · 版本 CAS · Git Worktree 核验"]
        M["独立 MCP Operator<br/>最小权限、可审计的主机读写适配层"]
        P["Core 门户与原生应用入口<br/>SQLite · Auth/OIDC · Field Packs"]
    end

    D1 <--> A
    D2 <--> P
    D3 <--> A
    D3 <--> M
```

- **设备与角色解耦**：更换个人电脑、新增移动终端或迁移云/物理主机，均不会中断进行中的工程任务或锁定个人数据。
- **权限面严格分离**：面向公网的 Web Core（`L3`）永不持有主机 `root`/`sudo` 权限；主机诊断与受控操作收拢在独立鉴权的基础设施与 MCP Operator 平面（`L4`）。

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
