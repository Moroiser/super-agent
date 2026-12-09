// Cross-vertical organization/resource graph semantics.
// Keep display labels separate from stable IDs so future verticals can reuse the model.

export const ORGANIZATION_KINDS = Object.freeze({
  government: "政府部门",
  regulator: "监管机构",
  international: "国际组织",
  association: "行业协会",
  enterprise: "企业 / 集团",
  institute: "科研院所",
  university: "高校 / 院系",
  facility: "科研设施",
  "academic-api": "学术数据服务",
  legacy: "历史来源占位",
  unknown: "其它机构",
});

export const SOURCE_CHANNEL_ROLES = Object.freeze({
  homepage: "官网",
  news: "新闻资讯",
  notices: "通知公告",
  admissions: "招生培养",
  careers: "招聘就业",
  research: "科研成果",
  policy: "政策法规",
  data: "数据服务",
  events: "会议活动",
  academic: "学术检索",
  other: "其它入口",
});

export const ORGANIZATION_RELATION_TYPES = Object.freeze({
  parent_of: "上级 / 下属",
  operates: "运营 / 管理",
  affiliated_with: "隶属 / 挂靠",
  member_of: "成员关系",
  partner_with: "合作关系",
});

export function organizationKindLabel(value) {
  return ORGANIZATION_KINDS[value] || ORGANIZATION_KINDS.unknown;
}

export function sourceChannelRoleLabel(value) {
  return SOURCE_CHANNEL_ROLES[value] || SOURCE_CHANNEL_ROLES.other;
}

export function organizationRelationLabel(value) {
  return ORGANIZATION_RELATION_TYPES[value] || value || "组织关系";
}
