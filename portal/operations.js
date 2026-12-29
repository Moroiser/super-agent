import {a,b,e,i,get,data,time} from './kit.js'
import {consoleOrigin,launch as _launch,controllableUnits,moduleServiceMap as _moduleServiceMap,serviceGroups as groups,purposeMap} from './instance.js'
export const launch=_launch
// Visibility only. The native owner gate validates every target and state.
export const controllable=new Set(controllableUnits||[])
const outside=(url,title,cls='opBtnGhost')=>`<a class="${cls}" href="${e(url)}" referrerpolicy="no-referrer">${e(title)} ${i('ArrowUpRight',12)}</a>`
const consoleLink=(tab,label,cls='opBtnGhost')=>consoleOrigin?outside(consoleOrigin+'/?tab='+tab,label,cls):''
export const control=(id,label='启停服务')=>(consoleOrigin&&controllable.has(id))?outside(consoleOrigin+'/module-operations?module='+encodeURIComponent(id),label,'opBtnGhost'):''
export const isControllable=id=>controllable.has(id)
export const moduleServiceMap=_moduleServiceMap
export const size=(n,unitName)=>{
 if(Number.isFinite(n))return n>1073741824?(n/1073741824).toFixed(1)+' GiB':Math.round(n/1048576)+' MiB'
 return unitName&&!unitName.endsWith('.service')?'容器托管':'系统托管'
}
export const isSvcRunning=r=>Boolean(r&&['active','running'].includes(r.active_state))

export function serviceInlineChip(modId,svcMap){
 const svcId=moduleServiceMap[modId]
 if(!svcId)return ''
 if(svcId==='__static__')return `<span class="svcInlinePill isStatic" title="纯静态网页由 Nginx 直接托管，无常驻后台进程、零内存占用，无需启停">纯静态 · 零常驻进程</span>`
 const r=svcMap?.get(svcId)
 if(r){
  const running=isSvcRunning(r)
  const mem=Number.isFinite(r.memory_bytes)?` · ${size(r.memory_bytes,r.unit)}`:''
  return `<span class="svcInlinePill ${running?'isOk':'isWarn'}"><i aria-hidden="true"></i>${running?'运行中':'已停止'}${mem}</span>`
 }
 if(controllable.has(svcId))return `<span class="svcInlinePill isStatic">受控服务 · 按需启停</span>`
 return ''
}

export function serviceControlForModule(modId){
 const svcId=moduleServiceMap[modId]
 if(!svcId||svcId==='__static__')return ''
 return control(svcId,'启停服务')
}

function unit(r){
 const running=isSvcRunning(r)
 const desc=purposeMap[r.id]||''
 return `<article class="opRow" data-unit="${e(r.id)}">
  <div class="opRowMain">
   <div class="opRowTitle"><h3>${e(r.label)}</h3><code class="opUnitCode">${e(r.unit)}</code></div>
   ${desc?`<p class="opRowDesc">${e(desc)}</p>`:''}
  </div>
  <div class="opState">
   <span class="opStatusPill ${running?'isOk':'isWarn'}"><i aria-hidden="true"></i>${running?'运行中':e(r.active_state||'已停止')}</span>
   <span class="opMemMeta">${size(r.memory_bytes,r.unit)}</span>
  </div>
  <div class="opLinks">${control(r.id,'启停服务')}</div>
 </article>`
}
function rule(row){
 const values=Object.entries(row.fields||{}).map(([k,v])=>{
  const x=row.effective?.[k]
  return `<span class="opRuleTag">${e(v.label)} <b>${typeof x==='boolean'?(x?'启用':'停用'):e(x??'—')+e(v.unit)}</b></span>`
 })
 return `<article class="opRow opRuleRow">
  <div class="opRowMain">
   <div class="opRowTitle"><h3>${e(row.label)}</h3></div>
   <div class="opRuleTags">${values.join('')||`<span class="opRuleTag">${e(row.management)}</span>`}</div>
  </div>
  <div class="opLinks">${row.editable?consoleLink('lifecycle','调整策略','opBtnGhost'):'<span class="opMutedNote">原生管理</span>'}</div>
 </article>`
}

export function buildServiceMap(snapshot){
 const list=Array.isArray(snapshot?.system?.services)?snapshot.system.services:[]
 return new Map(list.map(r=>[r.id,r]))
}

