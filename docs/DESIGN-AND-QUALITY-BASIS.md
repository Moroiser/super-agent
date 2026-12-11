# Super Agent 界面设计知识库

- **范围**：Super Agent 自研门户、商店、账户与管理页面
- **浏览器核查**：2026-12-11
- **规范入口**：[DESIGN.md](../DESIGN.md)

### 研究依据与采纳结论

| 参考 | 实际观察 | 在 Super Agent 的应用 |
| --- | --- | --- |
| [Apple 官网](https://www.apple.com/) | 产品宣传区围绕一件产品、一组明确操作和完整产品图展开。 | 大图留给动态详情。列表保持统一的缩略图区，用不同原图比例检验主体是否完整。 |
| [Linear 官网](https://linear.app/) | 深色导航、低噪声材质和真实产品截图形成层级，最强调的是主要操作。 | 门户用窄深蓝导航建立识别度。工作区使用浅底，活动状态用细线、对比和焦点表示。 |
| [GitHub 功能页](https://github.com/features) · [Primer 链接](https://primer.style/product/components/link/) | 宣传页把功能按实际任务分组。产品链接有明确语义和交互状态。 | 应用和后台保留任务分组。来源、内容、钱包与外链共用可见焦点、下划线和短距离箭头反馈。 |
| [Alibaba Fusion Design](https://fusion.design/pc/?themeid=2) | 岗位工作面有清楚的页面、组件与设计令牌层级。当前浏览环境无法打开淘宝消费者首页，采用 Alibaba 官方设计平台核查。 | 商店、设置和后台共享标题、状态、输入和导航规格。高亮用于余额、活动标签和主要操作。 |
| [Ant Design](https://ant.design/docs/spec/overview/) · [组件总览](https://ant.design/components/overview/) | 中后台同时包含密集信息和复杂交互。表格、表单、弹窗有独立边界。 | 后台标题区紧凑，功能信息就近出现。弹窗和键盘焦点沿用统一的主站组件。 |

官网的展示空间和日常工作页的可用空间不同。日常页面默认让读者先见内容。媒体使用同源素材，色彩和动效集中在可操作状态。页面和卡片加载后直接显示，交互反馈以短距离的边缘、箭头和焦点变化为主。外部站点的布局、资产与原生页面由各站维护。

### 活的上游来源与版本核查

| GitHub 项目 | 查阅用途 | 2026-12-11 HEAD |
| --- | --- | --- |
| [primer/css](https://github.com/primer/css) | 语义配色、链接、基础交互状态 | HEAD `8ff8a88305f784ecefb1e2763950f4c1d4aea29d` |
| [alibaba-fusion/next](https://github.com/alibaba-fusion/next) | 中后台表格、表单、弹层和组件组合 | HEAD `d5582ba6e5a70978bd5b90cb77d9420a333df788` |
| [ant-design/ant-design](https://github.com/ant-design/ant-design) | 信息分组、表单反馈和控制台密度 | HEAD `e97833b363ec86a77ec842f33702a3f7c1826188` |

在仓库根目录运行 `npm --prefix web run design:sources -- --list` 查看索引，移除 `--list` 可核对 GitHub 版本信号。新参考同样写在这里，注明实际看过的页面、日期、采纳点，以及关联的组件。版本检查和浏览器验收分别记录。

### 界面验收

- 社区保留一套内容流。桌面首屏同时显示多张真实内容卡，窄屏测试两列及页面宽度。取方图、竖图、横图和视频核对。
- 缩略图等高且按比例容纳。检查加载、失败占位、视频封面、图集详情和返回列表。
- 在桌面和窄屏打开商店、账户设置、消息与联系人、管理员视图、应用和来源页。检查主操作、普通链接、键盘焦点、弹窗、空状态和减少动态效果。
- 采用的新做法写回当前 CSS、组件或设计规范，保留一处实现。
