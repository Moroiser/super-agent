<div align="center">

# Super Agent

**目的驱动、原生优先、Agent 中立的个人数字系统架构框架。**

*守住你的工程连续性、个人数据主权与模块化基础设施，同时让 AI 模型、Agent 客户端、终端设备与外部开源生态自由演进。*

[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v0.1.0--preview-2563EB.svg)](CHANGELOG.md)
[![Runtime](https://img.shields.io/badge/Node-22%2B%20%7C%20Python-3.11%2B-0F766E.svg)](docs/SELF-HOSTING.md)
[![Continuity](https://img.shields.io/badge/Continuity-ANECA%20%2B%20AGENTS.md%20%2B%20MCP-4F46E5.svg)](modules/engineering-continuity/README.md)

[English](README.md) · **简体中文** · [系统架构](docs/ARCHITECTURE.zh-CN.md) · [活约束与自优化](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) · [自托管指南](docs/SELF-HOSTING.md)

</div>

---

> **外部开源软件与 AI 模型发展得越快，你受益越多，自己需要维护的东西却越少。**

现代个人数字基础设施常在两处崩塌：**工具演变成难以维护的魔改分支**，以及**每次更换 AI Agent、模型、电脑或服务器时，正在推进的工程上下文瞬间断裂**。

**Super Agent** 不试图造另一个封闭的大一统 Agent 平台或重型运维面板，而是提供一套**低耦合、可组合、可验证的系统架构框架**，聚焦三大核心能力：

1. **Agent 中立的工程连续性（`ANECA`）** — 零外部依赖、基于本地文件的交接状态机（`active ◀──▶ paused ──▶ done`），内置跨平台独占写锁、乐观并发版本校验（`revision`）与单写者 Git worktree 核验。无论是 Claude、Codex、Gemini、MCP 客户端还是任意多终端入口，都能无缝接续未完成工作。
2. **活约束与受治理自优化（Living Constraints）** — 规则既不僵化为过时教条，也不在无审核状态下静默漂移。通过三层约束分级（`Tier 0` 硬不变量 → `Tier 1` 架构决策 → `Tier 2` 活启发式规则）及可运行的新鲜度审计器，引导 AI Agent 随外部认知更新主动提出循证演进提案，与人共决闭环落地。
3. **原生优先的模块化 Core 与便携基础设施** — 统一极简浅色（`studio`）门户内核（`React 19 + Vite 7 + Express 5 + SQLite`）、可插拔领域扩展契约（**Field Packs**，按需对接独立部署的 **AIHOT** 或 RSS/Atom 等原生情报引擎）、零依赖便携控制台与独立 **MCP Operator**。

---

## 界面总览

<p align="center">
  <img src="docs/assets/preview-console.png" alt="Super Agent 便携服务器控制台与 ANECA 工程连续性面板" width="960" />
  <br />
  <sub><b>便携服务器控制台（<code>modules/server-infrastructure/console</code>）</b> — 零前端构建依赖，顶部直显 ANECA 工程连续性交接状态、运行服务健康度与资源遥测。</sub>
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-community.png" alt="Super Agent Core 统一社区门户" />
      <br />
      <sub><b>统一 Core 门户</b> — 现代极简 <code>studio</code> 浅色设计系统；默认空白 Core-only 启动，无需任何 AI API Key。</sub>
    </td>
    <td width="50%">
      <img src="docs/assets/preview-directory.png" alt="Super Agent 原生应用目录" />
      <br />
      <sub><b>Field Pack 与原生应用目录</b> — 以配置与薄适配接入外部成熟开源软件与情报引擎，不侵入第三方 UI。</sub>
    </td>
  </tr>
</table>

---

## 为什么选择 Super Agent？

2026 年底，围绕 `AGENTS.md`、`MCP` 与 **Interoperable Context** 等开放倡议推动了跨 Agent 的*静态*规范互通。但在真实的多设备、多 Agent 协作中，仍缺少扎根于本地主权文件的**动态执行连续性层**与**受治理约束演进机制**：

| 维度 | 静态上下文规范（`AGENTS.md` / `MCP`） | 封闭一体化 Agent / 运维平台 | **Super Agent** |
| --- | --- | --- | --- |
| **静态规则与工具协议** | 开放标准 | 绑定单一厂商 | 原生采纳开放 `AGENTS.md` + `MCP` |
| **多 Agent / 多入口动态交接** | 未覆盖 | 锁定在云端对话历史中 | **ANECA**：带文件锁的 JSON 状态机 + 单写者 Git worktree 核验 |
| **约束自身的演进能力** | 静态文本（易过时僵化） | 隐藏 Prompt 静默修改 | **活约束协议**：三层分级 + `Verified` 新鲜度审计 + 人机共决提案闭环 |
| **第三方开源工具集成** | 不涉及 | 深度魔改或打包进单体 | **原生优先**：零魔改、零 CSS 注入、保留上游官方升级路径 |
| **通用框架与私人资产边界** | 需人工维护 | 混杂在同一仓库与数据库 | **边界隔离**：公开通用框架 Core，私人领域包/信源/配置留在私有层 |

---

## 系统架构一览

```mermaid
flowchart TB
    H["人的目标与主权数据<br/>本地 Git · Markdown · SQLite · 已验证备份"]

    subgraph SA["Super Agent 通用框架（公开 · MIT）"]
        direction LR
        C["ANECA 工程连续性与活约束<br/>交接租约 · 版本 CAS · 新鲜度审计"]
        P["Core 门户与 Studio 设计系统<br/>社区 · 认证/OIDC · Field Pack 注册契约"]
        I["便携服务器基础设施<br/>轻量控制台 · 独立 MCP Operator · 状态采集"]
    end

    subgraph EXT["外部开源技术生态（原生独立演进）"]
        direction LR
        AI["任意 AI Agent / 模型<br/>Claude · Codex · Gemini · MCP"]
        INT["可选原生情报引擎<br/>AIHOT · RSS/Atom · 订阅源"]
        APPS["可选原生应用与运维工具<br/>Docker · Nginx · 领域软件"]
    end

    subgraph PRIV["部署者私有覆盖层（永不公开）"]
        PR["私有领域包 · 精选信源 · 提示词 · 密钥 · 真实硬件拓扑"]
    end

    H --> SA
    SA <--> EXT
    PRIV -.->|"运行期 / 构建期覆盖"| SA
```

### 五条第一性原理

1. **目的高于工具** — 绝不为了迁就某款软件、模型或 Agent 框架而改变自己的目标。
2. **数据高于软件** — 优先守护不可重建的知识资产、档案与可验证备份，而非可重新下载的程序。
3. **原生优于自研** — 成熟开源生态已解决的问题直接交给原生方案，保留官方升级路径。
4. **价值高于规模** — 仓库数、代码量与服务器数量不是成绩，更低的维护负担与更持久的杠杆才是。
5. **演进优于固化** — 允许设备、主机、AI 模型、Agent 客户端与情报引擎独立替换升级。

---

## 60 秒快速体验

每个核心模块均可独立运行与验证——无需任何 API Key、云账号或外部数据库。

### 1. 使用 Docker Compose 启动 Core 门户

```sh
cp .env.example .env
docker compose -f compose.example.yaml up --build
# 访问 http://localhost:8080（默认 Core-only 模式，内置 SQLite + Nginx 反向代理）
```

### 2. 零依赖预览便携服务器控制台

```sh
cd modules/server-infrastructure/console
npm start
# 访问 http://127.0.0.1:4179（内置 ANECA 交接面板与中英文切换）
```

### 3. 体验 Agent 中立工程连续性（`ANECA`）

```sh
DEMO=$(mktemp -d)
mkdir -p "$DEMO/root/config" "$DEMO/state"
cp AGENTS.md "$DEMO/root/AGENTS.md"
printf '{"projects":[{"id":"demo-app"}]}\n' > "$DEMO/root/config/project-registry.json"

PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" status
PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" context

rm -rf "$DEMO"
```

> 交接写入命令（`start` / `pause` / `finish`）按设计需通过特权包装器或 `sudo` 执行，防止非授权 Agent 静默篡改共享连续性状态；完整写入演示见 [ANECA 60 秒可运行演示](modules/engineering-continuity/README.md#60-second-runnable-demo)。

### 4. 运行活约束新鲜度与公私边界审计

```sh
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

---

## 仓库目录结构

| 路径 | 职责 | 可独立使用 |
| --- | --- | --- |
| `modules/engineering-continuity/` | **ANECA** 交接状态机、CLI 与活约束审计器（仅依赖 Python 3.11+ 标准库） | 是 |
| `modules/server-infrastructure/` | 便携运行登记、状态采集、零依赖控制台与独立 **MCP Operator** | 是 |
| `server/` 与 `web/` | 统一门户 Core（Express 5 + SQLite、React 19 + Vite 7、`studio` 浅色规范） | 是 |
| `shared/` | 身份契约、Field Pack 注册表与虚构 `example` 示例包、共享 `hot-tracker-kit` | 共享库 |
| `ops/` | 可移植 Compose / systemd / Nginx 模板、热备验备脚本与边界审计器 | 运维模板 |
| `docs/` | 系统架构、活约束协议、Field Pack 契约、自托管指南与 ADR-0015 | 核心文档 |

---

## 文档导航

- [系统架构指南](docs/ARCHITECTURE.zh-CN.md)（[English](docs/ARCHITECTURE.md)）— 六层契约、多入口 N 设备解耦协作、`ANECA` 与 Interoperable Context 对比
- [受治理自演进与活约束协议](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) — 三层约束分级与 `Observe → Propose → Ratify → Verify` 闭环
- [Field Pack 与原生提供方契约](docs/FIELD-PACK-CONTRACT.md) — 不魔改 Core 扩展垂直领域与接入外部引擎（`AIHOT`、RSS/Atom）
- [自托管与部署指南](docs/SELF-HOSTING.md) — Docker Compose、Nginx、SQLite 在线热备恢复与 Fail-Closed 安全边界
- [ADR-0015：目的驱动解耦架构与公私边界](docs/decisions/ADR-0015-purpose-driven-decoupled-architecture-and-public-boundary.md) — 通用框架与私人部署实例的清晰边界
- [设计规范（`studio`）](DESIGN.md) · [发布策略](docs/RELEASE-POLICY.md) · [安全政策](SECURITY.md) · [贡献指南](CONTRIBUTING.md) · [第三方许可清单](THIRD-PARTY-NOTICES.md)

---

## 预览版边界与许可协议

**当前状态（`v0.1.0-preview`）**：已完成隔离容器双模式构建、全套模块单测、Docker Compose 双容器 Nginx + SQLite 在线热备/恢复演练、活约束审计及全锁文件零漏洞验证。尚未在全新空白物理机执行端到端 `systemd` + 自动 TLS 签发演练，因此明确标示为 Preview 预览版。

本框架自有源码采用 [MIT 协议](LICENSE)开源；可选外部原生上游软件保留其各自原有许可（详见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)）。
