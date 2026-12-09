// 信源字段标准：每个字段只回答一个问题，禁止一个概念存在多套分级。
//
//   authorityLevel      这个信源本身有多权威、可信？（全站唯一的权威度体系）
//   priority            这个 source 应该多快被发现、多频繁轮询？（纯调度属性）
//   acquisitionType     用什么技术方式获取？（不是等级）
//   verificationStatus  这个 source 在生命周期中处于什么状态？（状态，不是等级）
//   healthScore         它现在还能不能正常抓？（动态数值，不是等级）
//   classificationConfidence  自动分类器对 taxonomy 判断有多确定？（0-1）
//   importanceScore     "这件事情有多重要"（文章级，来自评分维度）
//   provenance          canonicalSource / discoveredVia / originalUrl / canonicalUrl
//
// 时效不设等级：只用 timestamp + lag 指标（P50/P95/P99）评价。
//
// 关键边界（这三句话是整个后台的逻辑前提）：
//   权威度决定「我多信它」；
//   优先级决定「我多快去看它」；
//   健康度决定「它现在还能不能正常抓」。
// 三者互不推导：最高权威但一年更新一次的静态标准页不必是 P0；P0 也不等于更可信。

const freeze = (list) => Object.freeze(list.map((item) => Object.freeze(item)));

// ---------------------------------------------------------------------------
// 1. Authority Level —— 全站唯一权威度体系
//
// 沿用项目原有的 7 级资讯权威度（迁移 v5 定义），数值与语义都不重新发明：
// 数值越小越权威，5 为最高。这里只是补上稳定的显示标签，替换掉此前
// 「T0/T1/T1.2/T1.5/T1.8/T2/T3」与「T1/T1.5/T2 三档」两套互相冲突的写法。
// ---------------------------------------------------------------------------

export const AUTHORITY_LEVELS = freeze([
  { value: 5, id: "L1", label: "L1 国际组织与国家部委", description: "IAEA、国家原子能机构、国家核安全局等直接责任机构。" },
  { value: 10, id: "L2", label: "L2 行业一级单位", description: "核工业集团、核学会等国家级行业主体。" },
  { value: 12, id: "L3", label: "L3 地方监管与科研机构", description: "省级监管、科研院所与高校研究机构。" },
  { value: 15, id: "L4", label: "L4 权威专业媒体", description: "持续报道核行业的专业媒体。" },
  { value: 18, id: "L5", label: "L5 学术出版", description: "期刊、预印本与学术数据库。" },
  { value: 20, id: "L6", label: "L6 综合企业官网与媒体", description: "企业官网、综合媒体的核相关栏目。" },
  { value: 25, id: "L7", label: "L7 非正式来源", description: "社交平台与个人发布，仅作补充。" },
]);

export const AUTHORITY_VALUES = Object.freeze(AUTHORITY_LEVELS.map((item) => item.value));
export const DEFAULT_AUTHORITY_LEVEL = 20;

const authorityByValue = new Map(AUTHORITY_LEVELS.map((item) => [item.value, item]));
export const authorityByValueOf = (value) =>
  authorityByValue.get(Number(value)) || authorityByValue.get(DEFAULT_AUTHORITY_LEVEL);
export const authorityLabel = (value) => authorityByValueOf(value).label;

// ---------------------------------------------------------------------------
// 2. Priority —— 纯运行调度属性，与权威度无等价关系
//
// baseIntervalMinutes 只是初始建议值，不是死值：实际 nextPollAt 由
// Adaptive Polling 按「历史更新频率 + 最近更新时间 + 连续无更新次数」动态调整，
// 并叠加 jitter 避免整点齐发。robots、响应头与官方访问规则优先于这里的建议。
// ---------------------------------------------------------------------------

