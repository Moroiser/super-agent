import {projectLabels,buildResumeCommand} from './instance.js';
import {$,a,b,i,e,get,api,data,time,ext,topics,notify,popup,hotUrl,blank,canonicalAppLabel} from './kit.js';

const url='folio/status',status=()=>get(url);
const gb=n=>Number.isFinite(n)?(n/1073741824).toFixed(1)+' GiB':'—';
const pct=n=>Number.isFinite(n)?n.toFixed(1)+'%':'采样中';
const samples=[];
export function clearSamples(){samples.length=0;selection=null}

const stateLabel={active:'进行中',paused:'已暂停 · 待接手',done:'已完成'};
const stateCls={active:'badgeOk',paused:'badgeWarn',done:'badgeMuted'};
const projectName=id=>projectLabels[id]||id||'未分类';

function renderHandoffCard(x){
 const st=stateLabel[x.state]||x.state||'未知';
 const cls=stateCls[x.state]||'badgeMuted';
 const proj=projectName(x.project);
 const resumeCmd=buildResumeCommand(x,proj);
 return `<article class="uxCard">
  <div class="uxCardHead">
   <div class="uxCardTitleRow">
    <span class="uxBadge ${cls}">${e(st)}</span>
    <h3>${e(x.scope||x.id)}</h3>
   </div>
   <span class="uxMetaStamp">${e(proj)}${x.revision!=null?' · 修订 '+e(x.revision):''} · ${time(x.updated_at)}</span>
  </div>
  ${x.next?`<div class="uxNextBox"><strong>下一步接续指引：</strong>${e(x.next)}</div>`:''}
  ${x.note?`<p class="uxCardNote">${e(x.note)}</p>`:''}
  <div class="uxCardFoot">
   <code>${e(x.id)}${x.commit?' · '+e(String(x.commit).slice(0,7)):''}</code>
   <button type="button" class="uxCopyBtn" data-op="copy-text/${encodeURIComponent(resumeCmd)}">复制接续指令</button>
  </div>
 </article>`;
}

