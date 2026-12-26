# Super Agent 界面设计知识库

- **Layer**: L3 (Upstream Design Research & Verification Basis)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

- **范围**：Super Agent 自研门户和 Server Console
- **浏览器核查**：2026-12-11
- **规范入口**：[DESIGN.md](../DESIGN.md)

### 研究依据与采纳结论

| 参考 | 实际观察 | 在 Super Agent 的应用 |
| --- | --- | --- |
| [Apple 官网](https://www.apple.com/) | 产品宣传区围绕一件产品、一组明确操作和完整产品图展开。 | 大图留给动态详情。列表保持统一的缩略图区，用不同原图比例检验主体是否完整。 |
| [Linear 官网](https://linear.app/) | 深色导航、低噪声材质和真实产品截图形成层级，最强调的是主要操作。 | 发布过的早期方案使用窄深蓝导航。当前门户用白色导航，沿用任务分组和活动状态层级。 |
| [GitHub 功能页](https://github.com/features) · [Primer 链接](https://primer.style/product/components/link/) | 宣传页把功能按实际任务分组。产品链接有明确语义和交互状态。 | 应用和后台保留任务分组。来源、内容、钱包与外链共用可见焦点、下划线和短距离箭头反馈。 |
| [Alibaba Fusion Design](https://fusion.design/pc/?themeid=2) | 岗位工作面有清楚的页面、组件与设计令牌层级。当前浏览环境无法打开淘宝消费者首页，采用 Alibaba 官方设计平台核查。 | 商店、设置和后台共享标题、状态、输入和导航规格。高亮用于余额、活动标签和主要操作。 |
| [Ant Design](https://ant.design/docs/spec/overview/) · [组件总览](https://ant.design/components/overview/) | 中后台同时包含密集信息和复杂交互。表格、表单、弹窗有独立边界。 | 后台标题区紧凑，功能信息就近出现。弹窗和键盘焦点沿用统一的主站组件。 |

官网的展示空间和日常工作页的可用空间不同。日常页面默认让读者先见内容。媒体使用同源素材，色彩和动效集中在可操作状态。页面和卡片加载后直接显示，交互反馈以短距离的边缘、箭头和焦点变化为主。外部站点的布局、资产与原生页面由各站维护。

### 从功能入口到交互设计

路由以 `web/src/lib/view-resolver.js` 和启用的实例配置为准。表中分组供设计和验收使用，页面继续使用原有导航、链接与权限。

| 用户要做的事 | 现有入口与操作 | 同类模式 | 回到 Super Agent 的组件 |
| --- | --- | --- | --- |
| 浏览与发布 | 社区排序、搜索成员、发动态、视频、图集原图、评论、收藏、分享 | [Flickr Explore](https://www.flickr.com/explore) 连续排列实际照片，浏览区与站点导航各有位置 | 紧凑标题、原比例媒体、卡片边缘反馈；发布、图集和评论附着在原流程 |
| 选购与赠送 | 商店的亲密礼物、纪念品、余额和选择收件人；个人钱包与流水 | [Apple Store](https://www.apple.com/store) 在同一个商品区域组合品类、产品图和价格 | 白底上的商品展台、余额数字、商品启用态；确认、报错、成功沿用对话框和结果提示 |
| 管理身份 | 登录、注册、个人主页、头像预览与上传、公开资料、密码、设备、屏蔽、收藏、记录、关系和账号授权 | [Primer 设计规范](https://primer.style/product/components/segmented-control/) 以可见选中态表达互斥选项 | 活动标签光轨、头像光环、表单焦点和折叠状态；原权限与保存路径 |
| 沟通与维护关系 | 会话、联系人、关注、粉丝、站内邮件、领奖和成员入口 | [Primer 导航模式](https://primer.style/product/ui-patterns/navigation/) 按内容层级呈现当前去向 | 当前会话和关系标签给予持续可辨的选中态；邮件和消息用共同的输入、空态和提示 |
| 发现与启动应用 | 应用、领域入口、关于与来源、成员查找、工具、工作台、原生应用跳转 | [Stripe 官网](https://stripe.com/) 按目标分组，用场景承载产品入口 | 应用图标、入口边框与箭头响应；光效只覆盖门户启动区和加载状态 |
| 管理与核查 | 账号和内容治理、权限、管理邮件、运营统计、HOT 候选信源与原生后台入口 | [Ant Design](https://ant.design/components/overview/) 用表格、表单和筛选承载密集的管理操作 | 沿用共享标题光轨、可扫描的浅底表格和统计读数；动作结果走既有提示 |

共用层覆盖导航、选项卡、主次操作、链接、表单、弹层、反馈、空态、加载和错误状态。原理是用同样的时间和交互规则传达相同状态，再按场景改变光效放置的位置。白底、灰线与层级排版承担结构，蓝色表达选中、焦点与操作。媒体本身保有视觉权重，控件在静态下可辨。

### 视觉与动效规则

| 依据 | 站点规则 | 实现与验收 |
| --- | --- | --- |
| [IBM 品牌设计](https://www.ibm.com/design/language/ibm-logos/8-bar/) | 品牌符号、产品名和状态各有角色。两站共用折角 M，产品名字保留各自含义。小尺寸也要能分辨轮廓。 | 以 `web/public/favicon.svg` 为唯一发布源，浏览器标签、导航和站主登录页验收。Console 同步不可变发布快照并校验哈希。 |
| [Carbon 2x Grid](https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview) | 同一内容轴和间距节奏贯穿顶栏、标题和正文。以字重、分隔与留白表达层级。白色为阅读面，淡色承载状态。 | `portal-light.css` 使用同一容器宽度和边距；标题对齐正文，去除整块装饰纹理；表格、图表和商品保持各自的内容层级。 |
| [GitHub Primer ActionMenu](https://primer.style/product/components/action-menu/) | 菜单依靠可扫读的标签、图标栏和分组，焦点沿可见顺序走。 | 固定图标列和文字列；统一所有账号菜单行。测试点击、方向键、Esc、边缘与窄屏菜单的裁切。 |
| [Google Web Vitals](https://web.dev/articles/optimize-cls) | 为媒体与滚动条提前留位。点击后的位移可能被 CLS 过滤，所以另测控件的真实矩形。 | 用浏览器记录控制行在按下、松开、选中、打开弹层及滚动前后的矩形。同一视口下，每个固定控件的坐标与尺寸差应不超过 1 CSS 像素。 |
| [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [Carbon Motion](https://www.carbondesignsystem.com/building-blocks/foundations/motion/overview) | 常用操作靠短而可预期的状态反馈，过渡用于说明用户明确发起的导航或内容变化。系统减少动态效果时用清晰的静态状态替代。 | 按下只改颜色和描边，选中不改字重、宽度或边框占位。封面静止，视频在打开详情后播放。原生框架上方保留固定导航行。 |

知识库在设计规则变动、出现新类缺陷或上游复核结果会改变实现时更新。同类问题补充到原有规则、对应组件和回归用例。使用现有 `design:sources` 脚本按需核查官方页面或原仓，来源变化先复核，再决定是否调整规则。浏览器验收记录随发布留存。

### 活的上游来源与版本核查

| GitHub 项目 | 查阅用途 | 2026-12-11 HEAD |
| --- | --- | --- |
| [primer/css](https://github.com/primer/css) | 语义配色、链接、基础交互状态 | HEAD `8ff8a88305f784ecefb1e2763950f4c1d4aea29d` |
| [alibaba-fusion/next](https://github.com/alibaba-fusion/next) | 中后台表格、表单、弹层和组件组合 | HEAD `d5582ba6e5a70978bd5b90cb77d9420a333df788` |
| [ant-design/ant-design](https://github.com/ant-design/ant-design) | 信息分组、表单反馈和控制台密度 | HEAD `e97833b363ec86a77ec842f33702a3f7c1826188` |

在仓库根目录运行 `npm --prefix web run design:sources -- --list` 查看索引，移除 `--list` 可核对 GitHub 版本信号。新参考同样写在这里，注明实际看过的页面、日期、采纳点，以及关联的组件。版本检查和浏览器验收分别记录。

### 界面验收

按运行时路由覆盖两站的页面模板及子视图。按真实权限分别进入访客、成员、管理员和站主可见入口。带 ID 的路由选取至少一条可访问的真实记录，原生应用核对启动、跳转、框架边界和返回。第三方应用内部按其自身规范维护。

| 入口 | 需要遍历 |
| --- | --- |
| 社区与媒体 | 社区排序、成员查询、个人主页、动态直达与弹窗、图集、视频、发布弹窗和不存在页 |
| 商店、账户与关系 | 礼物、纪念品；钱包、收藏、记录、关系、账号安全；会话、好友、关注、粉丝、站内邮件 |
| 领域、应用及站务 | 全部已启用领域导航、应用目录及其分类、工具和原生工作台；来源三个子视图；站点管理两个子视图及领域管理入口 |
| 登录与授权 | 主站登录、注册链接、账号接续、授权缺参和站主独立登录；用既有帐号验证两站接续 |
| Server Console | 总览、项目、AI 用量、模型与运行、路由规则、智能体、网络、存储、诊断；抽查各视图的筛选、折叠与弹层 |

- 社区保留一套内容流。桌面首屏同时显示多张真实内容卡，窄屏测试两列及页面宽度。取方图、竖图、横图和视频核对。
- 缩略图等高且按比例容纳。检查加载、失败占位、视频封面、图集详情和返回列表。
- 在桌面和窄屏打开商店、账户设置、消息与联系人、管理员视图、应用和来源页。检查主操作、普通链接、键盘焦点、弹窗、空状态和减少动态效果。
- 采用的新做法写回当前 CSS、组件或设计规范，保留一处实现。

---

## Review Triggers

Revisit this basis document whenever:
1. `node web/scripts/check-design-sources.mjs` reports substantive upstream design-system shifts;
2. A new candidate theme or first-party shell introduces interaction patterns requiring fresh browser benchmarks.
