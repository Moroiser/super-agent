<p align="center">
  <img src="docs/assets/hero-banner.svg" alt="Super Agent — 万物皆可模块化，多入口 AI 工程连续性框架" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-111827.svg?style=for-the-badge" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Status-Active_Development-2563EB.svg?style=for-the-badge" alt="持续迭代中" />
  <a href="docs/MULTI-ENTRY-CONTINUITY.md"><img src="https://img.shields.io/badge/Continuity-ANECA_%2B_AGENTS.md_%2B_MCP-0F766E.svg?style=for-the-badge" alt="ANECA + AGENTS.md + MCP" /></a>
  <a href="docs/SELF-HOSTING.md"><img src="https://img.shields.io/badge/Runtime-Node_22%2B_%7C_Python_3.11%2B-0284C7.svg?style=for-the-badge" alt="Node 22+ | Python 3.11+" /></a>
  <a href="docs/FIELD-PACK-CONTRACT.md"><img src="https://img.shields.io/badge/Architecture-Modular_%26_Native--First-059669.svg?style=for-the-badge" alt="模块化 · 原生优先" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="#为什么构建本项目">设计原由</a> ·
  <a href="#架构与多入口连续性">系统架构</a> ·
  <a href="#三档多入口接续路线">接续路线</a> ·
  <a href="#模块化组合矩阵">模块矩阵</a> ·
  <a href="#快速上手">快速上手</a> ·
  <a href="#文档导航">文档导航</a>
</p>

---

**Super Agent** 是一套**目的驱动、原生优先、Agent 中立的个人数字系统架构框架**，为加速演进的 AI 时代提供可持续的个人基础设施范式：