export function summaryStripMarkup(snapshot){
 if(!Array.isArray(snapshot?.system?.services))return ''
 const services=snapshot.system.services
 const runningCount=services.filter(isSvcRunning).length
 const totalCount=services.length
 const allOk=runningCount===totalCount
 const sample=snapshot.system.generated_at
 const stale=!Number.isFinite(Date.parse(sample))||Math.abs(Date.now()-Date.parse(sample))>600000
 const backups=[snapshot.backup,snapshot.system.infra_backup]
 const backupsOk=backups.every(r=>r?.verification_status==='artifacts-readable')
 return `<div class="opMetricStrip" aria-label="系统运行摘要">
  <span class="opStatChip"><i class="opDot ${allOk?'isOk':'isWarn'}" aria-hidden="true"></i><b>${runningCount}/${totalCount}</b> 服务在线</span>
  <span class="opStatChip"><b>${controllable.size}</b> 项可启停</span>
  <span class="opStatChip"><i class="opDot ${backupsOk?'isOk':'isWarn'}" aria-hidden="true"></i>${backupsOk?'备份可读':'备份待查'}</span>
  <span class="opSampleTime">${stale?'历史 · ':''}${time(sample)}</span>
 </div>`
}

export function extraServicesMarkup(snapshot,excludeIds=new Set()){
 if(!Array.isArray(snapshot?.system?.services))return ''
 const remaining=new Map(snapshot.system.services.filter(r=>!excludeIds.has(r.id)).map(r=>[r.id,r]))
 const sections=groups.map(([title,keys])=>{
  const rows=keys.map(k=>remaining.get(k)).filter(Boolean)
  keys.forEach(k=>remaining.delete(k))
  return [title,rows]
 }).filter(([,rows])=>rows.length)
 if(remaining.size)sections.push(['系统守护与监控',[...remaining.values()]])
 return sections.map(([title,rows])=>`<section class="opGroupCard" data-group-name="${e(title)}">
  <div class="opGroupHead">
   <h2>${e(title)}</h2>
   <span class="opGroupCount">${rows.filter(isSvcRunning).length} / ${rows.length} 在线</span>
  </div>
  <div class="opGroupList">${rows.sort((x,y)=>Number(isSvcRunning(x))-Number(isSvcRunning(y))).map(unit).join('')}</div>
 </section>`).join('')
}

export function backupsMarkup(snapshot){
 if(!snapshot)return '<p class="opEmptyState">暂未取得备份状态快照。</p>'
 const backups=[['Super Agent 主站备份',snapshot.backup],['Morois 中枢备份',snapshot.system?.infra_backup]]
 const policyCount=(snapshot.lifecycle?.items||[]).length
 return `<section class="opGroupCard" data-group-name="备份">
  <div class="opGroupHead">
   <h2>每日备份校验</h2>
   <span class="opGroupCount">2 项核心备份</span>
  </div>
  <div class="opGroupList">${backups.map(([title,r])=>{
   const healthy=r?.verification_status==='artifacts-readable'
   const latest=r?.latest_verified_archive||r?.latest_archive
   return `<article class="opRow">
    <div class="opRowMain">
     <div class="opRowTitle"><h3>${e(title)}</h3></div>
     <p class="opRowDesc">${e(latest?.name||'尚无归档')} · 最近校验 ${time(r?.verified_at)}</p>
    </div>
    <div class="opState"><span class="opStatusPill ${healthy?'isOk':'isWarn'}"><i aria-hidden="true"></i>${healthy?'归档可读':'待核查'}</span></div>
    <div class="opLinks"></div>
   </article>`
  }).join('')}</div>
 </section>
 <section class="opGroupCard" data-group-name="策略">
  <div class="opGroupHead">
   <h2>存储与保留策略</h2>
   <span class="opGroupCount">${policyCount} 项</span>
  </div>
  <div class="opGroupList">${(snapshot.lifecycle?.items||[]).map(rule).join('')}</div>
 </section>`
}

export async function fetchStatusSnapshot(){
 return await get('folio/status')
}

export async function operations(embedded=false){
 const snapshot=await fetchStatusSnapshot()
 return `<section class="uxPage opPage${embedded?' isEmbedded':''}">
  <header class="opCompactTop">${summaryStripMarkup(snapshot)}${b('retry',i('RefreshCw',14)+' 刷新','opRefresh')}</header>
  <div class="opControlBar">
   <div class="opControlLeft">
    <nav class="opSegmented" aria-label="服务与数据视图">
     <button data-pane="runtime" aria-pressed="true">运行服务</button>
     <button data-pane="storage" aria-pressed="false">备份与保留</button>
    </nav>
    <button type="button" class="opFilterChip" data-ctrl-only aria-pressed="false">仅看可启停</button>
   </div>
   <input type="search" class="opSearch" aria-label="筛选服务与数据" placeholder="搜索服务名或进程…">
  </div>
  <div data-view="runtime">${extraServicesMarkup(snapshot)}</div>
  <div data-view="storage" hidden>${backupsMarkup(snapshot)}</div>
  <p class="opEmptyState" data-empty hidden>没有匹配的服务或策略，请更换关键词。</p>
 </section>`
}