export async function server(tasks=false,embedded=false){
 const t=await status();
 if(!t?.host)throw Error('服务器数据未就绪');
 if(tasks){
  const c=t.continuity;
  if(!c?.available)throw Error('未取得工作交接记录');
  const open=c.open||[],done=c.recent_done||[];
  return `<section class="manager uxPage">
   <div class="uxHero compactHero">
    <div>
     ${embedded?'':'<h1>多入口接续</h1>'}
     <p class="uxPurpose">跨设备与多 AI 入口统一任务状态机，点「复制接续指令」即可零失忆接手。</p>
    </div>
    ${b('open-panel/handoff',i('RefreshCw',14)+' 刷新','accessRefreshBtn')}
   </div>
   <h2>进行中 / 待接手（${open.length}）</h2>
   ${open.length?`<div class="uxCardList">${open.map(renderHandoffCard).join('')}</div>`:'<div class="dockEmpty">当前没有挂起的交接任务，所有工作均已闭环。</div>'}
   <h2>最近已完成（${done.length}）</h2>
   ${done.length?`<div class="uxCardList">${done.map(renderHandoffCard).join('')}</div>`:'<div class="dockEmpty">暂无近期完成记录。</div>'}
  </section>`;
 }

 const h=t.host,system=t.system||{},services=system.services||[];
 const stats=[
  ['CPU 负载',h.cpu_usage_percent,h.cpu_count+' 核心'],
  ['物理内存',h.memory_used_percent,gb(h.memory_used_bytes)+' / '+gb(h.memory_total_bytes)],
  ['交换空间',h.swap_used_percent,'剩余 '+gb(h.swap_free_bytes)],
  ['系统盘',h.disk?.used_percent,'可用 '+gb(h.disk?.free_bytes)]
 ];
 if(t.generated_at!==samples[0]?.at){samples.unshift({at:t.generated_at,values:stats.map(x=>pct(x[1]))});samples.splice(48)}
 const failure=x=>x.active_state!=='active'&&x.active_state!=='running';
 const badSvcs=services.filter(failure),okSvcs=services.filter(x=>!failure(x));
 const days=Math.floor((h.uptime_seconds||0)/86400);

 return `<section class="manager srv uxPage">
  <div class="uxHero">
   <div>
    <h1>主机与服务总览</h1>
    <p class="uxPurpose">实时只读遥测视图：仅展示当前宿主机 CPU、内存、磁盘、托管服务与定时任务健康度。</p>
   </div>
   ${b('retry','刷新','overlaySubBtn')}
  </div>
  <div class="uxMetaBar">
   <span class="uxBadge ${badSvcs.length?'badgeWarn':'badgeOk'}">${badSvcs.length?`${badSvcs.length} 项需关注`:`全部 ${okSvcs.length} 项正常`}</span>
   <span>${e(h.hostname)} · ${e(h.platform)} · 连续运行 ${days} 天 · 更新于 ${time(t.generated_at)}（北京时间）</span>
  </div>
  <div class="vitals">${stats.map(([k,v,desc])=>`<div class="vitalCard"><small>${k}</small><strong>${pct(v)}</strong><meter min="0" max="100" value="${Number(v)||0}"></meter><small>${e(desc)}</small></div>`).join('')}</div>

  ${badSvcs.length?`<h2>需关注服务（${badSvcs.length}）</h2><div class="svcList">${badSvcs.map(x=>`<div class="svc svcWarn"><span>${e(x.label||x.id)}</span><span>${gb(x.memory_bytes)}</span><b class="warn">${e(x.sub_state||x.active_state||'异常')}</b></div>`).join('')}</div>`:''}
  <h2>运行中服务（${okSvcs.length}）</h2>
  <div class="svcList">${okSvcs.map(x=>`<div class="svc"><span>${e(x.label||x.id)}</span><span>${gb(x.memory_bytes)}</span><b>运行中</b></div>`).join('')}</div>
  <details id="samples" class="uxDetails"><summary>定时任务（${(system.timers||[]).length}）与本次会话采样（${samples.length}）</summary>
   <div class="svcList">${(system.timers||[]).map(x=>`<div class="svc"><span>${e(x.label||x.id)}</span><span>定时任务</span><b>${e(x.active_state||x.state||'—')}</b></div>`).join('')}</div>
  </details>
 </section>`;
}

export async function refreshServer(){
 const target=$('.srv');if(!target)return;
 try{const html=await server();if(target.isConnected){const show=$('#samples')?.open;target.outerHTML=html;if(show)$('#samples').open=true}}
 catch(err){if(target.isConnected){target.innerHTML=blank(err.message,b('retry','重试','solid'));samples.length=0}}
}

const base=id=>'admin/hot-control/'+id;
let selection;