1. **多入口 AI 工程连续性** — 在 Claude、Codex/GPT、Gemini、本机终端 Agent、网页/移动端聊天入口与多台设备之间，保持规则、任务状态与工程交接永不断裂。
2. **原生优先的模块化组合** — 直接挂载并复用成熟社区维护的上游模块（如插件化 Agent 运行时 **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** 与领域情报流引擎 **[AIHOT](https://github.com/KKKKhazix/AIHOT)**），告别高昂的私有魔改单体维护债。

> **核心原则：** 当通用大模型持续压缩技术周期并把自动化从数字空间延伸到现实场域，真正能对抗过时的不是重型胶水代码，而是**战略性搁置模型可吸收的复杂度，把精力沉淀在数据主权、跨 Agent 连续性、人类视觉不变量与实时权威信源契约上**（详见 [理论纲领：加速 AI 时代的个人基础设施与活实践体系](docs/THEORETICAL-FOUNDATIONS.zh-CN.md)）。外部生态与模型演进越快，这套核心框架的杠杆越高，你自己需要维护的代码反而越少。

---

## 为什么构建本项目

个人数字基础设施通常在两处失效：**切换 AI 工具时上下文瞬间断裂**，以及**自研魔改单体系统随时间演变成沉重维护负担**。

Super Agent 正位于三条可核验行业主线的交汇处：

- **可互操作上下文成为行业共识（`2026-12-07`）** — **OpenAI、Microsoft、NVIDIA 与 Notion** 联合发布 **Interoperable Context** 倡议，以 **`AGENTS.md`**、**MCP** 与 **Agent Skills / Plugins** 破解“数字失忆”与厂商锁死（并与 Linux 基金会 **AAIF** 呼应）。Super Agent 已通过 **`ANECA`**、**`AGENTS.md`**、**活约束**与 **`MCP Operator`** 将这一理念落为今天即可自托管运行的协议。
- **多 AI Agent 协作工程实践** — 一线工程实践（如 **数字生命卡兹克 / `KKKKhazix/khazix-skills`（`agent-cast`）** 所普及的多模型分工协作）证明了让不同优势模型协同规划、编码与审校的价值。Super Agent 进一步将其泛化为**模型中立、跨设备的动态接续协议**，不把任何厂商绑死在固定岗位上。
- **万物模块化与插件化生态共振（`DSH` 与 `AIHOT`）** — 与 **[DeepSeek Harness (`deepseek-ai/deepseek-harness`, `dsh-superagent-prototype`)](https://github.com/deepseek-ai/deepseek-harness)** 的“一切皆插件（`#dsh-plugin`）”架构不谋而合，并自然衔接 **[AIHOT](https://github.com/KKKKhazix/AIHOT)** 等成熟社区项目——即使未来大模型让写代码越来越廉价，复用成熟上游依然是最省心、最可靠的可持续路线。

| 对比维度 | 手动切窗口复制粘贴 | 私有魔改单体系统 | **Super Agent** |
|---|:---:|:---:|:---:|
| 跨 Agent / 跨设备交接 | 人工搬运上下文 | 绑定单一客户端 | **带版本号 `ANECA` + `AGENTS.md` + `MCP`** |
| 模型与客户端自由度 | 切换摩擦大 | 写死特定 SDK | **Agent 中立，零厂商锁死** |
| 本地 Agent 运行时 | 零散脚本 | 自造脆弱循环 | **原生复用 [DSH](https://github.com/deepseek-ai/deepseek-harness) 插件底座** |
| 领域情报流获取 | 脆弱自写爬虫 | 紧耦合业务库 | **声明式 Field Packs（`AIHOT` / RSS）** |
| 长期维护成本 | 心智消耗高 | 持续背负升级债 | **极薄内核 + 完整保留上游原生升级** |

---

## 架构与多入口连续性

<p align="center">
  <img src="docs/assets/architecture-overview.svg" alt="Super Agent 多入口连续性与模块化个人工作台架构图" width="100%" />
</p>

### 五条第一性原理

1. **目的高于工具** — 绝不为了迁就某个模型、客户端或商业生态而扭曲目标。
2. **数据高于软件** — 守护不可再生的知识资产、档案与可验证备份，而非随时可重装的程序。
3. **原生高于重造** — 让成熟开源项目做它最擅长的事，保留完整原生升级链路。
4. **价值高于规模** — 更少的活动部件与更低的生命周期成本，远胜庞杂的自研代码库。
5. **演进高于绑定** — AI 模型、客户端、终端电脑、云中转主机与情报源均可独立替换升级。

---

## 三档多入口接续路线

按自身设备与使用习惯选用对应档位（完整实操见 [多入口接续实战手册](docs/MULTI-ENTRY-CONTINUITY.md)）：

| 落地档位 | 覆盖入口 | 上下文流转方式 | 核心收益 |
|---|---|---|---|
| **第一档 · 本机多客户端** | 单台电脑上的 Claude Code、Codex、Antigravity、Cursor、Gemini CLI | 共用唯一 `AGENTS.md` + 本机 `ANECA` 状态 + 共享 `skills/` | 同一任务随时换客户端/模型，零失忆、防并发覆盖 |
| **第二档 · 网页与移动端桥接** | 网页版 ChatGPT、Gemini、手机端 + 本地仓库 | 3 行极简全局引导 + 带鉴权 `MCP Operator`（`server_context`） | 告别复制巨型提示词，网页端按需直读实时真相 |
| **第三档 · 自建轻量中转站** | 多台办公/家用电脑 + 网页/手机端 + 常驻云枢纽 | 轻量 Linux VPS 托管 `ANECA` + `MCP` + 可选反向 SSH 隧道 | 任意设备、任意入口、任意模型之间无缝接续 |

---

## 模块化组合矩阵

| 模块层级 | 推荐原生上游生态 | 解耦边界 |
|---|---|---|
| **工程连续性** | 内置 **`ANECA`** + **活约束审计器**（Python 3.11+ 标准库） | 零外部依赖，可在任意 Git 仓库独立运行 |
| **插件化 Agent 运行时** | **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)**（`#dsh-plugin`） | 原生运行与升级，不魔改并入 Core |
| **领域情报流引擎** | **[AIHOT](https://github.com/KKKKhazix/AIHOT)**（参考样板）或 RSS/Atom / 其他自定义信源 | 基于能力的 [Field Pack 契约](docs/FIELD-PACK-CONTRACT.md)——不同领域可各自选用不同架构，并按信源实际能力自定义是否挂载 `应用 / 后台 / 飞轮` 等快捷入口 |
| **便携主机运维** | 内置 **便携控制台** + **MCP Operator**（`modules/server-infrastructure/`） | 零构建控制台 + 默认拒绝安全边界 |
| **伴生仓库** | 按 GitHub 主题标签自动聚合：[`topic:super-agent`](https://github.com/search?q=user%3AMoroiser+topic%3Asuper-agent&type=repositories) | 独立公开仓库演进，通过开放契约互联（不在文档手工维护静态列表） |
| **个人与专业应用** | 原生开源图库、科研工具、笔记库、运维面板 | 经部署者私有 Overlay 挂载，与公共框架零耦合 |

---

## 快速上手

所有模块均可独立评估运行，无需任何云账号、API Key 或外部数据库。

```sh
# 1. 以空白 Core-only 模式启动门户（SQLite + Nginx）
cp .env.example .env
docker compose -f compose.example.yaml up --build
# -> http://localhost:8080

# 2. 启动零依赖便携服务器控制台
cd modules/server-infrastructure/console && npm start
# -> http://127.0.0.1:4179

# 3. 运行活约束审计与公开边界体检
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

<details>
<summary><strong>展开查看仓库目录结构</strong></summary>

```text
super-agent/
├── AGENTS.md                              # 统一 Agent 契约与活约束基线
├── README.md / README.zh-CN.md            # 统一风格中英双语文档
├── modules/
│   ├── engineering-continuity/            # ANECA 交接状态机、CLI 与新鲜度审计器
│   └── server-infrastructure/             # 便携运行时登记、零依赖控制台与 MCP Operator
├── server/ & web/                         # 统一 Core 门户（Express 5 + SQLite、React 19 + Vite 7）
├── shared/                                # 身份契约、Field Pack 注册表与虚构 example 样板
├── ops/                                   # Compose/systemd/Nginx 模板、备份脚本与边界审计器
└── docs/
    ├── THEORETICAL-FOUNDATIONS.zh-CN.md/.md # 规范理论纲领（纲领与实践双向闭环）
    ├── PERSPECTIVES.zh-CN.md / .md          # 非规范思想库（宏观社会/审美/信用思考）
    ├── GLOSSARY.md                          # 唯一命名词表、图标映射与退役词门禁
    ├── MULTI-ENTRY-CONTINUITY.md            # 本机 / 网页 MCP / 自建中转站三档接续手册
    ├── ARCHITECTURE.zh-CN.md / .md          # 六层架构与多设备连续性详解
    ├── EVOLUTION-AND-LIVING-CONSTRAINTS.md  # 三层活约束与 50/50 观点研判协议
    ├── FIELD-PACK-CONTRACT.md               # 原生优先模块与情报流接入契约
    ├── UI-DESIGN-SYSTEM.md                  # `studio` UI 组件章法与全局防抖动铁律
    ├── GITHUB-CRAFT-PLAYBOOK.md             # 极简双语 GitHub 主页与 README 写作手册
    ├── SELF-HOSTING.md                      # 自托管部署、SQLite 在线备份与安全边界
    └── ARCHITECTURE-BOUNDARY.md             # 公共框架仓与私有覆盖层边界决策
```

</details>

---

## 文档导航

- [理论纲领：加速 AI 时代的个人基础设施与活实践体系](docs/THEORETICAL-FOUNDATIONS.zh-CN.md) · [Theoretical Charter (EN)](docs/THEORETICAL-FOUNDATIONS.md) — **纲领与实践**治理、三元投入纪律（战略性搁置 / 当下可用性打磨 / 门槛窗口）、分形模块论、人类责任主体账本与底层不变量
- [思想库（非规范）](docs/PERSPECTIVES.zh-CN.md) · [Perspectives (EN)](docs/PERSPECTIVES.md) — 艺术与游戏审美祛魅、认知信号危机、可验证履历 × 责任担当与就业/私域社交演进假说（非执行规则）
- [唯一命名词表与退役词门禁](docs/GLOSSARY.md) — 全生态规范命名、`lucide-react` 图标映射与自动化退役词审计
- [多入口 AI Agent 接续实战手册](docs/MULTI-ENTRY-CONTINUITY.md) — 本机多客户端 / 网页版 ChatGPT & Gemini 桥接 / 自建轻量中转站
- [系统架构详解（简体中文）](docs/ARCHITECTURE.zh-CN.md) · [Architecture Guide (EN)](docs/ARCHITECTURE.md)
- [活约束与受治理自优化](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md)
- [Field Pack 与原生提供方契约](docs/FIELD-PACK-CONTRACT.md)
- [自托管与运维指南](docs/SELF-HOSTING.md)
- [目的驱动解耦架构与公开边界规范](docs/ARCHITECTURE-BOUNDARY.md)
- [UI 组件库与交互章法 (`studio`)](docs/UI-DESIGN-SYSTEM.md) — 6 级字体标尺、全局动态数值/字体防抖动铁律、吸顶顶栏与独立滚动、三档悬浮窗与红框危险确认、模块可撤销软删除与按能力渲染规则
- [GitHub 主页与 README 写作样式库](docs/GITHUB-CRAFT-PLAYBOOK.md) — 爆火极简开源项目排版方法、非重叠双语结构、反生硬黑话规范与可持续沉淀的长期主义措辞
- [设计系统 (`studio`)](DESIGN.md) · [发布策略](docs/RELEASE-POLICY.md) · [安全声明](SECURITY.md) · [第三方声明](THIRD-PARTY-NOTICES.md)

## 开源许可

- **框架代码与文档**：采用 **MIT License** 开源（详见 [LICENSE](LICENSE)）。
- **外部上游模块**：可选外部上游项目（`DeepSeek Harness`、`AIHOT` 等）保留各自开源协议（详见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)）。

---

<p align="center">
  由 <a href="https://github.com/Moroiser"><strong>Morois</strong></a> 严谨构建 · <em>万物皆可模块化，多入口无缝接续。</em>
</p>
