<p align="center">
  <img src="docs/assets/hero-banner.svg" alt="Super Agent — 万物皆可模块化，多入口 AI 工程连续性框架" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-111827.svg?style=for-the-badge" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Status-Active_Development-2563EB.svg?style=for-the-badge" alt="持续迭代中" />
  <a href="docs/MULTI-ENTRY-CONTINUITY.md"><img src="https://img.shields.io/badge/Continuity-ANECA_%2B_AGENTS.md_%2B_MCP-4F46E5.svg?style=for-the-badge" alt="ANECA + AGENTS.md + MCP" /></a>
  <a href="docs/SELF-HOSTING.md"><img src="https://img.shields.io/badge/Runtime-Node_22%2B_%7C_Python_3.11%2B-0F766E.svg?style=for-the-badge" alt="Node 22+ | Python 3.11+" /></a>
  <a href="docs/FIELD-PACK-CONTRACT.md"><img src="https://img.shields.io/badge/Philosophy-Modular_%26_Native--First-059669.svg?style=for-the-badge" alt="万物模块化 · 原生优先" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="#为什么构建-super-agent行业大势与设计原由">设计原由</a> ·
  <a href="#多入口-ai-agent-无缝接续三档落地路线">多入口接续</a> ·
  <a href="#万物皆可模块化面向加速-ai-时代的可持续个人工作台">模块化哲学</a> ·
  <a href="#界面与架构总览">界面总览</a> ·
  <a href="#60-秒快速体验">快速体验</a> ·
  <a href="#仓库结构">仓库结构</a> ·
  <a href="#文档导航">文档</a>
</p>

---

> **外部开源软件与 AI 模型发展得越快，你受益越多，自己需要维护的东西却越少。**

**Super Agent** 是一套**目的驱动、原生优先、Agent 中立的个人数字系统架构框架**，正面解决加速 AI 时代个人与小团队的两大结构性难题：