export async function flywheel(id='nuclear'){
 if(!data.cat.fields.includes(id))throw Error('该领域已暂停或未配置');
 const [detail,remote]=await Promise.all([get(base(id)),get(base(id)+'/remote').catch(()=>null)]);
 const rows=detail.rows||[],totals=remote?.totals;
 const states=[['ready','待人工准入'],['failed','验证未通过'],['candidate','新发现候选'],['synced','已同步至 HOT']];
 return `<section class="manager fly uxPage">
  <div class="uxHero">
   <div>
    <h1>${e(topics[id]||id)} · 信源精选飞轮</h1>
    <p class="uxPurpose">管理该领域 AIHOT 情报站的候选信息源：先预览抓取样本确认质量，人工点击「准入」后才会写入正式 HOT 站，杜绝低质信源污染情报流。</p>
   </div>
   ${b('retry','刷新','overlaySubBtn')}
  </div>
  <div class="uxSteps">
   <div class="uxStep"><span>1</span><div><strong>发现候选源</strong><small>汇总新发现的机构官网、RSS 或行业频道</small></div></div>
   <div class="uxStep"><span>2</span><div><strong>无痕预览验质</strong><small>试抓最新条目核查相关性，预览绝不入库</small></div></div>
   <div class="uxStep"><span>3</span><div><strong>人工确认准入</strong><small>确认后同步到正式 AIHOT 站点持续追踪</small></div></div>
  </div>

  <div class="uxMetaBar">
   <span>${totals?`线上启用信源 ${totals.enabled} / ${totals.total} · 异常 ${totals.failing} · 降级 ${totals.degraded}`:'原生站点统计暂不可用'}</span>
  </div>
  ${states.map(([state,label])=>{
   const items=rows.filter(x=>x.status===state);
   return `<details class="uxDetails" ${state==='ready'?'open':''}><summary>${label}（${items.length}）</summary>
    ${items.length?items.map(x=>`<article class="cand uxCard">
     <div class="uxCardHead">
      <strong>${e(x.payload?.name||'未命名信源')}</strong>
      <span class="uxMetaStamp">#${e(x.id)} · ${e(x.payload?.kind||'feed')} · 样本 ${x.preview?.count??'—'} 条</span>
     </div>
     ${(x.suppressionReason||x.adapterReason||x.lastError)?`<p class="uxCardNote">${e(x.suppressionReason||x.adapterReason||x.lastError)}</p>`:''}
     <div class="uxCardFoot">
      <small>证据 ${x.provenance?.length||0} 条</small>
      <div>${x.suppressed||state==='synced'?'':b('preview/'+id+'/'+x.id,'预览样本','overlaySubBtn')+(state==='ready'&&!x.needsAdapter?' '+b('sync/'+id+'/'+x.id,'确认准入','overlayHotBtn'):'')}</div>
     </div>
    </article>`).join(''):'<div class="dockEmpty">本分组暂无记录</div>'}
   </details>`;
  }).join('')}
 </section>`;
}

export async function deskAction(cmd,id,n,render){
 if(!data.user?.isAdmin||!data.cat.fields.includes(id))throw Error('需要当前领域管理权限');
 if(cmd==='admin'){
  const r=await api(base(id)+'/session','POST',{});
  if(r.data?.path!==hotUrl(id)+'admin')throw Error('原生后台地址与登记不符');
  location.assign(r.data.path);return;
 }
 if(!/^\d+$/.test(n))throw Error('候选编号无效');
 const row=(await get(base(id))).rows.find(x=>String(x.id)===n);
 if(!row||row.suppressed||row.status==='synced')throw Error('候选已变化，请刷新');
 const stamp=JSON.stringify([id,n,row.status,row.updatedAt,row.preview,row.payload]);
 if(cmd==='sync'){
  selection=stamp;
  popup('确认加入 '+topics[id]+' HOT',`<p class="muted">${e(row.payload.name)} · 已预览 ${e(row.preview?.count)} 条样本</p><p>确认后将在原生后台新增该信源，后续自动采集可能消耗少量模型额度。</p><div class="dangerActions">${b('close','取消','overlaySubBtn')}${b('confirm/'+id+'/'+n,'确认准入','overlayHotBtn')}</div>`,'modal-sm');
  return;
 }
 if(cmd==='confirm'&&(selection!==stamp||row.status!=='ready'||row.needsAdapter))throw Error('候选已变化，请重新预览');
 selection=null;
 const op=cmd==='confirm'?'sync':'preview';
 const r=await api(base(id)+'/candidates/'+n+'/'+op,'POST',{});
 const after=(await get(base(id))).rows.find(x=>String(x.id)===n);
 if(!after||r.data?.status!==after.status||(op==='sync'&&after.status!=='synced'))throw Error('未确认写入结果，请刷新核对');
 await render(true);notify(op==='sync'?'已准入，记录已回读':'预览返回 '+(after.preview?.count||0)+' 条');
}

let lease,interval;
export function stopNative(){
 clearInterval(interval);
 if(lease){api('native/'+lease+'/leave','POST',{}).catch(()=>{});lease=null}
}