export const PRIORITIES = freeze([
  { id: "P0", label: "P0 最强时效", baseIntervalMinutes: 3, maxIntervalMinutes: 30, description: "机器接口、RSS 与强时效官方源。" },
  { id: "P1", label: "P1 高价值", baseIntervalMinutes: 10, maxIntervalMinutes: 90, description: "监管机构、高价值科研院所与核企。" },
  { id: "P2", label: "P2 常规", baseIntervalMinutes: 20, maxIntervalMinutes: 180, description: "行业协会与高价值高校。" },
  { id: "P3", label: "P3 低频", baseIntervalMinutes: 60, maxIntervalMinutes: 480, description: "普通高校、招聘与学术栏目。" },
  { id: "P4", label: "P4 最低频", baseIntervalMinutes: 360, maxIntervalMinutes: 1440, description: "低频出版物与历史资料。" },
]);

export const PRIORITY_IDS = Object.freeze(PRIORITIES.map((item) => item.id));
export const DEFAULT_PRIORITY = "P3";

const priorityById = new Map(PRIORITIES.map((item) => [item.id, item]));
export const priorityByIdOf = (id) => priorityById.get(String(id)) || priorityById.get(DEFAULT_PRIORITY);
export const priorityLabel = (id) => priorityByIdOf(id).label;

// ---------------------------------------------------------------------------
// 3. Acquisition Type —— 抓取技术，不是等级
//
// 禁止把「API/RSS = 更可信」「公众号 = 更不可信」写进采集类型。
// 采集方式只决定用哪个 adapter 与解析器；权威度由 authorityLevel 单独回答。
// ---------------------------------------------------------------------------

export const ACQUISITION_TYPES = freeze([
  { id: "api", label: "JSON API", adapter: "json_api", priorityHint: "P0", operational: true },
  { id: "rss_atom", label: "RSS / Atom", adapter: "rss_atom", priorityHint: "P0", operational: true },
  { id: "html", label: "网页列表", adapter: "html_list", priorityHint: "P2", operational: true },
  { id: "sitemap", label: "Sitemap", adapter: "sitemap", priorityHint: "P3", operational: false },
  { id: "wechat_article", label: "微信公众号文章", adapter: "wechat_article", priorityHint: "P3", operational: false },
  { id: "browser_fallback", label: "浏览器兜底", adapter: "browser_fallback", priorityHint: "P4", operational: false },
  { id: "manual_submission", label: "人工提交", adapter: "manual_submission", priorityHint: "P4", operational: false },
]);

export const ACQUISITION_TYPE_IDS = Object.freeze(ACQUISITION_TYPES.map((item) => item.id));
export const OPERATIONAL_ACQUISITION_TYPE_IDS = Object.freeze(
  ACQUISITION_TYPES.filter((item) => item.operational).map((item) => item.id),
);
export const isOperationalAcquisition = (id) =>
  OPERATIONAL_ACQUISITION_TYPE_IDS.includes(String(id));
export const DEFAULT_ACQUISITION_TYPE = "html";

const acquisitionById = new Map(ACQUISITION_TYPES.map((item) => [item.id, item]));
export const acquisitionByIdOf = (id) =>
  acquisitionById.get(String(id)) || acquisitionById.get(DEFAULT_ACQUISITION_TYPE);
export const acquisitionLabel = (id) => acquisitionByIdOf(id).label;

// 结构化订阅/接口自带条目时间；网页列表常常只有日期甚至没有日期。
// 这是解析能力差异，用来决定「缺日期时能否直接进公开流」，与权威度无关。
export const STRUCTURED_ACQUISITION_TYPES = Object.freeze(["api", "rss_atom"]);
export const isStructuredAcquisition = (id) =>
  STRUCTURED_ACQUISITION_TYPES.includes(String(id));

// ---------------------------------------------------------------------------
// 4. Verification Status —— 来源生命周期状态，不是权威等级
// ---------------------------------------------------------------------------

export const VERIFICATION_STATUSES = freeze([
  { id: "candidate", label: "候选", description: "自动发现或人工提交，尚未通过结构验证。" },
  { id: "verified", label: "已验证", description: "结构与内容已人工/自动确认，尚未进入常规调度。" },
  { id: "active", label: "运行中", description: "正常参与调度与采集。" },
  { id: "degraded", label: "降级", description: "连续失败或长期无更新，仍在重试但需关注。" },
  { id: "disabled", label: "已停用", description: "不再调度，保留历史记录。" },
]);