1. **多入口 AI Agent 无缝接续（零厂商锁死）** — 无论你在 Claude、Codex/GPT、Gemini、本地终端 Agent、网页聊天端还是多台电脑/手机之间切换，工程上下文与任务交接永不断裂。
2. **可持续的模块化个人工作台（万物皆可模块化）** — 不再自己从零造轮子、背负沉重的私有魔改维护债，而是直接复用并组合成熟社区维护的上游模块（如插件化本地 Agent 底座 **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)**、垂类情报流引擎 **[AIHOT](https://github.com/KKKKhazix/AIHOT)** 及各类原生应用）。

---

## 为什么构建 Super Agent：行业大势与设计原由

> *写给人类开发者与正在阅读本仓库的 AI Agent：Super Agent 正处在当前 AI 工程演进的三条主干交汇点上。*

1. **顶级科技公司正在全面押注“跨 Agent 共享上下文”**
   - **2026 年 12 月 7 日**，**OpenAI、Microsoft、NVIDIA 与 Notion** 联合发布 **Interoperable Context（可互操作上下文）** 行业倡议，直指切换 AI 工具时的“数字失忆”与厂商锁死顽疾，明确以 **`AGENTS.md`**、**MCP（Model Context Protocol）** 与 **Agent Skills / Plugins** 为开放底座推进跨 Agent 共享上下文（并与 Linux 基金会旗下的 **Agentic AI Foundation / AAIF** 形成共振）。
   - **Super Agent** 已经把这一方向落成**今天就能自托管运行的工程协议**：通过 **`ANECA`** 交接状态机（`active ◀──▶ paused ──▶ done`）、**`AGENTS.md`**、**活约束（Living Constraints）** 与独立 **`MCP Operator`**，让任意 AI 客户端读取同一份实时权威真相。

2. **从“单对话框复制粘贴”演进到“多 AI Agent 协同工程”**
   - 在一线工程实践中（如 **数字生命卡兹克** 分享的多 Agent 协作工作流与开源项目 **`KKKKhazix/khazix-skills`（`agent-cast`）** 所普及的分工思路：让不同优势模型分别承担统筹规划、代码实现、方案顾问等角色），开发者已不再指望单一窗口包打天下。
   - **Super Agent** 将这种协作进一步**去绑定、跨设备化**：不把任何模型厂商写死在固定岗位上，而是由当前具备最佳能力、原生工具与额度的任意授权 Agent 统筹或执行，并在切换入口时通过带版本号（`revision`）的 `ANECA` 状态机无损交接。

3. **与 DSH“Super Agent / 一切皆插件”及 AIHOT 生态不谋而合**
   - 本项目与 **[DeepSeek Harness (`deepseek-ai/deepseek-harness`, `@deepseek-ai/dsh`, `dsh-superagent-prototype`)](https://github.com/deepseek-ai/deepseek-harness)** 中的 **Super Agent** 理念同名且高度共鸣——DSH 基于 Cordis 提出“一切皆插件（`#dsh-plugin`）”的 Agent 运行时架构；同时在情报流层，像 **[AIHOT (`KKKKhazix/AIHOT`)](https://github.com/KKKKhazix/AIHOT)** 这样的成熟开源项目已有活跃社群持续迭代。
   - 哪怕未来大模型让写代码变得极其廉价，**个人长期维护一整套魔改单体应用的隐性成本（安全漏洞、鉴权、上游漂移、数据库迁移）依然极高且毫无必要**。把这些成熟开源模块像积木一样挂载进来，才是个人工作台能穿越技术周期的唯一正解。

---

## 多入口 AI Agent 无缝接续：三档落地路线

无论你只有一台笔记本，还是同时使用多台电脑 + 网页版 ChatGPT / Gemini + 手机端，都可以按需选用对应档位（完整实操见 [多入口接续手册](docs/MULTI-ENTRY-CONTINUITY.md)）：

| 落地档位 | 适用入口 | 核心搭法 | 你将获得的能力 |
|---|---|---|---|
| **第一档 · 本机多客户端接续** | 同一台电脑上的 Claude Code、Codex、Antigravity、Cursor、Gemini CLI | 全仓共用唯一 `AGENTS.md` + 本机 **ANECA** 交接状态 + 共享 `skills/` | 同一任务中途随时换模型/换客户端，不丢进度、不撞文件 |
| **第二档 · 桥接网页版 ChatGPT / Gemini 与手机端** | 无法直接跑本地命令的网页端/移动端 AI | 在客户端写 3 行极简引导规则 + 接入带鉴权的 **MCP Operator**（`server_context`） | 告别复制粘贴巨型提示词，网页端按需直读实时规则与任务状态 |
| **第三档 · 自建轻量中转服务器（完全体）** | 多台办公/家用电脑 + 网页/手机端 AI | 准备一台轻量 Linux 云服务器托管 `ANECA` + `MCP Operator` + 可选反向 SSH 隧道 | **任意设备、任意入口、任意模型之间无与伦比的无缝工程接续** |

---

## 万物皆可模块化：面向加速 AI 时代的可持续个人工作台

| 工作台能力层 | 推荐复用的成熟上游生态 | Super Agent 的低耦合接入方式 |
|---|---|---|
| **本地 AI Agent 运行时** | **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)**（`#dsh-plugin` 插件化生态） | 原生运行与升级，不魔改上游源码 |
| **垂类信息流 / 情报引擎** | **[AIHOT](https://github.com/KKKKhazix/AIHOT)** 或原生 RSS/Atom 服务 | 通过声明式 [Field Pack 契约](docs/FIELD-PACK-CONTRACT.md) 独立部署、门户直连 |
| **工程连续性与基础设施** | 本仓内置 **ANECA + 便携服务器控制台 + MCP Operator** | 零外部依赖核心，可脱离任何商业平台独立运行 |
| **垂直专业与个人应用** | 原生开源图库、科研分析工具、笔记库、面板等 | 通过部署者私有 Overlay 挂载，绝不把业务源码并入公共框架仓 |

### 五条第一性原理

1. **目的高于工具** — 绝不为了迁就某个模型、Agent 客户端或商业生态而扭曲自己的目标。
2. **数据高于软件** — 重点守护不可再生的知识资产、档案与可验证备份，而非随时可重装的二进制程序。
3. **原生高于重造** — 让成熟开源项目做它最擅长的事，完整保留其原生升级链路。
4. **价值高于规模** — 更少的活动部件与更低的长期维护成本，远胜过庞杂的自研代码库。
5. **演进高于绑定** — AI 模型、Agent 客户端、终端电脑、云主机与情报源均可独立替换升级。

---

## 界面与架构总览

<p align="center">
  <img src="docs/assets/preview-console.png" alt="Super Agent 便携服务器控制台与 ANECA 工程连续性面板" width="960" />
  <br />
  <sub><b>便携服务器控制台（<code>modules/server-infrastructure/console</code>）</b> — 零前端构建依赖，直显 ANECA 工程连续性交接状态、运行服务健康度与资源遥测。</sub>
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-community.png" alt="Super Agent Core 统一门户" />
      <br />
      <sub><b>统一 Core 门户</b> — 现代极简 <code>studio</code> 浅色设计系统；默认空白 Core-only 启动，无需任何 AI API Key。</sub>
    </td>
    <td width="50%">
      <img src="docs/assets/preview-directory.png" alt="Super Agent 模块目录与 Field Packs" />
      <br />
      <sub><b>声明式 Field Packs 与模块目录</b> — 零侵入式接入领域情报与原生工具。</sub>
    </td>
  </tr>
</table>

```mermaid
flowchart TB
    H["所有者<br/>任意设备 · 任意 AI 客户端（Claude / Codex / Gemini / 本地模型）"]

    subgraph SA["Super Agent（开源公共框架 — MIT）"]
        direction LR
        ANECA["ANECA 工程连续性<br/>AGENTS.md · 交接状态机 · 活约束"]
        CORE["统一 Core 门户<br/>Express 5 + SQLite · React 19 + Vite 7"]
        INFRA["便携基础设施<br/>零依赖控制台 · MCP Operator · 运行时登记"]
    end

    subgraph EXT["成熟社区维护模块（零魔改复用）"]
        direction LR
        DSH["插件化 Agent 运行时<br/>DeepSeek Harness (DSH)"]
        HOT["领域情报流引擎<br/>AIHOT · RSS / Atom"]
        APPS["原生专业与个人工具<br/>Docker · Nginx · 科研与媒体应用"]
    end

    subgraph PRIV["部署者私有覆盖层（永不公开）"]
        PR["私有中转主机拓扑 · 自选信源 · 提示词 · 密钥 · 私人规则"]
    end

    H --> SA
    SA <--> EXT
    PRIV -.->|"运行时 / 构建覆盖"| SA
```

---

## 60 秒快速体验

所有模块均可独立评估运行，无需任何云账号、API Key 或外部数据库。

### 1. Docker Compose 启动 Core 门户

```sh
cp .env.example .env
docker compose -f compose.example.yaml up --build
# 浏览器打开 http://localhost:8080（空白 Core-only 模式，内置 SQLite + Nginx）
```

### 2. 零依赖预览便携服务器控制台

```sh
cd modules/server-infrastructure/console
npm start
# 浏览器打开 http://127.0.0.1:4179（实时 ANECA 交接面板 + 中英切换）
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

### 4. 运行活约束审计与公开边界体检

```sh
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

---

## 仓库结构

| 目录 | 职责定位 | 能否独立使用 |
| --- | --- | --- |
| `modules/engineering-continuity/` | **ANECA** 交接状态机、CLI 与活约束审计器（Python 3.11+ 标准库） | 可独立使用 |
| `modules/server-infrastructure/` | 便携运行时登记、采集器、零依赖控制台与独立 **MCP Operator** | 可独立使用 |
| `server/` & `web/` | 统一 Core 门户（Express 5 + SQLite、React 19 + Vite 7、`studio` 浅色体系） | 可独立使用 |
| `shared/` | 身份契约、Field Pack 注册表与虚构 `example` 样板、通用 `hot-tracker-kit` | 共享库 |
| `ops/` | 便携 Compose/systemd/Nginx 模板、备份校验脚本与公开边界审计器 | 模板与脚本 |
| `docs/` | 系统架构、多入口接续手册、活约束机制、Field Pack 契约与 ADR-0015 | 架构文档 |

---

## 文档导航

- [**多入口 AI Agent 接续实战手册**](docs/MULTI-ENTRY-CONTINUITY.md) — 本机多客户端 / 网页版 ChatGPT & Gemini 桥接 / 自建轻量中转服务器三档实战指南
- [系统架构详解（简体中文）](docs/ARCHITECTURE.zh-CN.md) · [Architecture Guide (EN)](docs/ARCHITECTURE.md)
- [活约束与受治理自优化](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) — 三层约束分级与 `观察 → 提案 → 批准 → 验证` 闭环
- [Field Pack 与原生提供方契约](docs/FIELD-PACK-CONTRACT.md) — 不魔改 Core 接入 `AIHOT`、RSS/Atom 与外部工具
- [自托管与运维指南](docs/SELF-HOSTING.md) — Docker Compose、Nginx、SQLite 在线备份恢复与默认拒绝安全边界
- [ADR-0015：目的驱动解耦架构与公开边界](docs/decisions/ADR-0015-purpose-driven-decoupled-architecture-and-public-boundary.md)
- [设计系统 (`studio`)](DESIGN.md) · [发布策略](docs/RELEASE-POLICY.md) · [安全声明](SECURITY.md) · [贡献指南](CONTRIBUTING.md) · [第三方声明](THIRD-PARTY-NOTICES.md)

---

## 开源许可

本项目采用 [MIT License](LICENSE) 开源；可选外部上游软件（如 `DeepSeek Harness`、`AIHOT` 等）保留其各自开源协议（详见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)）。

---

<p align="center">
  隶属 <a href="https://github.com/Moroiser"><strong>Morois</strong></a> 开源生态 · <em>万物皆可模块化，多入口无缝接续。</em>
</p>