export async function openNative(id){
 const project=data.cat.apps.find(x=>x.id===id&&x.protected);
 if(!project)throw Error('未登记的应用');
 const path='native/'+id;
 const session=await api(path+'/session','POST',{});
 if(data.active!==path)return '';
 if(!session.path?.startsWith('/')||new URL(session.path,location.origin).origin!==location.origin)throw Error('原生地址不可用');
 stopNative();lease=id;
 interval=setInterval(async()=>{try{await api(path+'/heartbeat','POST',{})}catch{stopNative();const frame=$('.nativeView');if(frame)frame.outerHTML=blank('会话中断',b('retry','重新连接','solid'))}},45000);
 return `<iframe class="nativeView" title="${e(project.name)}" src="${e(session.path)}"></iframe>`;
}


export async function accessApproval(embedded=true){
 const res=await get('admin/access/overview');
 const {catalog=[],users=[],requests=[],grants=[]}=res||{};
 const pending=requests.filter(r=>r.status==='pending');
 const history=requests.filter(r=>r.status!=='pending').slice(0,20);
 const grantMap=new Map(grants.map(g=>[`${g.account_key}:${g.app_id}`,g.status]));
 const adminCount=users.filter(u=>u.role==='admin').length;
 const familyCount=users.filter(u=>u.is_family).length;
 const memberCount=users.filter(u=>u.role!=='admin'&&!u.is_family).length;
 const stLabel={pending:'待审批',approved:'已批准',rejected:'已驳回'};
 const stCls={pending:'badgeWarn',approved:'badgeOk',rejected:'badgeMuted'};
 const selfId=Number(data.user?.id||0);
 const memberCards=users.map(u=>{
  const isAdm=u.role==='admin';
  const isSelf=Number(u.id)===selfId;
  const roleKey=isAdm?'admin':u.is_family?'family':'member';
  const roleBadge=isAdm
   ? '<span class="roleBadge roleAdmin">管理员</span>'
   : u.is_family
     ? '<span class="roleBadge roleFamily">家人</span>'
     : '<span class="roleBadge roleMember">成员</span>';
  const chips=catalog.map(app=>{
   const shortLabel=canonicalAppLabel(app.label);
   if(isAdm){
    return `<button type="button" class="permChip isGranted isAdminLocked" disabled aria-pressed="true" title="管理员默认已开通「${e(shortLabel)}」（不可撤销）"><span class="permMark" aria-hidden="true">✓</span><span class="permLabel">${e(shortLabel)}</span><span class="permLockPip" aria-hidden="true">🔒</span></button>`;
   }
   const st=grantMap.get(`${u.account_key}:${app.id}`);
   const viaFamily=!st&&Boolean(app.familyDefault&&u.is_family);
   const granted=st?st==='approved':viaFamily;
   const next=granted?'revoked':'approved';
   const tip=granted
    ? (viaFamily?`家人默认已授权「${shortLabel}」· 点击显式撤销`:`已授权「${shortLabel}」· 点击撤销`)
    : `未授权「${shortLabel}」· 点击立即授予`;
   return `<button type="button" class="permChip ${granted?'isGranted':'isNone'}" aria-pressed="${granted}" data-op="access-grant/${encodeURIComponent(u.account_key)}/${app.id}/${next}" data-app-label="${e(shortLabel)}" title="${e(tip)}"><span class="permMark" aria-hidden="true">${granted?'✓':'+'}</span><span class="permLabel">${e(shortLabel)}</span></button>`;
  }).join('');
  const loginName=u.login_name||u.username;
  const searchKey=`${u.username||''} ${loginName||''} ${u.account_key||''}`.toLowerCase();
  const familyToggleHtml=u.id
   ? (u.is_family
      ? `<button type="button" class="accessRoleToggle isRevokeFamily" data-op="access-family/${u.id}/0" title="移出家人身份">取消家人</button>`
      : `<button type="button" class="accessRoleToggle isGrantFamily" data-op="access-family/${u.id}/1" title="标记为家人（默认可访问家庭模块）">设为家人</button>`)
   : '';
  const roleToggleHtml=!isSelf&&u.id
   ? (isAdm
      ? `<button type="button" class="accessRoleToggle isRevokeAdmin" data-op="access-role/${u.id}/user" title="取消管理员身份">取消管理员</button>`
      : `<button type="button" class="accessRoleToggle isGrantAdmin" data-op="access-role/${u.id}/admin" title="设为全站管理员">设为管理员</button>`)
   : (isSelf?'<span class="accessSelfNote">当前登录</span>':'');
  const familyBadge=isAdm&&u.is_family?'<span class="roleBadge roleFamily">家人</span>':'';
  return `<article class="accessMemberCard" data-access-member data-role="${roleKey}" data-family="${u.is_family?1:0}" data-search="${e(searchKey)}">
   <div class="accessMemberHead">
    <div class="accessMemberId"><strong class="accessMemberName" title="${e(u.username)}">${e(u.username)}</strong>${roleBadge}${familyBadge}</div>
    <div class="accessHeadRight">${familyToggleHtml}${roleToggleHtml}<span class="accessLoginPill" title="全站通用账号">@${e(loginName)}</span></div>
   </div>
   <div class="accessMatrixRow">${chips}</div>
  </article>`;
 }).join('');
 return `<section class="accessConsole isCompactAccess">
  ${embedded?'':'<h1>账号与项目审批</h1>'}
  <div class="accessCompactTop">
   <div class="opMetricStrip" aria-label="成员与审批概览">
    <span class="opStatChip"><b>${users.length}</b> 全站成员</span>
    <span class="opStatChip${pending.length?' isAlertChip':''}"><i class="opDot ${pending.length?'isWarn':'isOk'}" aria-hidden="true"></i><b>${pending.length}</b> 待审批</span>
    <span class="opStatChip"><b>${adminCount}</b> 管理员</span>
    <span class="opStatChip"><b>${familyCount}</b> 家人</span>
   </div>
   ${b('open-panel/access',i('RefreshCw',13)+' 刷新','accessRefreshBtn')}
  </div>
  ${pending.length?`<div class="accessSectionHead"><h2>待审批申请 <span class="accessCountPill">${pending.length}</span></h2></div>
  <div class="accessMemberList">${pending.map(r=>`<article class="accessPendingCard">
   <div class="accessMemberHead">
    <div class="accessMemberId"><span class="uxBadge badgeWarn">待审批</span><strong class="accessMemberName">${e(r.username)} 申请开通「${e(canonicalAppLabel(r.app_label))}」</strong></div>
    <span class="accessLoginPill">@${e(r.login_name||r.username)} · ${time(r.created_at)}</span>
   </div>
   ${r.reason?`<p class="uxCardNote">申请说明：${e(r.reason)}</p>`:''}
   <div class="uxCardFoot">
    <code>#${e(r.id)} · ${e(r.app_id)}</code>
    <div class="accessReviewBtns">
     ${b('access-review/'+r.id+'/rejected','驳回','overlaySubBtn')}
     ${b('access-review/'+r.id+'/approved','批准开通','overlayHotBtn')}
    </div>
   </div>
  </article>`).join('')}</div>`:''}
  <div class="accessToolbar">
   <div class="accessFilters" role="tablist" aria-label="按成员角色筛选">
    <button type="button" class="accessFilterBtn isActive" data-access-filter="all" aria-selected="true">全部 (${users.length})</button>
    <button type="button" class="accessFilterBtn" data-access-filter="admin" aria-selected="false">管理员 (${adminCount})</button>
    <button type="button" class="accessFilterBtn" data-access-filter="family" aria-selected="false">家人 (${familyCount})</button>
    <button type="button" class="accessFilterBtn" data-access-filter="member" aria-selected="false">普通成员 (${memberCount})</button>
   </div>
   <input type="search" class="accessSearchInput" data-access-search aria-label="筛选成员" placeholder="按姓名或登录账号搜索…">
  </div>
  <div class="accessLegend" aria-label="权限状态图例">
   <span class="accessLegendNote">全站账号默认通用 · 以下卡片控制各项目访问授权</span>
   <span class="accessLegendItem"><span class="legendSwatch isGranted">✓ 已授权</span>点击撤销</span>
   <span class="accessLegendItem"><span class="legendSwatch isNone">+ 未授权</span>点击授予</span>
   <span class="accessLegendItem"><span class="legendSwatch isGranted isAdminSwatch">✓ 管理员锁定<i class="miniLock">🔒</i></span>默认开通不可撤销</span>
  </div>
  <div class="accessMemberList" data-access-list>${memberCards}</div>
  <p class="accessPendingEmpty" data-access-empty hidden>没有匹配的成员，请更换搜索词或筛选角色。</p>
  ${history.length?`<details class="uxDetails"><summary>近期审批记录（${history.length}）</summary><div class="uxCardList" style="margin-top:10px;">${history.map(r=>`<div class="svc"><span>${e(r.username)} · ${e(canonicalAppLabel(r.app_label))}</span><span class="uxBadge ${stCls[r.status]||'badgeMuted'}">${stLabel[r.status]||r.status}</span></div>`).join('')}</div></details>`:''}
 </section>`;
}

