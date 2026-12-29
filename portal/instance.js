// Default de-identified instance configuration for the public Super Agent portal.
// Deployers override this file via SUPER_AGENT_INSTANCE_OVERLAY (instance-overlay/portal/instance.js).
export const consoleOrigin = '';

export function isTrustedSiblingOrigin(origin) {
 if (!origin) return false;
 if (origin === location.origin) return true;
 try {
  const cur = new URL(location.origin);
  const tgt = new URL(origin);
  if (tgt.protocol !== 'https:' || cur.protocol !== 'https:') return false;
  const parts = cur.hostname.split('.');
  if (parts.length < 2) return false;
  const apex = parts.slice(-2).join('.');
  return tgt.hostname === apex || tgt.hostname.endsWith('.' + apex);
 } catch {
  return false;
 }
}

export const topics = Object.freeze({
 example: '示例领域'
});

export function hotOriginFor() {
 return '';
}

export const domainDefs = [
 {
  id: 'example',
  title: '示例领域',
  icon: 'Compass',
  provider: 'aihot',
  capabilities: ['apps'],
  hot: '',
  defaultOn: true
 }
];

export const extraDomainAppIds = Object.freeze({});

export const launch = Object.freeze({});

export const moduleCatalog = [
 {
  id: 'domains',
  kind: 'domains',
  moduleClass: 'universal',
  icon: 'Compass',
  title: '领域情报',
  subtitle: '通用模块：支持不同领域接入各自的信息源与专业应用',
  defaultOn: true
 },
 {
  id: 'agent-hub',
  kind: 'plugins',
  moduleClass: 'universal',
  icon: 'Bot',
  title: '多入口智能体',
  subtitle: '通用模块：插件化智能体运行时与跨端工程交接（ANECA）',
  adminOnly: true,
  defaultOn: true,
  items: [
   {id: 'handoff', label: '多入口接续', desc: '跨设备与多 AI 入口的统一任务交接单（ANECA）', icon: 'Files', overlay: 'handoff', defaultOn: true}
  ]
 },
 {
  id: 'host-ops',
  kind: 'plugins',
  moduleClass: 'foundation',
  icon: 'Server',
  title: '中枢运维',
  subtitle: '基础模块（外层不可卸载，内部子模块可自由替换）：控制台、权限审批、运维工具各自解耦',
  adminOnly: true,
  defaultOn: true,
  items: [
   {id: 'server-console', label: '中枢控制台', desc: '主机总览、项目清单、AI 调用与诊断（首页悬浮直达）', icon: 'Monitor', overlay: 'console', defaultOn: true},
   {id: 'access-approval', label: '账号与项目审批', desc: '全站各站点与项目访问审批及成员授权矩阵', icon: 'ShieldCheck', overlay: 'access', defaultOn: true}
  ]
 }
];

export const bridge = Object.freeze({});
export const controllableUnits = Object.freeze([]);
export const moduleServiceMap = Object.freeze({});
export const serviceGroups = Object.freeze([]);
export const purposeMap = Object.freeze({});
export const projectLabels = Object.freeze({'super-agent': 'Super Agent'});
export const labelAliases = Object.freeze([]);

export function buildResumeCommand(x, proj) {
 return `请读取实时协作规则并接续任务 ${x.id}（${proj} / ${x.scope}）`;
}