export function mountOperations(root,initial,embedded=false){
 let pane='runtime'
 let ctrlOnly=false
 const search=root.querySelector('input.opSearch')
 const ctrlToggle=root.querySelector('[data-ctrl-only]')
 const stateKey='folio.ops.return.v2'
 const scroller=()=>root.closest('.overlayLivePane')||document.querySelector('.publication')||document.querySelector('.standaloneScroll')||document.scrollingElement
 function saveReturnState(){
  try{
   const el=scroller()
   sessionStorage.setItem(stateKey,JSON.stringify({pane,ctrlOnly,q:search?.value||'',scrollTop:el?el.scrollTop:0,at:Date.now()}))
  }catch{}
 }
 function consumeReturnState(){
  try{
   const raw=sessionStorage.getItem(stateKey)
   if(!raw)return null
   sessionStorage.removeItem(stateKey)
   const saved=JSON.parse(raw)
   if(!saved||!Number.isFinite(saved.at)||Date.now()-saved.at>900000)return null
   return saved
  }catch{return null}
 }
 root.addEventListener('click',ev=>{
  const link=ev.target.closest?.('a[href]')
  if(link&&link.href.includes('/module-operations'))saveReturnState()
 })
 function filter(){
  const q=(search?.value||'').trim().toLowerCase()
  const activePanel=root.querySelector('[data-view]:not([hidden])')
  if(!activePanel)return
  let hitsTotal=0
  activePanel.querySelectorAll('[data-filter-row], article.opRow').forEach(row=>{
   const unitId=row.dataset.unit||''
   const allow=pane!=='runtime'||!ctrlOnly||controllable.has(unitId)
   const match=allow&&(!q||row.textContent.toLowerCase().includes(q))
   row.hidden=!match
   if(match)hitsTotal++
  })
  activePanel.querySelectorAll('.switchGroup, .opGroupCard').forEach(sec=>{
   const rows=[...sec.querySelectorAll('[data-filter-row], article.opRow')]
   if(!rows.length)return
   sec.hidden=!rows.some(r=>!r.hidden)
  })
  const emptyEl=root.querySelector('[data-empty]')
  if(emptyEl)emptyEl.hidden=Boolean(hitsTotal)||(!q&&!ctrlOnly)
 }
 if(search)search.oninput=filter
 const tabs=[...root.querySelectorAll('.opSegmented button')]
 function syncCtrlBtn(){
  if(!ctrlToggle)return
  ctrlToggle.hidden=pane!=='runtime'
  ctrlToggle.setAttribute('aria-pressed',String(ctrlOnly))
  ctrlToggle.classList.toggle('isActive',ctrlOnly)
 }
 if(ctrlToggle){
  ctrlToggle.onclick=()=>{ctrlOnly=!ctrlOnly;syncCtrlBtn();filter()}
 }
 function select(next,keepQuery=false){
  if(next==='controls'){pane='runtime';ctrlOnly=true}
  else{pane=next==='storage'?'storage':'runtime'}
  root.dataset.mode=pane
  for(const panel of root.querySelectorAll('[data-view]'))panel.hidden=panel.dataset.view!==pane
  for(const t of tabs)t.setAttribute('aria-pressed',String(t.dataset.pane===pane))
  syncCtrlBtn()
  if(!keepQuery&&search)search.value=''
  filter()
 }
 for(const tab of tabs){
  tab.onclick=()=>{
   if(tab.dataset.pane===pane)return
   ctrlOnly=false
   select(tab.dataset.pane)
  }
 }
 const restored=consumeReturnState()
 const targetPane=(!initial&&restored?.pane)?restored.pane:initial
 if(restored?.ctrlOnly)ctrlOnly=true
 select(targetPane||'runtime',Boolean(restored))
 if(restored){
  if(restored.q&&search){search.value=restored.q;filter()}
  if(Number.isFinite(restored.scrollTop)&&restored.scrollTop>0){
   requestAnimationFrame(()=>{const el=scroller();if(el)el.scrollTop=restored.scrollTop})
  }
 }
 return ()=>{}
}