const isPortraitShot=sh=>Boolean(sh&&(sh.viewport==='mobile'||(Number(sh.height)>Number(sh.width))));

export async function chronicleView(preloaded){
 const ledger=preloaded||await get('folio/milestones');
 const items=Array.isArray(ledger?.milestones)?ledger.milestones:[];
 if(!items.length){
  return `<section class="chronicleShell"><p class="chronicleEmpty">尚未收录发展历程记录。</p></section>`;
 }
 const ordered=[...items].reverse();
 const rows=ordered.map((m,idx)=>{
  const era=m.era_date||(m.captured_at?m.captured_at.slice(0,7).replace('-','.'):'');
  const shots=Array.isArray(m.shots)?m.shots:[];
  const primary=shots[0];
  const points=(m.highlights||[]).slice(0,3).map(h=>`<li>${e(h)}</li>`).join('');
  const tabs=shots.length>1
   ? `<div class="chronShotTabs" role="tablist">${shots.map((sh,sIdx)=>`<button type="button" class="chronShotTab${sIdx===0?' isActive':''}" data-chron-tab data-m="${idx}" data-s="${sIdx}">${e(sh.short_label||sh.label)}</button>`).join('')}</div>`
   : '';
  const media=primary
   ? `<div class="chronMedia">
       <button type="button" class="chronFrame${isPortraitShot(primary)?' isPortrait':''}" data-chron-open data-m="${idx}" data-s="0" aria-label="查看 ${e(m.title)}">
        <img data-chron-img data-mid="${e(m.id)}" data-file="${e(primary.file)}" alt="${e(m.title)}">
        <span class="chronFrameHint">点击查看大图 / 进入操作 ↗</span>
       </button>
       ${tabs}
      </div>`
   : '';
  return `<li class="chronEntry">
   <div class="chronAxis" aria-hidden="true"><span class="chronNode"></span></div>
   <article class="chronRow">
    <div class="chronCopy">
     <div class="chronEra">${era?`<time>${e(era)}</time>`:''}<span class="chronVer">${e(m.version||'')}</span></div>
     <h2>${e(m.title||'')}</h2>
     <p class="chronSummary">${e(m.summary||'')}</p>
     ${points?`<ul class="chronPoints">${points}</ul>`:''}
    </div>
    ${media}
   </article>
  </li>`;
 }).join('');
 return `<section class="chronicleShell">
  <div class="chronTopBar">
   <p class="chronLead">记录项目自创立以来的关键阶段与架构演进。</p>
   <button type="button" class="accessRefreshBtn" data-chron-export>导出简报 (.md)</button>
  </div>
  <ol class="chronSpine">${rows}</ol>
  <div class="chronLightbox" data-chron-lb hidden>
   <div class="chronLbHead">
    <strong data-chron-lb-title></strong>
    <div class="chronLbTools">
     <a class="opBtnPrimary" data-chron-lb-open href="#" target="_blank" rel="noopener noreferrer" hidden>进入实景操作 ↗</a>
     <button type="button" class="opBtnGhost" data-chron-lb-close>返回历程</button>
    </div>
   </div>
   <div class="chronLbStage"><img data-chron-lb-img alt=""></div>
   <p class="chronLbCap" data-chron-lb-cap></p>
  </div>
 </section>`;
}