export const VERIFICATION_STATUS_IDS = Object.freeze(
  VERIFICATION_STATUSES.map((item) => item.id),
);
export const DEFAULT_VERIFICATION_STATUS = "active";

const statusById = new Map(VERIFICATION_STATUSES.map((item) => [item.id, item]));
export const verificationStatusByIdOf = (id) =>
  statusById.get(String(id)) || statusById.get(DEFAULT_VERIFICATION_STATUS);
export const verificationStatusLabel = (id) => verificationStatusByIdOf(id).label;

// 参与调度的状态：候选与停用不抓。
export const SCHEDULABLE_STATUSES = Object.freeze(["verified", "active", "degraded"]);
export const isSchedulable = (status) => SCHEDULABLE_STATUSES.includes(String(status));

// 健康度低于该值、或连续失败达到该次数时，判定为降级。
export const HEALTH_DEGRADED_THRESHOLD = 45;
export const HEALTH_CRITICAL_THRESHOLD = 20;
export const FAILURE_DEGRADE_THRESHOLD = 3;

// ---------------------------------------------------------------------------
// 5. Health Score / Classification Confidence —— 数值，不是等级
// ---------------------------------------------------------------------------

export const HEALTH_SCORE_MIN = 0;
export const HEALTH_SCORE_MAX = 100;

// 分类置信度只描述「自动分类有多确定」，不得影响 source Authority。
// 各证据类型的初始取值，后续按误判率重新标定，而不是当成等级使用。
export const CONFIDENCE_BY_EVIDENCE = Object.freeze({
  rule: 0.85,
  model: 0.7,
  source: 0.4,
  legacy: 0.5,
  unknown: 0,
});

// ---------------------------------------------------------------------------
// 6. Provenance —— 谁说的，与从哪发现的，分开保存
//    canonicalSource 是文章的责任主体；discoveredVia 只是发现渠道。
//    发现渠道权威度低，不降低已找到的官方原始来源的 authority。
// ---------------------------------------------------------------------------

export const PROVENANCE_FIELDS = Object.freeze([
  "canonical_source_id",
  "discovered_via",
  "original_url",
  "canonical_url",
]);

// ---------------------------------------------------------------------------
// 7. 时效：只有 timestamp 与 lag，不设等级
// ---------------------------------------------------------------------------

export const FRESHNESS_TIMESTAMPS = Object.freeze([
  "published_at",
  "first_seen_at",
  "fetched_at",
  "indexed_at",
]);

export const LAG_METRICS = Object.freeze([
  {
    id: "discovery_lag",
    label: "发现延迟",
    description: "firstSeenAt − sourcePublishedAt，衡量我们多快看到这条资讯。",
  },
  {
    id: "pipeline_lag",
    label: "入库延迟",
    description: "indexedAt − firstSeenAt，衡量采集到入库的处理耗时。",
  },
]);

// ---------------------------------------------------------------------------
// 旧字段 → 新字段的迁移映射（保留历史值，不删除）
// ---------------------------------------------------------------------------

export const LEGACY_FIELD_MAP = Object.freeze({
  tier: { field: "authority_level", note: "同一套 7 级权威度的旧列名，迁移后双写保留。" },
  method: { field: "acquisition_type", note: "rss→rss_atom，web→html；旧列保留。" },
  enabled: { field: "verification_status", note: "1→active，0→disabled；旧列保留供回滚。" },
  interval_minutes: { field: "next_poll_at", note: "由 priority + Adaptive Polling 计算，旧列保留为基线。" },
  category: { field: null, note: "来源自有标签，不参与公开 taxonomy；保留但不再当作等级。" },
  published_at: { field: "published_at", note: "即 sourcePublishedAt。" },
  discovered_at: { field: "first_seen_at", note: "即 firstSeenAt；历史行三个时间戳同值。" },
})