export function mountChronicle(root,ledger){
 const items=Array.isArray(ledger?.milestones)?[...ledger.milestones].reverse():[];
 const blobCache=new Map();
 const loadShot=async(mid,file)=>{
  const key=`${mid}/${file}`;
  if(blobCache.has(key))return blobCache.get(key);
  const headers=data.token?{Authorization:'Bearer '+data.token}:{};
  const res=await fetch(`/api/v2/folio/milestones/${encodeURIComponent(mid)}/${encodeURIComponent(file)}`,{headers,cache:'force-cache'});
  if(!res.ok)return '';
  const url=URL.createObjectURL(await res.blob());
  blobCache.set(key,url);
  return url;
 };
 root.querySelectorAll('img[data-chron-img]').forEach(async img=>{
  const u=await loadShot(img.dataset.mid,img.dataset.file);
  if(u&&img.isConnected)img.src=u;
 });
 root.querySelectorAll('[data-chron-tab]').forEach(btn=>{
  btn.addEventListener('click',async()=>{
   const m=items[Number(btn.dataset.m)];
   const sh=m?.shots?.[Number(btn.dataset.s)];
   if(!m||!sh)return;
   const entry=btn.closest('.chronEntry');
   entry.querySelectorAll('[data-chron-tab]').forEach(x=>x.classList.toggle('isActive',x===btn));
   const frame=entry.querySelector('[data-chron-open]');
   const img=frame?.querySelector('img');
   if(frame){frame.dataset.s=btn.dataset.s;frame.classList.toggle('isPortrait',isPortraitShot(sh));}
   const u=await loadShot(m.id,sh.file);
   if(u&&img)img.src=u;
  });
 });
 const lb=root.querySelector('[data-chron-lb]');
 const spine=root.querySelector('.chronSpine');
 const topBar=root.querySelector('.chronTopBar');
 root.querySelectorAll('[data-chron-open]').forEach(frame=>{
  frame.addEventListener('click',async()=>{
   const m=items[Number(frame.dataset.m)];
   const sh=m?.shots?.[Number(frame.dataset.s||0)];
   if(!m||!sh||!lb)return;
   root.querySelector('[data-chron-lb-title]').textContent=`${m.version} · ${m.title}`;
   root.querySelector('[data-chron-lb-cap]').textContent=sh.label||'';
   const openA=root.querySelector('[data-chron-lb-open]');
   if(sh.source&&/^https:\/\//.test(sh.source)){openA.href=sh.source;openA.hidden=false;}else{openA.hidden=true;}
   const lbStage=root.querySelector('.chronLbStage');
   if(lbStage)lbStage.classList.toggle('isPortrait',isPortraitShot(sh));
   const u=await loadShot(m.id,sh.file);
   if(u)root.querySelector('[data-chron-lb-img]').src=u;
   spine.hidden=true;topBar.hidden=true;lb.hidden=false;
   root.scrollTop=0;
  });
 });
 root.querySelector('[data-chron-lb-close]')?.addEventListener('click',()=>{
  lb.hidden=true;spine.hidden=false;topBar.hidden=false;
 });
 root.querySelector('[data-chron-export]')?.addEventListener('click',()=>{
  const lines=['# Super Agent 发展历程',''];
  for(const m of [...items].reverse()){
   const era=m.era_date||'';
   lines.push(`## ${era?era+' · ':''}${m.version} — ${m.title}`,'',m.summary||'');
   if(m.highlights?.length){lines.push('');for(const h of m.highlights)lines.push(`- ${h}`);}
   lines.push('');
  }
  const blob=new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=`super-agent-chronicle-${new Date().toISOString().slice(0,10)}.md`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1500);
 });
 return ()=>{for(const u of blobCache.values())URL.revokeObjectURL(u);blobCache.clear();};
}
