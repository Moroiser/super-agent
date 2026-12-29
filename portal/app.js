import {consoleOrigin,isTrustedSiblingOrigin,domainDefs,moduleCatalog,extraDomainAppIds} from './instance.js';
import {launch,isControllable,moduleServiceMap} from './operations.js';
import {arrange,controls,view} from './discover.js';
import {hotUrl,$,e,enc,i,a,b,ext,tab,blank,api,get,data,login,popup,notify,thumb,topics,time,field,domainAppsFor,fmtUid,dogeCoinSvg,roseArtSvg,canonicalAppLabel} from './kit.js';
import {feed,spread,post,write,search,catalog,tool,reaction,toggleCommentLike,renderCommentList,expandFloor,pushSearchHistory,clearSearchHistory} from './read.js';
import {account,person,inbox,renderMailDetailHtml} from './account.js';
import apps from './catalog.js';
import {server,flywheel,accessApproval,chronicleView,mountChronicle,deskAction,openNative,stopNative,refreshServer,clearSamples} from './work.js';

const sessionKey='super_agent_session_v2';

const moduleClassMeta={
 foundation:{
  label:'基础',
  cls:'isFoundation',
  tip:'基础模块：所有人登录后都能看到，外层不可取消挂载，但内部子模块与工具（如网络内核、运维面板）可自由替换。'
 },
 universal:{
  label:'通用',
  cls:'isUniversal',
  tip:'通用模块：所有人登录后都能看到，可自由挂载、拖拽排序、移出或扩展。'
 },
 custom:{
  label:'自定义',
  cls:'isCustom',
  tip:'自定义模块：只有绑定的授权登录者才能看到，其他人看不到（例如「家庭」仅家人可见，「个人项目」孵化期仅管理员可见）。'
 }
};

function renderClassBadge(moduleClass){
 const meta=moduleClassMeta[moduleClass]||moduleClassMeta.universal;
 return `<span class="modClassPill ${meta.cls}" data-no-collapse="1" tabindex="0" data-tip="${e(meta.tip)}" aria-label="${e(meta.tip)}">${e(meta.label)}</span>`;
}

const current=()=>location.hash.slice(1)||'feed',page=$('#page'),pop=$('#pop'),pos=new Map();
let dispose,serial=0,slide=0,blob='',returnTo=null;
let dockEditing=false,dragPayload=null,dockScrollTop=0,preEditSnapshot=null;
function syncEconomyBar(){
 const cur=$('.feedEconomyBar');
 if(cur)cur.outerHTML=controls();
}
async function syncWalletBalance(){
 if(!data.user){data.walletBalance=null;syncEconomyBar();return}
 try{
  const w=await get('wallet');
  data.walletBalance=Number(w?.balance??0);
  syncEconomyBar();
 }catch{}
}
let overlayCtx=null,overlayEditing=false,overlayDragId='';
let liveSvcStates=new Map();
let stopPopTarget=null;

function svcIdForMod(modId){
 const id=moduleServiceMap[modId]||'';
 return id&&id!=='__static__'&&isControllable(id)?id:'';
}
function isModSvcStopped(modId){
 const id=svcIdForMod(modId);
 return Boolean(id&&liveSvcStates.get(id)===false);
}
async function syncLiveSvcStates(refresh=false){
 if(!data.user?.isAdmin)return;
 try{
  const res=await get('folio/module-ops?list=1');
  if(res&&res.states&&typeof res.states==='object'){
   liveSvcStates=new Map(Object.entries(res.states));
   if(refresh)refreshDockInPlace();
  }
 }catch{}
}
function closeStopPopover(){
 const box=$('#stopWarnPop');
 if(box)box.hidden=true;
 stopPopTarget=null;
}
function ensureStopPopover(){
 let box=$('#stopWarnPop');
 if(box)return box;
 box=document.createElement('div');
 box.id='stopWarnPop';
 box.className='stopWarnPop';
 box.setAttribute('role','alertdialog');
 box.hidden=true;
 document.body.append(box);
 document.addEventListener('pointerdown',ev=>{
  if(box.hidden)return;
  if(box.contains(ev.target))return;
  if(ev.target.closest?.('[data-op^="svc-ask-stop/"]'))return;
  closeStopPopover();
 },true);
 document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&!box.hidden)closeStopPopover();
 });
 return box;
}
function openStopPopover(anchorEl,svcId,label){
 const box=ensureStopPopover();
 stopPopTarget={svcId,label};
 box.innerHTML=`<div class="stopWarnTitle">停止「${e(label)}」服务？</div>
  <p class="stopWarnDesc">将暂停宿主机后台进程并释放资源，卡片保留原位，点撤回键即可恢复。</p>
  <div class="stopWarnActions">
   <button type="button" class="stopWarnCancel" data-op="svc-cancel-stop">取消</button>
   <button type="button" class="stopWarnDanger" data-op="svc-confirm-stop/${enc(svcId)}/${enc(label)}">继续</button>
  </div>`;
 box.hidden=false;
 const r=anchorEl.getBoundingClientRect();
 const bw=box.offsetWidth||252,bh=box.offsetHeight||128;
 let left=r.right+10;
 if(left+bw>window.innerWidth-12)left=Math.max(12,r.left-bw-10);
 let top=r.top-12;
 if(top+bh>window.innerHeight-12)top=Math.max(12,window.innerHeight-bh-12);
 if(top<12)top=12;
 box.style.left=Math.round(left)+'px';
 box.style.top=Math.round(top)+'px';
}
async function executeModuleServiceOp(svcId,expectStop,label,btnEl){
 if(btnEl){btnEl.disabled=true;btnEl.textContent=expectStop?'停止中…':'恢复中…';}
 try{
  const info=await get('folio/module-ops?module='+enc(svcId));
  if(expectStop&&!info.active){
   liveSvcStates.set(svcId,false);
   closeStopPopover();
   refreshDockInPlace();
   notify(`「${label}」服务已处于停止状态`);
   return;
  }
  if(!expectStop&&info.active){
   liveSvcStates.set(svcId,true);
   refreshDockInPlace();
   notify(`「${label}」服务已在运行中`);
   return;
  }
  const done=await api('folio/module-ops','POST',{module:svcId,nonce:info.nonce});
  const active=Boolean(done?.data?.active);
  liveSvcStates.set(svcId,active);
  closeStopPopover();
  refreshDockInPlace();
  notify(active?`已恢复运行「${label}」服务`:`已停止「${label}」服务，点 ↺ 可恢复`);
 }catch(err){
  if(btnEl){btnEl.disabled=false;btnEl.textContent=expectStop?'继续':'↺';}
  notify(err?.message||'操作失败，请稍后重试');
 }
}

const segments=s=>s.split('/').map(v=>{try{return decodeURIComponent(v)}catch{return ''}});
const key=()=>'folio.hier.v7.'+(data.user?.id||'guest');
function prefs(){try{return JSON.parse(localStorage.getItem(key()))||{}}catch{return {}}}
function persist(p){localStorage.setItem(key(),JSON.stringify(p));configure()}
function validLink(url){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&url.startsWith('https://')}catch{return false}}

// === Soft-Delete / Trash / Restore-to-Original-Index Engine ===
function getTrash(p){return Array.isArray(p.trash)?p.trash:[]}
function getPurged(p){return new Set(Array.isArray(p.purged)?p.purged:[])}
function trashKey(scope,group,id){return `${scope}:${group||''}:${id}`}

function isSoftDeleted(p,scope,group,id){
 return getTrash(p).some(t=>t.key===trashKey(scope,group,id));
}

function softDeleteItem(scope,group,id,label,fallbackIndex=0){
 const p=prefs();
 const {orderedGroups,domainsOrdered}=getHierState();
 let originalIndex=Math.max(0,fallbackIndex);
 if(scope==='group'){
  const target=orderedGroups.find(g=>g.id===id);
  if(target?.moduleClass==='foundation')return;
  const idx=orderedGroups.findIndex(g=>g.id===id);
  if(idx>=0)originalIndex=idx;
  p.enabledGroups=orderedGroups.filter(g=>g.enabled&&g.id!==id).map(g=>g.id);
 }else if(scope==='domain'){
  const idx=domainsOrdered.findIndex(d=>d.id===id);
  if(idx>=0)originalIndex=idx;
  p.enabledDomains=domainsOrdered.filter(d=>d.enabled&&d.id!==id).map(d=>d.id);
 }else if(scope==='sub'){
  const g=orderedGroups.find(x=>x.id===group);
  const idx=(g?.itemsOrdered||[]).findIndex(x=>x.id===id);
  if(idx>=0)originalIndex=idx;
  p.enabledItems=p.enabledItems||{};
  p.enabledItems[group]=(g?.itemsOrdered||[]).filter(x=>x.enabled&&x.id!==id).map(x=>x.id);
 }
 const k=trashKey(scope,group,id);
 p.trash=getTrash(p).filter(t=>t.key!==k);
 p.trash.push({key:k,scope,group:group||'',id,label,originalIndex,deletedAt:new Date().toISOString()});
 persist(p);
}

function restoreSoftDeleted(k){
 const p=prefs();
 const entry=getTrash(p).find(t=>t.key===k);
 if(!entry)return false;
 p.trash=getTrash(p).filter(t=>t.key!==k);
 const {scope,group,id,originalIndex}=entry;
 if(scope==='group'){
  const {orderedGroups}=getHierState();
  const list=orderedGroups.map(g=>g.id).filter(x=>x!==id);
  list.splice(Math.min(originalIndex,list.length),0,id);
  p.groupOrder=list;
  const en=orderedGroups.filter(g=>g.enabled).map(g=>g.id);
  p.enabledGroups=[...new Set([...en,id])];
 }else if(scope==='domain'){
  const {domainsOrdered,orderedGroups}=getHierState();
  const list=domainsOrdered.map(d=>d.id).filter(x=>x!==id);
  list.splice(Math.min(originalIndex,list.length),0,id);
  p.domainOrder=list;
  const en=domainsOrdered.filter(d=>d.enabled).map(d=>d.id);
  p.enabledDomains=[...new Set([...en,id])];
  const enG=orderedGroups.filter(g=>g.enabled).map(g=>g.id);
  p.enabledGroups=[...new Set([...enG,'domains'])];
 }else if(scope==='sub'){
  const {orderedGroups}=getHierState();
  const g=orderedGroups.find(x=>x.id===group);
  if(g&&g.kind==='plugins'){
   const list=g.itemsOrdered.map(x=>x.id).filter(x=>x!==id);
   list.splice(Math.min(originalIndex,list.length),0,id);
   p.itemOrder=p.itemOrder||{};
   p.itemOrder[group]=list;
   p.enabledItems=p.enabledItems||{};
   const en=g.itemsOrdered.filter(x=>x.enabled).map(x=>x.id);
   p.enabledItems[group]=[...new Set([...en,id])];
   const enG=orderedGroups.filter(x=>x.enabled).map(x=>x.id);
   p.enabledGroups=[...new Set([...enG,group])];
  }
 }
 persist(p);
 return entry.label;
}

function permanentDeleteEntry(k){
 const p=prefs();
 const entry=getTrash(p).find(t=>t.key===k);
 if(!entry)return '';
 p.trash=getTrash(p).filter(t=>t.key!==k);
 if(entry.id.startsWith('custom-')){
  p.customPlugins=(p.customPlugins||[]).filter(c=>c.id!==entry.id);
 }else{
  const purged=getPurged(p);
  purged.add(k);
  p.purged=[...purged];
 }
 persist(p);
 return entry.label;
}

function openDangerConfirm(title,message,confirmOp,confirmText='确认删除入口'){
 popup(title,`<div class="dangerBody">
  <div class="dangerBanner"><strong>⚠ 不可撤销操作</strong><p>${e(message)}</p></div>
  <div class="dangerActions">
   ${b('close','取消','overlaySubBtn')}
   ${b(confirmOp,confirmText,'dangerConfirmBtn')}
  </div>
 </div>`,'modal-sm modal-danger');
}

function domainQuickCaps(p,d){
 // Per-domain customizable inline chips (bounded strictly by what that domain's provider supports)
 const saved=p.domainChips?.[d.id];
 if(Array.isArray(saved))return saved.filter(c=>d.capabilities.includes(c));
 // Default: show 'apps' for everyone, and 'admin'+'flywheel' for Owner if supported
 return d.capabilities.filter(c=>c==='apps'||(data.user?.isAdmin&&(c==='admin'||c==='flywheel')));
}

function toggleDomainQuickCap(did,cap){
 const p=prefs();
 const d=domainDefs.find(x=>x.id===did);
 if(!d||!d.capabilities.includes(cap))return;
 const cur=domainQuickCaps(p,d);
 p.domainChips=p.domainChips||{};
 p.domainChips[did]=cur.includes(cap)?cur.filter(x=>x!==cap):[...cur,cap];
 persist(p);
}

function catalogForUser(){
 const p=prefs(),purged=getPurged(p);
 const customItems=(Array.isArray(p.customPlugins)?p.customPlugins:[]).filter(x=>validLink(x.href)&&x.label);
 const base=moduleCatalog
  .filter(g=>(!g.adminOnly||data.user?.isAdmin)&&(!g.familyOnly||data.user?.isFamily)&&(g.moduleClass==='foundation'||!purged.has(trashKey('group','',g.id))))
  .map(g=>{
   if(g.kind==='domains'){
    return {...g,domains:domainDefs.filter(d=>!purged.has(trashKey('domain','domains',d.id)))};
   }
   return {
    ...g,
    items:[
     ...(g.items||[]).filter(it=>!purged.has(trashKey('sub',g.id,it.id))),
     ...customItems.filter(c=>c.group===g.id).map(c=>({...c,icon:'LayoutGrid',custom:true,defaultOn:true}))
    ]
   };
  });
 const loose=customItems.filter(c=>!c.group||!base.some(g=>g.id===c.group&&g.kind==='plugins'));
 if(loose.length){
  base.push({
   id:'custom-ext',
   kind:'plugins',
   title:'自定义扩展',
   subtitle:'外部直达小插件',
   defaultOn:true,
   items:loose.map(c=>({...c,icon:'LayoutGrid',custom:true,defaultOn:true}))
  });
 }
 return base;
}

function isVisEnabled(defaultOn,id,hiddenArr,shownArr){
 const hidden=new Set(Array.isArray(hiddenArr)?hiddenArr:[]);
 const shown=new Set(Array.isArray(shownArr)?shownArr:[]);
 if(defaultOn)return !hidden.has(id);
 return shown.has(id)&&!hidden.has(id);
}

function getHierState(){
 const p=prefs(),cats=catalogForUser(),catMap=new Map(cats.map(g=>[g.id,g]));
 const groupOrder=Array.isArray(p.groupOrder)?[...new Set([...p.groupOrder.filter(id=>catMap.has(id)),...cats.map(g=>g.id)])]:cats.map(g=>g.id);
 const collapsed=new Set(Array.isArray(p.collapsed)?p.collapsed:[]);

 const domCat=catMap.get('domains');
 const domList=domCat?domCat.domains:[];
 const domMap=new Map(domList.map(d=>[d.id,d]));
 const domainOrder=Array.isArray(p.domainOrder)?[...new Set([...p.domainOrder.filter(id=>domMap.has(id)),...domList.map(d=>d.id)])]:domList.map(d=>d.id);
 const domainsOrdered=domainOrder.map(id=>{
  const d=domMap.get(id);
  const sd=isSoftDeleted(p,'domain','domains',id);
  const on=isVisEnabled(d.defaultOn!==false,id,p.hiddenDomains,p.shownDomains);
  return {...d,enabled:on&&!sd,softDeleted:sd};
 });

 const itemOrder=p.itemOrder||{};
 const hiddenItems=p.hiddenItems||{};
 const shownItems=p.shownItems||{};

 const orderedGroups=groupOrder.map(gid=>{
  const g=catMap.get(gid);
  const isFoundation=g.moduleClass==='foundation';
  const softDeleted=isFoundation?false:isSoftDeleted(p,'group','',gid);
  const gOn=isFoundation?true:isVisEnabled(g.defaultOn!==false,gid,p.hiddenGroups,p.shownGroups);
  if(g.kind==='domains'){
   return {...g,enabled:gOn&&!softDeleted,softDeleted,collapsed:collapsed.has(gid),domainsOrdered};
  }
  const byId=new Map(g.items.map(it=>[it.id,it]));
  const iOrder=Array.isArray(itemOrder[gid])?[...new Set([...itemOrder[gid].filter(id=>byId.has(id)),...g.items.map(it=>it.id)])]:g.items.map(it=>it.id);
  const itemsOrdered=iOrder.map(id=>{
   const it=byId.get(id);
   const sd=isSoftDeleted(p,'sub',gid,id);
   const on=isVisEnabled(it.defaultOn!==false,id,hiddenItems[gid],shownItems[gid]);
   return {...it,enabled:on&&!sd,softDeleted:sd};
  });
  return {...g,enabled:gOn&&!softDeleted,softDeleted,collapsed:collapsed.has(gid),itemsOrdered};
 });
 return {p,orderedGroups,domainsOrdered};
}

function getDomainApps(did){
 const p=prefs();
 const custom=(Array.isArray(p.domainApps?.[did])?p.domainApps[did]:[]).filter(x=>validLink(x.entry)&&x.name);
 const baseMatches=apps.filter(x=>{
  if(did==='all')return true;
  if(field(x.area)===did)return true;
  return (extraDomainAppIds[did]||[]).includes(x.id);
 });
 const allRaw=[...baseMatches,...custom.map(c=>({...c,kind:'custom',custom:true}))];
 const byId=new Map(allRaw.map(x=>[x.id,x]));
 const order=Array.isArray(p.appOrder?.[did])?[...new Set([...p.appOrder[did].filter(id=>byId.has(id)),...allRaw.map(x=>x.id)])]:allRaw.map(x=>x.id);
 const hidden=new Set(Array.isArray(p.appHidden?.[did])?p.appHidden[did]:[]);
 return order.map(id=>({...byId.get(id),hidden:hidden.has(id)}));
}

function reorderDomainApps(did,fromId,toId,after=false){
 if(!fromId||!toId||fromId===toId)return;
 const p=prefs(),cur=getDomainApps(did).map(x=>x.id).filter(id=>id!==fromId);
 let idx=cur.indexOf(toId);
 if(idx<0)return;
 if(after)idx+=1;
 cur.splice(idx,0,fromId);
 p.appOrder=p.appOrder||{};
 p.appOrder[did]=cur;
 persist(p);
}

function toggleDomainAppHidden(did,appId){
 const p=prefs();
 p.appHidden=p.appHidden||{};
 const set=new Set(Array.isArray(p.appHidden[did])?p.appHidden[did]:[]);
 if(set.has(appId))set.delete(appId);else set.add(appId);
 p.appHidden[did]=[...set];
 persist(p);
}

function setVisOverride(p,hiddenKey,shownKey,id,willEnable){
 const h=new Set(Array.isArray(p[hiddenKey])?p[hiddenKey]:[]);
 const s=new Set(Array.isArray(p[shownKey])?p[shownKey]:[]);
 if(willEnable){h.delete(id);s.add(id);}
 else{h.add(id);s.delete(id);}
 p[hiddenKey]=[...h];
 p[shownKey]=[...s];
}

function toggleGroup(gid){
 const {orderedGroups,p}=getHierState();
 const target=orderedGroups.find(g=>g.id===gid);
 if(target?.moduleClass==='foundation'){notify('基础模块不可取消挂载，但内部工具可自由替换');return}
 const tk=trashKey('group','',gid);
 if(isSoftDeleted(p,'group','',gid)){restoreSoftDeleted(tk);return}
 setVisOverride(p,'hiddenGroups','shownGroups',gid,!target?.enabled);
 persist(p);
}

function toggleCollapse(gid){
 const {p}=getHierState();
 const set=new Set(Array.isArray(p.collapsed)?p.collapsed:[]);
 if(set.has(gid))set.delete(gid);else set.add(gid);
 p.collapsed=[...set];
 persist(p);
}

function toggleDomain(did){
 const {domainsOrdered,p}=getHierState();
 const tk=trashKey('domain','domains',did);
 if(isSoftDeleted(p,'domain','domains',did)){restoreSoftDeleted(tk);return}
 const target=domainsOrdered.find(d=>d.id===did);
 const willEnable=!target?.enabled;
 setVisOverride(p,'hiddenDomains','shownDomains',did,willEnable);
 if(willEnable)setVisOverride(p,'hiddenGroups','shownGroups','domains',true);
 persist(p);
}

function reorderDomains(fromId,toId,after=false){
 if(!fromId||!toId||fromId===toId)return;
 const {domainsOrdered,p}=getHierState();
 const list=domainsOrdered.map(d=>d.id).filter(id=>id!==fromId);
 let idx=list.indexOf(toId);
 if(idx<0)return;
 if(after)idx+=1;
 list.splice(idx,0,fromId);
 p.domainOrder=list;
 persist(p);
}

function toggleSubItem(gid,iid){
 const {orderedGroups,p}=getHierState();
 const tk=trashKey('sub',gid,iid);
 if(isSoftDeleted(p,'sub',gid,iid)){restoreSoftDeleted(tk);return}
 const g=orderedGroups.find(x=>x.id===gid);
 if(!g||!g.itemsOrdered)return;
 const target=g.itemsOrdered.find(x=>x.id===iid);
 const willEnable=!target?.enabled;
 p.hiddenItems=p.hiddenItems||{};
 p.shownItems=p.shownItems||{};
 const h=new Set(Array.isArray(p.hiddenItems[gid])?p.hiddenItems[gid]:[]);
 const s=new Set(Array.isArray(p.shownItems[gid])?p.shownItems[gid]:[]);
 if(willEnable){h.delete(iid);s.add(iid);}
 else{h.add(iid);s.delete(iid);}
 p.hiddenItems[gid]=[...h];
 p.shownItems[gid]=[...s];
 if(willEnable)setVisOverride(p,'hiddenGroups','shownGroups',gid,true);
 persist(p);
}

function reorderGroups(fromId,toId,after=false){
 if(!fromId||!toId||fromId===toId)return;
 const {orderedGroups,p}=getHierState();
 const list=orderedGroups.map(g=>g.id).filter(id=>id!==fromId);
 let idx=list.indexOf(toId);
 if(idx<0)return;
 if(after)idx+=1;
 list.splice(idx,0,fromId);
 p.groupOrder=list;
 persist(p);
}

function reorderSubItems(gid,fromId,toId,after=false){
 if(!fromId||!toId||fromId===toId)return;
 const {orderedGroups,p}=getHierState();
 const g=orderedGroups.find(x=>x.id===gid);
 if(!g||g.kind!=='plugins')return;
 const list=g.itemsOrdered.map(x=>x.id).filter(id=>id!==fromId);
 let idx=list.indexOf(toId);
 if(idx<0)return;
 if(after)idx+=1;
 list.splice(idx,0,fromId);
 p.itemOrder=p.itemOrder||{};
 p.itemOrder[gid]=list;
 persist(p);
}

function nudgeInList(list,id,dir){
 const idx=list.indexOf(id);
 const next=idx+dir;
 if(idx<0||next<0||next>=list.length)return null;
 const out=[...list];
 [out[idx],out[next]]=[out[next],out[idx]];
 return out;
}
function nudgeGroup(gid,dir){
 const {orderedGroups,p}=getHierState();
 const out=nudgeInList(orderedGroups.map(g=>g.id),gid,dir);
 if(!out)return;
 p.groupOrder=out;
 persist(p);
}
function nudgeDomain(did,dir){
 const {orderedGroups,p}=getHierState();
 const domG=orderedGroups.find(x=>x.id==='domains');
 if(!domG)return;
 const out=nudgeInList(domG.domainsOrdered.map(d=>d.id),did,dir);
 if(!out)return;
 p.domainOrder=out;
 persist(p);
}
function nudgeSubItem(gid,sid,dir){
 const {orderedGroups,p}=getHierState();
 const g=orderedGroups.find(x=>x.id===gid);
 if(!g||g.kind!=='plugins')return;
 const out=nudgeInList(g.itemsOrdered.map(x=>x.id),sid,dir);
 if(!out)return;
 p.itemOrder=p.itemOrder||{};
 p.itemOrder[gid]=out;
 persist(p);
}

function configure(){
 data.cat={fields:['nuclear','fusion','bnct'],apps:[...apps]};
}

// === Render Concrete Domain Tile (Compact + Equal-Width 2-Digit App Pill + Provider-Capability Chips + Soft-Delete Undo) ===
function renderDomainTile(d,idx,p){
 const appCount=getDomainApps(d.id).filter(x=>!x.hidden).length;
 const hidden=!d.enabled||Boolean(d.softDeleted);
 const svcId=data.user?.isAdmin?svcIdForMod(d.id):'';
 const stopped=Boolean(svcId&&liveSvcStates.get(svcId)===false);
 if(!dockEditing&&hidden)return '';
 const caps=domainQuickCaps(p,d);
 const showApps=caps.includes('apps');
 const showAdmin=data.cat.fields.includes(d.id)&&data.user?.isAdmin&&caps.includes('admin');
 const showFly=data.cat.fields.includes(d.id)&&data.user?.isAdmin&&caps.includes('flywheel');

 let rightCtrl='';
 if(dockEditing){
  const eligible=[];
  if(data.cat.fields.includes(d.id)&&data.user?.isAdmin&&d.capabilities.includes('admin'))eligible.push('admin');
  if(data.cat.fields.includes(d.id)&&data.user?.isAdmin&&d.capabilities.includes('flywheel'))eligible.push('flywheel');
  if(d.capabilities.includes('apps'))eligible.push('apps');
  const capBtns=eligible.map(c=>{
   const on=caps.includes(c);
   return `<button type="button" class="domEditCap${on?' isOn':' isOff'}" data-op="toggle-cap/${enc(d.id)}/${c}" title="${on?'点击隐藏「'+capName[c]+'」快捷入口':'点击启用「'+capName[c]+'」快捷入口'}" aria-pressed="${on}">${capName[c]}</button>`;
  }).join('');
  const eyeBtn=`<button type="button" class="dockIconBtn${hidden?' isOff':''}" data-op="toggle-vis-domain/${enc(d.id)}" title="${hidden?'已隐藏，点击显示':'点击隐藏（保留原位）'}" aria-label="${hidden?'显示':'隐藏'} ${e(d.title)}">${i(hidden?'EyeOff':'Eye',13)}</button>`;
  const svcBtn=svcId
   ? (stopped
      ? `<button type="button" class="dockIconBtn isRestore" data-op="svc-restore/${enc(svcId)}/${enc(d.title)}" title="撤回停止并恢复运行服务" aria-label="恢复 ${e(d.title)} 服务">${i('RotateCcw',13)}</button>`
      : `<button type="button" class="dockIconBtn isStop" data-op="svc-ask-stop/${enc(svcId)}/${enc(d.title)}" title="停止宿主机服务" aria-label="停止 ${e(d.title)} 服务">${i('X',13)}</button>`)
   : '';
  rightCtrl=`<div class="domEditCaps">${capBtns}</div><div class="dockEditIcons">${eyeBtn}${svcBtn}</div>`;
 }else if(stopped){
  rightCtrl=`<div class="dockEditIcons"><button type="button" class="dockIconBtn isRestore" data-op="svc-restore/${enc(svcId)}/${enc(d.title)}" title="服务已停止，点此撤回并恢复运行" aria-label="恢复 ${e(d.title)} 服务">${i('RotateCcw',13)}</button></div>`;
 }else{
  rightCtrl=`<div class="domInlineChips">
   ${showAdmin?`<button type="button" class="domMicroBtn" data-op="admin/${enc(d.id)}" title="${e(d.title)} 原生后台">后台</button>`:''}
   ${showFly?`<button type="button" class="domMicroBtn" data-op="open-flywheel/${enc(d.id)}" title="${e(d.title)} 信源飞轮">飞轮</button>`:''}
   ${showApps?`<button type="button" class="domAppPill" data-op="open-apps/${enc(d.id)}" title="悬浮展开 ${e(d.title)} 应用卡片">应用 ${appCount}</button>`:''}
  </div>`;
 }
 const cls=`modTile domRowTile${dockEditing?' isPuzzle':''}${hidden?' isHiddenTile':''}${stopped?' isStoppedTile':''}`;
 const jiggleDelay=`--jiggle-delay:${((idx%5)*-0.07).toFixed(2)}s`;
 return `<div class="${cls}" style="${jiggleDelay}" data-kind="domain" data-group="domains" data-mod="${e(d.id)}" draggable="${dockEditing?'true':'false'}">
  <div class="modRowShell">
   <a class="modRowMain domTitleLink" rel="noopener noreferrer" target="_blank" href="${e(d.hot)}" title="${stopped?e(d.title)+'（服务已停止）':'直达 '+e(d.title)+' HOT'}">
    <span class="modGlyph">${i(d.icon||'Compass',14)}</span>
    <span class="modLabel">${e(d.title)}</span>
   </a>
   ${rightCtrl}
  </div>
 </div>`;
}

function renderSubTile(gid,m,idx){
 const hidden=!m.enabled||Boolean(m.softDeleted);
 const svcId=data.user?.isAdmin&&!m.custom?svcIdForMod(m.id):'';
 const stopped=Boolean(svcId&&liveSvcStates.get(svcId)===false);
 if(!dockEditing&&hidden)return '';
 const stageTag=m.stage&&!dockEditing?`<span class="modStagePill" data-tip="正在孵化：内部实验迭代阶段，成熟后再评估并入正式体系或开源">${e(m.stage)}</span>`:'';
 const inner=`<span class="modGlyph">${i(m.icon||'LayoutGrid',14)}</span><span class="modLabel">${e(m.label)}</span>${stageTag}${m.href&&!dockEditing&&!stopped?`<span class="modExt">${i('ArrowUpRight',12)}</span>`:''}`;
 let linkHtml;
 if(m.href){
  linkHtml=`<a class="modLink" rel="noopener noreferrer" target="_blank" href="${e(m.href)}">${inner}</a>`;
 }else if(m.overlay){
  linkHtml=`<button type="button" class="modLink modOverlayTrigger" data-op="open-panel/${enc(m.overlay)}">${inner}</button>`;
 }else{
  linkHtml=`<a class="modLink${current()===m.route?' isCurrent':''}" href="#${e(m.route||'feed')}">${inner}</a>`;
 }
 let rightCtrl='';
 if(dockEditing){
  const eyeBtn=`<button type="button" class="dockIconBtn${hidden?' isOff':''}" data-op="toggle-vis-sub/${enc(gid)}/${enc(m.id)}" title="${hidden?'已隐藏，点击显示':'点击隐藏（保留原位）'}" aria-label="${hidden?'显示':'隐藏'} ${e(m.label)}">${i(hidden?'EyeOff':'Eye',13)}</button>`;
  const svcBtn=svcId
   ? (stopped
      ? `<button type="button" class="dockIconBtn isRestore" data-op="svc-restore/${enc(svcId)}/${enc(m.label)}" title="撤回停止并恢复运行服务" aria-label="恢复 ${e(m.label)} 服务">${i('RotateCcw',13)}</button>`
      : `<button type="button" class="dockIconBtn isStop" data-op="svc-ask-stop/${enc(svcId)}/${enc(m.label)}" title="停止宿主机服务" aria-label="停止 ${e(m.label)} 服务">${i('X',13)}</button>`)
   : (m.custom?`<button type="button" class="dockIconBtn isStop" data-op="ask-del-custom/${enc(m.id)}/${enc(m.label)}" title="删除自定义入口" aria-label="删除 ${e(m.label)}">${i('X',13)}</button>`:'');
  rightCtrl=`<div class="dockEditIcons">${eyeBtn}${svcBtn}</div>`;
 }else if(stopped){
  rightCtrl=`<div class="dockEditIcons"><button type="button" class="dockIconBtn isRestore" data-op="svc-restore/${enc(svcId)}/${enc(m.label)}" title="服务已停止，点此撤回并恢复运行" aria-label="恢复 ${e(m.label)} 服务">${i('RotateCcw',13)}</button></div>`;
 }
 const cls=`modTile${dockEditing?' isPuzzle':''}${hidden?' isHiddenTile':''}${stopped?' isStoppedTile':''}`;
 const jiggleDelay=`--jiggle-delay:${(((idx+2)%5)*-0.07).toFixed(2)}s`;
 return `<div class="${cls}" style="${jiggleDelay}" data-kind="sub" data-group="${e(gid)}" data-mod="${e(m.id)}" draggable="${dockEditing?'true':'false'}">
  <div class="modRowShell">${linkHtml}${rightCtrl}</div>
 </div>`;
}

function renderGroupCard(g,gIdx,p){
 const groupHidden=(!g.enabled||Boolean(g.softDeleted))&&g.moduleClass!=='foundation';
 if(!dockEditing&&groupHidden)return '';
 let bodyContent='';
 if(g.kind==='domains'){
  const list=dockEditing?g.domainsOrdered:g.domainsOrdered.filter(d=>d.enabled&&!d.softDeleted&&!isModSvcStopped(d.id));
  if(!dockEditing&&!list.length)return '';
  bodyContent=list.map((d,idx)=>renderDomainTile(d,idx,p)).join('');
 }else{
  const list=dockEditing?g.itemsOrdered:g.itemsOrdered.filter(x=>x.enabled&&!x.softDeleted&&!isModSvcStopped(x.id));
  if(!dockEditing&&!list.length)return '';
  bodyContent=list.map((it,idx)=>renderSubTile(g.id,it,idx)).join('');
 }
 const body=g.collapsed&&!dockEditing?'':`<div class="modSubList">${bodyContent}</div>`;
 const extraTrigger=!dockEditing&&g.kind==='domains'
  ? `<button type="button" class="groupTextAction" data-no-collapse="1" data-op="open-apps/all" title="悬浮查看全部领域应用">全部</button>`
  : '';
 const isFoundation=g.moduleClass==='foundation';
 const classBadge=renderClassBadge(g.moduleClass);
 const adminTag=g.adminOnly&&g.moduleClass!=='custom'?`<span class="adminOnlyTag" data-no-collapse="1" title="仅管理员可见">管理员</span>`:'';
 const headRight=dockEditing
  ? `${isFoundation?`<span class="groupLockTag" title="基础模块不可整体隐藏">${i('Lock',11)}</span>`:`<button type="button" class="dockIconBtn${groupHidden?' isOff':''}" data-op="toggle-vis-group/${enc(g.id)}" title="${groupHidden?'已隐藏整个分组，点击显示':'隐藏整个分组（保留原位）'}" aria-label="${groupHidden?'显示':'隐藏'} ${e(g.title)}">${i(groupHidden?'EyeOff':'Eye',13)}</button>`}`
  : `${adminTag}${classBadge}${extraTrigger}<span class="groupChevron" aria-hidden="true">${g.collapsed?'▸':'▾'}</span>`;
 const headOp=!dockEditing?` data-op="collapse/${enc(g.id)}" role="button" tabindex="0" aria-expanded="${g.collapsed?'false':'true'}" title="${g.collapsed?'点击展开':'点击收起'} ${e(g.title)}"`:'';
 return `<section class="modGroup${dockEditing?' isGroupPuzzle':''}${groupHidden?' isHiddenGroup':''}${g.collapsed&&!dockEditing?' isCollapsed':''}" data-kind="group" data-group="${e(g.id)}" draggable="${dockEditing?'true':'false'}">
  <div class="modGroupHead${!dockEditing?' isClickableHead':''}"${headOp}>
   <span class="modGroupTitleWrap"><span class="modGroupIcon">${i(g.icon||'LayoutGrid',14)}</span><span class="modGroupTitle">${e(g.title)}</span></span>
   <div class="modGroupCtrl">${headRight}</div>
  </div>
  ${body}
 </section>`;
}

function dockInnerHtml(){
 const {orderedGroups,p}=getHierState();
 const cards=orderedGroups.map((g,idx)=>renderGroupCard(g,idx,p)).filter(Boolean).join('');
 const visibleGroups=orderedGroups.filter(g=>dockEditing||(g.enabled&&!g.softDeleted));
 const allCollapsed=visibleGroups.length>0&&visibleGroups.every(g=>g.collapsed);
 const stealthSvg=allCollapsed
  ? `<svg width="12" height="6" viewBox="0 0 12 6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 1.6 6 4.6 9.8 1.6"/></svg>`
  : `<svg width="12" height="6" viewBox="0 0 12 6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 4.6 6 1.6 9.8 4.6"/></svg>`;
 const topTools=`<div class="dockStealthBar">
  <button type="button" class="dockStealthBtn" data-op="dock-toggle-all" title="${allCollapsed?'全部展开':'全部收起'}" aria-label="${allCollapsed?'全部展开':'全部收起'}">
   <span class="dockStealthGrip" aria-hidden="true"></span>
   <span class="dockStealthIcon" aria-hidden="true">${stealthSvg}</span>
  </button>
 </div>`;
 const footer=dockEditing
  ? `<div class="dockEditBar" role="group" aria-label="模块编辑操作">
      ${b('dock-add-custom','添加','dockBtnGhost','添加自定义快捷入口')}
      ${b('dock-cancel','返回','dockBtnGhost','放弃本次改动并返回')}
      ${b('dock-reset-default','默认','dockBtnGhost','恢复默认排序与显示')}
      ${b('dock-done','完成','dockBtnDone','固定并保存当前布局')}
     </div>`
  : `<div class="dockFooter">${b('dock-edit','编辑模块','dockEditBtn','原地拖拽排序、隐藏模块或启停服务')}</div>`;
 return `${topTools}<div class="modGroupStack">${cards}</div>
 ${footer}`;
}

function syncHeaderGlass(){
 const bar=$('#bar');
 if(bar)bar.classList.remove('isScrolled');
}

function paneFooterHtml(){
 const f=data.siteFiling||{};
 const icp=(f.icpFiling||'').trim();
 const pol=(f.publicSecurityFiling||'').trim();
 if(!icp&&!pol)return '';
 const code=pol.match(/([0-9]+)号?$/)?.[1]||'';
 const polUrl='https://beian.mps.gov.cn/'+(code?'#/query/webSearch?code='+code:'');
 return `<footer class="siteFilingBar" aria-label="备案信息">${icp?`<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">${e(icp)}</a>`:''}${icp&&pol?'<span aria-hidden="true">·</span>':''}${pol?`<a href="${polUrl}" target="_blank" rel="noopener noreferrer">${e(pol)}</a>`:''}</footer>`;
}
async function loadSiteFiling(){
 try{
  const r=await fetch('/api/v2/folio/site-filing',{credentials:'same-origin'});
  const j=await r.json().catch(()=>null);
  if(j?.data&&(j.data.icpFiling||j.data.publicSecurityFiling)){
   data.siteFiling=j.data;
   const pub=$('.publication');
   if(pub&&!$('.siteFilingBar',pub))pub.insertAdjacentHTML('beforeend',paneFooterHtml());
  }
 }catch{}
}

function bindDockScrollPersistence(){
 const aside=$('.productRail.dock');
 const pub=$('.publication')||$('.standaloneScroll');
 if(aside){
  aside.scrollTop=dockScrollTop;
  aside.onscroll=()=>{dockScrollTop=aside.scrollTop;syncHeaderGlass()};
 }
 if(pub){
  pub.onscroll=()=>{syncHeaderGlass()};
 }
 window.onscroll=syncHeaderGlass;
 syncHeaderGlass();
}

function refreshDockInPlace(){
 const aside=$('.productRail.dock');
 if(!aside)return;
 dockScrollTop=aside.scrollTop;
 aside.classList.toggle('dockEditing',dockEditing);
 aside.innerHTML=dockInnerHtml();
 bindDockScrollPersistence();
}

function withShell(html){
 return `<div class="browseLayout"><nav class="railQuick" aria-label="快捷访问">
 <button type="button" aria-expanded="${dockEditing}" aria-controls="moduleRail" data-op="toggle-rail">${i('LayoutGrid',15)} 模块目录</button>
 ${b('open-apps/all','领域应用')}${data.user?.isAdmin?b('open-panel/console','中枢控制台'):b('dock-edit','编辑模块')}</nav><aside id="moduleRail" class="productRail dock${dockEditing?' dockEditing':''}" aria-label="模块导航">${dockInnerHtml()}</aside><section class="publication"><div class="publicationInner">${html}</div>${paneFooterHtml()}</section></div>`;
}

function avatarMenuHtml(){
 if(!data.user)return b('login','登录','link');
 const roleTag=data.user.isAdmin?'<span class="avatarRole">管理员</span>':data.user.isFamily?'<span class="avatarRole isFamily">家人</span>':'';
 return `<div class="avatarMenuWrap" id="avatarMenuWrap">
  <button type="button" class="plain avatarTrigger" id="avatarTrigger" aria-haspopup="menu" aria-expanded="false" aria-controls="avatarMenu" title="${e(data.user.username)}">${thumb(data.user.username,data.user.avatar)}</button>
  <div class="avatarPopover" id="avatarMenu" role="menu" hidden>
   <div class="avatarPopoverHead"><strong>${e(data.user.username)}</strong>${roleTag}</div>
   <div class="avatarPopoverList">
    <a role="menuitem" href="#me" data-close-avatar>${i('CircleUserRound',15)}<span>个人主页</span></a>
    <button type="button" role="menuitem" data-op="open-account-security" data-close-avatar>${i('ShieldCheck',15)}<span>账户安全</span></button>
    ${data.user.isAdmin?`<button type="button" role="menuitem" class="avatarItemWithTag" data-op="open-panel/chronicle" data-close-avatar><span class="avatarItemMain">${i('Files',15)}<span>Super Agent 发展历程</span></span><span class="menuAdminTag">管理员</span></button>`:''}
   </div>
   <div class="avatarPopoverFoot">
    <button type="button" role="menuitem" class="avatarLogoutBtn" data-op="logout" data-close-avatar>${i('LogOut',15)}<span>退出登录</span></button>
   </div>
  </div>
 </div>`;
}

let avatarCloseTimer=0;
function bindAvatarHoverMenu(){
 const wrap=$('#avatarMenuWrap'),trigger=$('#avatarTrigger'),menu=$('#avatarMenu');
 if(!wrap||!trigger||!menu)return;
 const setOpen=open=>{
  clearTimeout(avatarCloseTimer);
  menu.hidden=!open;
  wrap.classList.toggle('isOpen',open);
  trigger.setAttribute('aria-expanded',String(open));
 };
 // Hover opens immediately; leaving the combined trigger+menu area closes cleanly after short grace
 wrap.addEventListener('pointerenter',ev=>{
  if(ev.pointerType==='touch')return;
  setOpen(true);
 });
 wrap.addEventListener('pointerleave',ev=>{
  if(ev.pointerType==='touch')return;
  clearTimeout(avatarCloseTimer);
  avatarCloseTimer=setTimeout(()=>setOpen(false),150);
 });
 // Clicking the avatar when already open MUST NOT close it (reduces accidental toggle friction)
 trigger.addEventListener('click',ev=>{
  ev.stopPropagation();
  if(menu.hidden)setOpen(true);
 });
 menu.addEventListener('click',ev=>{
  if(ev.target.closest('[data-close-avatar]'))setOpen(false);
 });
}

document.addEventListener('pointerdown',ev=>{
 const wrap=$('#avatarMenuWrap'),menu=$('#avatarMenu'),trigger=$('#avatarTrigger');
 if(wrap&&menu&&!menu.hidden&&!wrap.contains(ev.target)){
  menu.hidden=true;
  wrap.classList.remove('isOpen');
  trigger?.setAttribute('aria-expanded','false');
 }
});
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'){
  const wrap=$('#avatarMenuWrap'),menu=$('#avatarMenu'),trigger=$('#avatarTrigger');
  if(wrap&&menu&&!menu.hidden){
   menu.hidden=true;
   wrap.classList.remove('isOpen');
   trigger?.setAttribute('aria-expanded','false');
  }
 }
});

let headerUserSig='';
function header(k,force=false){
 const sig=data.user?`${data.user.id}:${data.user.username}:${data.user.avatar||''}:${data.user.isAdmin?1:0}`:'guest';
 const bar=$('#bar');
 const existing=bar.querySelector('.portalHeader');
 if(!force&&existing&&headerUserSig===sig){
  existing.querySelectorAll('nav a').forEach(link=>{
   const dest=(link.getAttribute('href')||'').slice(1);
   const on=dest===k;
   link.classList.toggle('active',on);
   if(on)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  });
  return;
 }
 headerUserSig=sig;
 bar.innerHTML=`<div class="portalHeader">${a('feed','Super <em>Agent</em>','logo')}
 <nav>${a('feed','社区',k==='feed'?'active':'')}${a('inbox','消息',k==='inbox'?'active':'')}</nav>
 <div class="headerRight">${a('search',i('Search')+'<span class="sr">搜索</span>','plain')}${a('write',i('PenLine',15)+'<span>发布</span>','publishNow')}${avatarMenuHtml()}</div></div>`;
 bindAvatarHoverMenu();
 $('#foot').innerHTML='';
}

const kindTag={official:'官方',native:'原生',system:'内置',custom:'自定义'};

function renderAppsOverlayBody(did){
 const dom=domainDefs.find(d=>d.id===did);
 const allApps=getDomainApps(did);
 const visibleApps=overlayEditing?allApps:allApps.filter(x=>!x.hidden);
 const hotBar=dom
  ? `<div class="overlayQuickRow"><span class="overlayDesc">${e(dom.title)} 专属工具与参考站点（共 ${visibleApps.length} 项）</span></div>`
  : `<div class="overlayQuickRow"><span class="overlayDesc">全站已收录应用与工具卡片，点击即用（共 ${visibleApps.length} 项）</span></div>`;

 const cardsHtml=visibleApps.length
  ? visibleApps.map((app,idx)=>{
   const badge=kindTag[app.kind]||'应用';
   const hiddenCls=app.hidden?' isCardHidden':'';
   const ctrl=overlayEditing
    ? `<div class="cardEditCtrl">
        <span class="cardGrip" title="拖动调整顺序">🧩</span>
        <button type="button" class="cardToggleBtn" data-op="overlay-toggle-app/${enc(did)}/${enc(app.id)}">${app.hidden?'恢复显示':'隐藏'}</button>
        ${app.custom?`<button type="button" class="cardDelBtn" data-op="ask-del-app/${enc(did)}/${enc(app.id)}/${enc(app.name)}">删除入口</button>`:''}
       </div>`
    : '';
   const actionHref=app.entry
    ? `<a class="appCardLink" rel="noopener noreferrer" target="_blank" href="${e(app.entry)}">`
    : `<a class="appCardLink" href="#${app.id==='transport'?'tool/transport':'native/'+enc(app.id)}">`;
   const inner=`<div class="appCardTop"><strong>${e(app.name)}</strong><span class="appCardTag">${e(badge)}</span></div>
     <p class="appCardDesc">${e(app.description||'点击直达该应用')}</p>
     <div class="appCardFoot"><span>${app.entry?e(new URL(app.entry).hostname):'站内原生工具'}</span>${!overlayEditing&&app.entry?i('ArrowUpRight',13):''}</div>`;
   return `<article class="appCard${overlayEditing?' isCardPuzzle':''}${hiddenCls}" data-overlay-card="${e(app.id)}" data-overlay-did="${e(did)}" draggable="${overlayEditing?'true':'false'}" style="--jiggle-delay:${(idx%5)*-0.07}s">
    ${overlayEditing?`<div class="appCardBody">${inner}</div>${ctrl}`:`${actionHref}${inner}</a>`}
   </article>`;
  }).join('')
  : `<div class="dockEmpty">当前暂无显示的应用，点右上角「🧩 编辑排序」可恢复或添加。</div>`;

 const addForm=overlayEditing
  ? `<form data-form="add-domain-app/${enc(did)}" class="addCardForm">
      <input name="name" placeholder="应用名称" required maxlength="28" aria-label="应用名称">
      <input name="description" placeholder="一句话简介（如：核素截面在线检索）" required maxlength="80" aria-label="应用简介">
      <input name="entry" type="url" placeholder="https:// 应用地址" required maxlength="400" aria-label="应用地址">
      <button class="solid">+ 添加应用</button>
    </form>`
  : '';

 return `${hotBar}<div class="appCardScroll"><div class="appCardGrid${overlayEditing?' isEditingGrid':''}">${cardsHtml}</div></div>${addForm}`;
}

function openAppsOverlay(did){
 overlayCtx={type:'apps',did};
 overlayEditing=false;
 const dom=domainDefs.find(d=>d.id===did);
 const title=dom?`${dom.title} · 领域应用`:'全部领域应用';
 popup(title,renderAppsOverlayBody(did),'modal-lg appsOverlayModal');
}

function refreshAppsOverlay(){
 if(!pop.open||overlayCtx?.type!=='apps')return;
 const cap=$('.cap',pop)?.outerHTML||'';
 pop.innerHTML=cap+renderAppsOverlayBody(overlayCtx.did);
 refreshDockInPlace();
}

function openGroupOverlay(gid){
 overlayCtx={type:'group',gid};
 overlayEditing=false;
 const {orderedGroups}=getHierState();
 const g=orderedGroups.find(x=>x.id===gid);
 if(!g)return;
 const cards=g.itemsOrdered.filter(x=>x.enabled).map(it=>{
  const body=`<div class="appCardTop"><strong>${e(it.label)}</strong><span class="appCardTag${it.stage?' isStageTag':''}">${e(it.stage||g.title)}</span></div>
   <p class="appCardDesc">${e(it.desc||'直达服务')}</p>
   <div class="appCardFoot"><span>${it.href?e(new URL(it.href).hostname):'首页悬浮视图'}</span>${it.href?i('ArrowUpRight',13):''}</div>`;
  if(it.href)return `<article class="appCard"><a class="appCardLink" rel="noopener noreferrer" target="_blank" href="${e(it.href)}">${body}</a></article>`;
  if(it.overlay)return `<article class="appCard"><button type="button" class="appCardLink appCardBtn" data-op="open-panel/${enc(it.overlay)}">${body}</button></article>`;
  return `<article class="appCard"><a class="appCardLink" href="#${e(it.route||'feed')}">${body}</a></article>`;
 }).join('')||'<div class="dockEmpty">本组暂无启用插件</div>';
 popup(g.title,`<p class="muted">${e(g.subtitle)}</p><div class="appCardScroll"><div class="appCardGrid">${cards}</div></div>`,'modal-lg appsOverlayModal');
}

let accessFilterState={role:'all',q:''};
function bindAccessConsoleFilters(root){
 const input=root.querySelector('[data-access-search]');
 const btns=[...root.querySelectorAll('[data-access-filter]')];
 const cards=[...root.querySelectorAll('[data-access-member]')];
 const empty=root.querySelector('[data-access-empty]');
 const counter=root.querySelector('[data-access-visible-count]');
 if(!input||!btns.length)return;
 const apply=()=>{
  const q=accessFilterState.q.trim().toLowerCase();
  const role=accessFilterState.role;
  let visible=0;
  for(const card of cards){
   const okRole=role==='all'||(role==='family'?card.dataset.family==='1':card.dataset.role===role);
   const okText=!q||(card.dataset.search||'').includes(q);
   const show=okRole&&okText;
   card.hidden=!show;
   if(show)visible++;
  }
  if(counter)counter.textContent=String(visible);
  if(empty)empty.hidden=visible>0;
  for(const btn of btns){
   const active=btn.dataset.accessFilter===role;
   btn.classList.toggle('isActive',active);
   btn.setAttribute('aria-selected',String(active));
  }
 };
 input.value=accessFilterState.q;
 input.addEventListener('input',()=>{accessFilterState.q=input.value;apply();});
 for(const btn of btns){
  btn.addEventListener('click',()=>{accessFilterState.role=btn.dataset.accessFilter;apply();});
 }
 apply();
}

let overlayUnmount=null;
function clearOverlayUnmount(){
 try{overlayUnmount?.()}catch{}
 overlayUnmount=null;
}
pop.addEventListener('close',clearOverlayUnmount);

function badgeModalCapAdmin(cap){
 if(!cap)return;
 const heading=cap.querySelector('strong,h2');
 if(heading&&!cap.querySelector('.capAdminTag')){
  const wrap=document.createElement('span');
  wrap.className='capTitleWrap';
  heading.replaceWith(wrap);
  wrap.append(heading);
  const tag=document.createElement('span');
  tag.className='capAdminTag';
  tag.textContent='管理员';
  wrap.append(tag);
 }
}

async function openLivePanelOverlay(panelKind,arg,opts={}){
 if(!data.user){returnTo=current();login();return}
 if(!data.user.isAdmin){notify('当前账号没有管理权限');return}
 const keepScroll=opts.preserveScroll&&pop.open&&overlayCtx?.panelKind===panelKind;
 const prevScroll=keepScroll?($('.overlayLivePane',pop)?.scrollTop||0):0;
 if(!keepScroll)clearOverlayUnmount();
 overlayCtx={type:'panel',panelKind,arg};
 overlayEditing=false;
 const titleMap={
  services:'服务与数据',
  console:'中枢控制台',
  chronicle:'Super Agent 发展历程',
  server:'主机资源',
  handoff:'多入口接续',
  access:'账号与项目审批',
  flywheel:`${topics[arg]||arg} · 信源飞轮`
 };
 const modalCls=panelKind==='console'
  ? 'modal-xl consoleEmbedModal'
  : panelKind==='chronicle'
    ? 'modal-xl chronicleModal'
    : (panelKind==='access'||panelKind==='services'?'modal-xl appsOverlayModal':'modal-lg appsOverlayModal');

 if(panelKind==='console'){
  const fullUrl=consoleOrigin?(consoleOrigin+'/'):'';
  const embedUrl=consoleOrigin?(consoleOrigin+'/?tab=overview&embed=1'):'';
  popup(titleMap.console,`<div class="embedShell"><iframe class="embedFrame" src="${embedUrl}" title="中枢控制台" loading="eager"></iframe></div>`,modalCls);
  const cap=$('.cap',pop);
  badgeModalCapAdmin(cap);
  if(cap){
   const closeBtn=cap.querySelector('button');
   const reloadBtn=document.createElement('button');
   reloadBtn.type='button';
   reloadBtn.className='modalExtLink';
   reloadBtn.innerHTML=`${i('RefreshCw',13)} 重载`;
   reloadBtn.onclick=()=>{const f=$('.embedFrame',pop);if(f)f.src=embedUrl+'&_='+Date.now();};
   const ext=document.createElement('a');
   ext.className='modalExtLink';
   ext.href=fullUrl;
   ext.target='_blank';
   ext.rel='noopener noreferrer';
   ext.title='如首次打开提示需登录中枢，点此激活站主会话一次后回来点「重载」即可';
   ext.innerHTML=`新窗口打开 ${i('ArrowUpRight',13)}`;
   const tools=document.createElement('div');
   tools.className='modalCapTools';
   tools.append(reloadBtn,ext);
   if(closeBtn)tools.append(closeBtn);
   cap.append(tools);
  }
  return;
 }

 try{
  let html='',chronLedger=null;
  if(panelKind==='chronicle'){
   chronLedger=await get('folio/milestones');
   html=await chronicleView(chronLedger);
  }else{
   html=panelKind==='services'
    ? ''
    : panelKind==='server'
      ? await server(false,true)
      : panelKind==='handoff'
        ? await server(true,true)
        : panelKind==='access'
          ? await accessApproval(true)
          : await flywheel(arg);
  }
  if(keepScroll&&pop.open){
   const pane=$('.overlayLivePane',pop);
   if(pane){pane.innerHTML=html;pane.scrollTop=prevScroll;}
  }else{
   popup(titleMap[panelKind]||'实况面板',`<div class="overlayLivePane">${html}</div>`,modalCls);
   badgeModalCapAdmin($('.cap',pop));
  }
  if(panelKind==='access')bindAccessConsoleFilters(pop);
  if(panelKind==='chronicle'){
   const pane=$('.overlayLivePane',pop);
   if(pane)overlayUnmount=mountChronicle(pane,chronLedger);
  }
 }catch(err){
  popup(titleMap[panelKind]||'实况面板',`<p class="error">${e(err.message||'读取失败')}</p>`,modalCls);
  badgeModalCapAdmin($('.cap',pop));
 }
}

const capName={apps:'应用',admin:'后台',flywheel:'飞轮'};

function pluginGroupOptions(){
 const {orderedGroups}=getHierState();
 return orderedGroups.filter(g=>g.kind==='plugins').map(g=>`<option value="${e(g.id)}">${e(g.title)}</option>`).join('')+`<option value="custom-ext">自定义扩展</option>`;
}

function openAddCustomModal(){
 popup('添加入口',`<p class="muted">向左侧模块栏添加自定义直达链接；排序、隐藏或删除统一在左栏编辑中操作。</p>
 <form data-form="addmod" class="addModForm">
  <input name="label" placeholder="入口名称（如：论文库）" required maxlength="20" aria-label="入口名称">
  <input name="href" type="url" placeholder="https:// 目标地址" required maxlength="400" aria-label="直达地址">
  <select name="group" aria-label="归属大模块">${pluginGroupOptions()}</select>
  <button class="solid">添加入口</button>
 </form>`,'modal-md');
}

async function openMallModal(){
 if(!data.user){returnTo=current();login();return}
 overlayCtx={type:'mall'};
 try{
  const [s,friends]=await Promise.all([get('store'),get('social/friends')]);
  const bal=Number.isFinite(Number(s?.balance))?Math.min(9999,Math.max(0,Math.trunc(Number(s.balance)))):Number(data.walletBalance??0);
  data.walletBalance=bal;
  syncEconomyBar();
  const rose=s?.products?.rose||{name:'一束玫瑰',coin_cost:5};
  const friendRows=friends.length
   ? friends.map(f=>`<div class="mallRecipientRow"><div class="mallFriendInfo">${thumb(f.username,f.avatar)}<strong class="mallRecipName">${e(f.username)}</strong></div><button type="button" class="mallSendBtn" data-op="present/${f.id}">赠送 · ${rose.coin_cost} 狗狗币</button></div>`).join('')
   : '<p class="mallEmpty">互相关注后即可在此使用狗狗币赠送礼遇。</p>';
  popup('商城',`<div class="mallCleanWrap">
   <div class="mallTopLine">
    <span class="mallSubtitle">精选礼遇</span>
    <div class="mallTopRight">
     <div class="mallBalInline" title="当前狗狗币余额">${dogeCoinSvg(17)}<strong class="econCoinNum mallBalNum">${bal}</strong><span class="econCoinUnit">狗狗币</span></div>
     <button type="button" class="mallLedgerLink" data-op="open-wallet">收支明细</button>
    </div>
   </div>
   <section class="mallShelfList" aria-label="商品列表">
    <article class="mallShelfItem">
     <div class="mallRoseArt">${roseArtSvg(44)}</div>
     <div class="mallShelfInfo">
      <div class="mallShelfHead"><h3>一束玫瑰</h3><span class="mallPriceInline">${dogeCoinSvg(14)}<b>${rose.coin_cost}</b> 狗狗币</span></div>
      <p>向互相关注的成员送出一束玫瑰，记录彼此的站内心意。</p>
     </div>
    </article>
   </section>
   <section class="mallGiveSection">
    <div class="mallGiveTitle">选择赠送对象</div>
    <div class="mallRecipientList">${friendRows}</div>
   </section>
  </div>`,'modal-md mallCleanDialog');
 }catch(err){
  popup('商城',`<p class="error">${e(err.message||'商城读取失败')}</p>`,'modal-md');
 }
}

async function openWalletModal(){
 if(!data.user){returnTo=current();login();return}
 overlayCtx={type:'wallet'};
 try{
  const w=await get('wallet');
  const bal=Number.isFinite(Number(w?.balance))?Math.min(9999,Math.max(0,Math.trunc(Number(w.balance)))):0;
  data.walletBalance=bal;
  syncEconomyBar();
  const kindMap={welcome:'注册赠送',gift:'收到礼物',gift_sent:'送出礼物',mail_reward:'福利奖励'};
  const rows=(w?.transactions||[]).map(x=>`<div class="ledgerRow"><div><strong>${e(kindMap[x.transaction_type]||x.transaction_type)}</strong><small>${time(x.created_at)}</small></div><b class="ledgerAmt ${x.amount>0?'amtPos':'amtNeg'}">${x.amount>0?'+':''}${x.amount} 狗狗币</b></div>`).join('')||'<p class="mallEmpty">暂无收支明细</p>';
  popup('收支明细',`<div class="mallCleanWrap">
   <div class="mallTopLine">
    <button type="button" class="mailBackBtn" data-op="open-mall">${i('ArrowLeft',14)}<span>返回商城</span></button>
    <div class="mallBalInline">${dogeCoinSvg(17)}<strong class="econCoinNum mallBalNum">${bal}</strong><span class="econCoinUnit">狗狗币</span></div>
   </div>
   <div class="ledgerList mallLedgerScroll">${rows}</div>
  </div>`,'modal-md mallCleanDialog');
 }catch(err){
  popup('收支明细',`<p class="error">${e(err.message||'收支明细读取失败')}</p>`,'modal-md');
 }
}

// Unified Account Security & Cross-Site Account Merge Modal (synchronized visually with 账号与项目审批)
let secModalState={tab:'security',linkedAccounts:[],primaryId:null,projectKeep:{}};
function renderAccountSecurityHtml(sessions,accessOv){
 const u=data.user;
 const isAdm=Boolean(u.isAdmin);
 const rawItems=(accessOv?.items||[]).map(it=>({
  id:it.id,
  label:canonicalAppLabel(it.label||it.id),
  status:isAdm?'approved':it.status
 }));
 // Privacy guard: non-admin users ONLY see platforms actually granted to them (never enumerate ungranted private apps)
 const defaultApps=isAdm
  ? (rawItems.length?rawItems:[
     {id:'family-hub',label:'爱家',status:'approved'},
     {id:'immich',label:'家庭相册',status:'approved'},
     {id:'customize',label:'轻织工坊',status:'approved'},
     {id:'dsa',label:'Daily Stock Analysis',status:'approved'},
     {id:'interspec',label:'InterSpec 能谱分析',status:'approved'},
     {id:'mcs',label:'游戏面板',status:'approved'},
     {id:'dsh',label:'DSH 智能体',status:'approved'}
    ])
  : rawItems.filter(it=>it.status==='approved');
 const accList=[
  {id:u.id,username:u.username,login_name:accessOv?.login_name||u.username,role:isAdm?'管理员':u.isFamily?'家人':'成员',current:true},
  ...secModalState.linkedAccounts
 ];
 if(!secModalState.primaryId||!accList.some(a=>a.id===secModalState.primaryId))secModalState.primaryId=u.id;

 const tabBar=`<div class="secTopRow">
  <div class="accessFilterPills" role="tablist" aria-label="账户安全分区">
   <button type="button" class="accessFilterBtn${secModalState.tab==='security'?' isActive':''}" data-op="sec-tab/security" role="tab" aria-selected="${secModalState.tab==='security'}">密码与设备</button>
   <button type="button" class="accessFilterBtn${secModalState.tab==='accounts'?' isActive':''}" data-op="sec-tab/accounts" role="tab" aria-selected="${secModalState.tab==='accounts'}">全站账户与合并${secModalState.linkedAccounts.length?` (${accList.length})`:''}</button>
  </div>
  <span class="secMetaHint">统一通行证 · ID ${e(fmtUid(u.id))}</span>
 </div>`;

 if(secModalState.tab==='security'){
  const sessRows=(sessions||[]).slice(0,6).map(x=>`<div class="secSessRow">
   <div class="secSessInfo">${i('Monitor',14)}<div><strong>${e(x.device||'浏览器会话')}</strong><small>${time(x.created_at)}</small></div></div>
   ${x.current?'<span class="badgeOk uxBadge">当前</span>':b('sec-revoke/'+x.id,'退出','secMiniBtn')}
  </div>`).join('')||'<p class="muted">暂无活跃会话</p>';
  return `<div class="accessConsole secModalWrap">${tabBar}
   <div class="secTwoColGrid">
    <section class="accessMemberCard secCard">
     <div class="secCardTitle"><h3>统一登录账号与密码</h3><small>修改后全站联动项目同步生效</small></div>
     <form class="secCompactForm" data-form="credentials">
      <label>当前密码<input name="current_password" type="password" required autocomplete="current-password" placeholder="输入当前密码"></label>
      <div class="secFieldPair">
       <label>新登录名（留空不改）<input name="new_login_name" maxlength="24" autocomplete="username" placeholder="2–24 位字符"></label>
       <label>新密码（留空不改）<input name="new_password" minlength="8" type="password" autocomplete="new-password" placeholder="至少 8 位"></label>
      </div>
      <div class="secFormFoot"><button class="mallSendBtn">保存密码设置</button></div>
     </form>
    </section>
    <section class="accessMemberCard secCard">
     <div class="secCardTitle"><h3>登录设备（${(sessions||[]).length}）</h3><small>异地或旧设备可一键下线</small></div>
     <div class="secSessList">${sessRows}</div>
    </section>
   </div>
  </div>`;
 }

 const hasMulti=accList.length>1;
 const accountCards=accList.map(acc=>{
  const isPrimary=secModalState.primaryId===acc.id;
  const visibleApps=defaultApps.length?defaultApps:[{id:'sa-core',label:'Super Agent 通行证',status:'approved'}];
  const chips=visibleApps.map(app=>{
   const keptBy=secModalState.projectKeep[app.id]??secModalState.primaryId;
   if(hasMulti){
    const picked=keptBy===acc.id;
    return `<button type="button" class="permChip${picked?' isGranted':' isNone'}" data-op="sec-pick-proj/${enc(app.id)}/${acc.id}" title="选择保留账号「${e(acc.username)}」在「${e(app.label)}」的数据"><span class="permMark">${picked?'✓':'○'}</span><span class="permLabel">${e(app.label)}</span></button>`;
   }
   const on=acc.current&&(app.status==='approved'||isAdm);
   return `<span class="permChip ${on?'isGranted':'isNone'}"><span class="permMark">${on?'✓':'—'}</span><span class="permLabel">${e(app.label)}</span></span>`;
  }).join('');
  return `<article class="accessMemberCard secAccCard${isPrimary&&hasMulti?' isPrimaryKeep':''}">
   <div class="secAccHead">
    <div class="secAccWho">
     <strong>${e(acc.username)}</strong>
     <span class="roleBadge ${acc.role==='管理员'?'roleAdmin':acc.role==='家人'?'roleFamily':'roleMember'}">${e(acc.role)}</span>
     <span class="secIdTag">ID ${e(fmtUid(acc.id))}</span>
     ${acc.current?'<span class="badgeOk uxBadge">当前登录</span>':'<span class="badgeWarn uxBadge">待合并</span>'}
    </div>
    <div class="secAccCtrl">
     ${hasMulti?`<button type="button" class="secKeepBtn${isPrimary?' isPicked':''}" data-op="sec-pick-primary/${acc.id}">${isPrimary?'✓ 保留此 ID 与昵称':'选为保留主账号'}</button>`:''}
     ${!acc.current?`<button type="button" class="secMiniBtn" data-op="sec-unlink/${acc.id}">移出对比</button>`:''}
    </div>
   </div>
   <div class="accessMatrixRow secMatrixRow">${chips}</div>
  </article>`;
 }).join('');

 const mergeActionBar=hasMulti
  ? `<div class="secMergeFoot">
      <span>合并将保留主账号 <strong>ID ${e(fmtUid(secModalState.primaryId))}</strong>，舍弃其余重复 ID/昵称，并按上方所选项目保留对应数据。</span>
      <button type="button" class="mallSendBtn" data-op="sec-submit-merge">提交账户合并方案</button>
     </div>`
  : '';

 return `<div class="accessConsole secModalWrap">${tabBar}
  <div class="secAccountStack">${accountCards}</div>
  ${mergeActionBar}
  <section class="accessMemberCard secLinkBox">
   <div class="secCardTitle"><h3>添加名下另一账号进行对比合并</h3><small>验证你误注册的另一个本站账号（不切换当前登录态），并排选择各项目保留哪个账号数据</small></div>
   <form class="secLinkForm" data-form="sec-verify-dup">
    <input name="username" required maxlength="50" placeholder="另一个账号的登录名" aria-label="另一账号登录名">
    <input name="password" type="password" required placeholder="该账号密码（仅用于本人核验）" aria-label="另一账号密码">
    <button class="accessRefreshBtn">验证并加入对比</button>
   </form>
  </section>
 </div>`;
}


const urlParams=new URLSearchParams(location.search);
const isSecEmbed=location.pathname.startsWith('/account-security-embed')||(urlParams.get('embed')==='account-security')||(urlParams.get('embed')==='1'&&location.pathname.startsWith('/account'));
let embedParentOrigin='';
function trustedParentOrigin(){
 if(embedParentOrigin)return embedParentOrigin;
 try{
  if(document.referrer){
   const o=new URL(document.referrer).origin;
   if(isTrustedSiblingOrigin(o))return o;
  }
 }catch{}
 return location.origin;
}
function identityPayload(){
 return data.user?{id:data.user.id,username:data.user.username,avatar:data.user.avatar||'',isAdmin:!!data.user.isAdmin,isFamily:!!data.user.isFamily}:null;
}
function postParentIdentity(type='sa:identity-state',explicitTarget,explicitSource){
 if(!(window.parent&&window.parent!==window))return;
 const target=explicitTarget||trustedParentOrigin();
 if(!target)return;
 const win=explicitSource||window.parent;
 try{win.postMessage({type,user:identityPayload()},target);}catch{}
}
function notifyParentIdentity(){postParentIdentity('sa:identity-updated');}
if(isSecEmbed){
 window.addEventListener('message',async ev=>{
  if(!isTrustedSiblingOrigin(ev.origin))return;
  embedParentOrigin=ev.origin;
  if(ev.data?.type==='sa:probe'){
   postParentIdentity('sa:identity-state',ev.origin,ev.source);
   return;
  }
  if(ev.data?.type==='sa:logout'){
   try{if(data.token)await api('auth/logout','POST',{});}catch{}
   data.token='';data.user=null;data.role='';
   try{localStorage.removeItem('folio-token');localStorage.removeItem('token');localStorage.removeItem('auth_token');}catch{}
   postParentIdentity('sa:identity-state',ev.origin,ev.source);
   try{ev.source?.postMessage({type:'sa:logged-out'},ev.origin);}catch{}
  }
 });
}
async function renderSecEmbedView(tabName){
 postParentIdentity('sa:identity-state');
 if(urlParams.get('probe')==='1'){document.body.classList.add('isEmbedSec');return;}
 if(tabName)secModalState.tab=tabName;
 document.body.classList.add('isEmbedSec');
 document.title='账户安全 · Super Agent';
 if(!data.user){
  page.innerHTML=`<div class="embedSecShell"><div class="embedSecAuthCard">
   <h2>登录 Super Agent 统一账号</h2>
   <p>登录后即可统一管理全站所有联动项目的密码、活跃设备与跨站账号合并。</p>
   <form class="secCompactForm" data-form="embed-login">
    <label>登录账号<input name="username" required maxlength="32" autocomplete="username" placeholder="输入主站登录名"></label>
    <label>密码<input name="password" type="password" required autocomplete="current-password" placeholder="输入密码"></label>
    <div class="secFormFoot"><button class="mallSendBtn">登录并进入账户安全</button></div>
   </form>
  </div></div>`;
  page.setAttribute('aria-busy','false');
  return;
 }
 try{
  const [sessions,accessOv]=await Promise.all([
   get('me/sessions').catch(()=>[]),
   get('access/overview').catch(()=>null)
  ]);
  page.innerHTML=`<div class="embedSecShell"><div class="overlayLivePane">${renderAccountSecurityHtml(sessions,accessOv)}</div></div>`;
 }catch(err){
  page.innerHTML=`<div class="embedSecShell"><p class="error">${e(err.message||'读取账户安全失败')}</p></div>`;
 }
 page.setAttribute('aria-busy','false');
}

async function openAccountSecurityModal(tabName){
 if(isSecEmbed){return renderSecEmbedView(tabName);}
 if(!data.user){returnTo=current();login();return}
 if(tabName)secModalState.tab=tabName;
 overlayCtx={type:'account-security'};
 try{
  const [sessions,accessOv]=await Promise.all([
   get('me/sessions').catch(()=>[]),
   get('access/overview').catch(()=>null)
  ]);
  const html=renderAccountSecurityHtml(sessions,accessOv);
  if(pop.open&&overlayCtx?.type==='account-security'){
   const pane=$('.overlayLivePane',pop);
   if(pane){pane.innerHTML=html;return;}
  }
  popup('账户安全',`<div class="overlayLivePane">${html}</div>`,'modal-xl appsOverlayModal');
 }catch(err){
  popup('账户安全',`<p class="error">${e(err.message||'读取账户安全失败')}</p>`,'modal-xl appsOverlayModal');
 }
}

async function retiredModulesRoute(){
 dockEditing=true;
 if(data.user){syncWalletBalance();if(data.user.isAdmin)syncLiveSvcStates(true);}
 history.replaceState({inside:true},'','#feed');
 return await feed();
}
async function retiredServicesRoute(){
 history.replaceState({inside:true},'','#feed');
 const html=await feed();
 if(data.user?.isAdmin)setTimeout(()=>openPanel('console'),30);
 return html;
}

// Live FLIP Squeeze Drag-and-Drop for Sidebar Groups & Sub-Items
let dragNode=null;
function flipSqueeze(container,selector,moveFn){
 const items=[...container.querySelectorAll(selector)];
 const before=new Map(items.map(el=>[el,el.getBoundingClientRect().top]));
 moveFn();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduced)return;
 for(const el of items){
  if(el===dragNode)continue;
  const oldTop=before.get(el);
  if(oldTop===undefined)continue;
  const dy=oldTop-el.getBoundingClientRect().top;
  if(Math.abs(dy)<1)continue;
  el.style.transition='none';
  el.style.transform=`translate3d(0,${dy}px,0)`;
  el.getBoundingClientRect();
  el.style.transition='transform 210ms cubic-bezier(0.22, 1, 0.36, 1)';
  el.style.transform='';
 }
}
function persistLiveDockOrder(){
 const aside=$('#moduleRail');
 if(!aside)return;
 const p=prefs();
 const grps=[...aside.querySelectorAll('.modGroupStack > .modGroup[data-group]')];
 if(grps.length)p.groupOrder=grps.map(g=>g.dataset.group);
 const doms=[...aside.querySelectorAll('.modGroup[data-group="domains"] .modTile[data-kind="domain"]')];
 if(doms.length)p.domainOrder=doms.map(t=>t.dataset.mod);
 p.itemOrder=p.itemOrder||{};
 for(const g of grps){
  const gid=g.dataset.group;
  if(gid==='domains')continue;
  const subs=[...g.querySelectorAll('.modTile[data-kind="sub"]')];
  if(subs.length)p.itemOrder[gid]=subs.map(t=>t.dataset.mod);
 }
 persist(p);
}

document.addEventListener('dragstart',ev=>{
 if(!dockEditing)return;
 const sub=ev.target.closest('.modTile[data-kind="sub"],.modTile[data-kind="domain"]');
 if(sub){
  ev.stopPropagation();
  dragNode=sub;
  dragPayload={kind:sub.dataset.kind,group:sub.dataset.group,id:sub.dataset.mod,moved:false};
  $('#moduleRail')?.classList.add('isReordering');
  sub.classList.add('isDragging');
  ev.dataTransfer.effectAllowed='move';
  ev.dataTransfer.setData('text/plain',sub.dataset.kind+':'+sub.dataset.mod);
  return;
 }
 const grp=ev.target.closest('.modGroup[data-kind="group"]');
 if(grp){
  dragNode=grp;
  dragPayload={kind:'group',id:grp.dataset.group,moved:false};
  $('#moduleRail')?.classList.add('isReordering');
  grp.classList.add('isDragging');
  ev.dataTransfer.effectAllowed='move';
  ev.dataTransfer.setData('text/plain','group:'+grp.dataset.group);
 }
});

document.addEventListener('dragover',ev=>{
 if(!dockEditing||!dragPayload||!dragNode)return;
 if(dragPayload.kind==='domain'||dragPayload.kind==='sub'){
  const tile=ev.target.closest(`.modTile[data-kind="${dragPayload.kind}"]`);
  if(!tile||tile===dragNode||tile.dataset.group!==dragPayload.group)return;
  ev.preventDefault();ev.stopPropagation();
  const list=tile.parentElement;
  const rect=tile.getBoundingClientRect();
  const after=ev.clientY>(rect.top+rect.height/2);
  const already=after?(tile.nextElementSibling===dragNode):(tile.previousElementSibling===dragNode);
  if(already)return;
  dragPayload.moved=true;
  flipSqueeze(list,':scope > .modTile',()=>{
   if(after)tile.after(dragNode);else tile.before(dragNode);
  });
 }else if(dragPayload.kind==='group'){
  const grp=ev.target.closest('.modGroup[data-kind="group"]');
  if(!grp||grp===dragNode)return;
  ev.preventDefault();
  const stack=grp.parentElement;
  const rect=grp.getBoundingClientRect();
  const after=ev.clientY>(rect.top+rect.height/2);
  const already=after?(grp.nextElementSibling===dragNode):(grp.previousElementSibling===dragNode);
  if(already)return;
  dragPayload.moved=true;
  flipSqueeze(stack,':scope > .modGroup',()=>{
   if(after)grp.after(dragNode);else grp.before(dragNode);
  });
 }
});

document.addEventListener('drop',ev=>{
 if(!dockEditing||!dragPayload)return;
 ev.preventDefault();
 if(dragPayload.moved)persistLiveDockOrder();
});

document.addEventListener('dragend',()=>{
 if(dragPayload?.moved)persistLiveDockOrder();
 $('#moduleRail')?.classList.remove('isReordering');
 dragPayload=null;dragNode=null;overlayDragId='';
 document.querySelectorAll('.modTile,.modGroup').forEach(el=>{
  el.classList.remove('isDragging','dropBefore','dropAfter');
  el.style.transition='';el.style.transform='';
 });
});

function saveSession(x){
 if(!x)clearSamples();
 data.token=x?.token||'';data.user=x?.user||null;data.feed=null;
 if(x)localStorage.setItem(sessionKey,JSON.stringify({...x.user,isAdmin:x.isAdmin,token:x.token}));
 else localStorage.removeItem(sessionKey);
 configure();
}
const pages={services:retiredServicesRoute,feed,post,write,search,apps:catalog,tool,person,inbox,me:async(k,r)=>{if(k==='wallet'){setTimeout(()=>openWalletModal(),20);return account('home');}if(k==='gift'){setTimeout(()=>openMallModal(),20);return account('home');}if(k==='settings'||k==='sessions'){setTimeout(()=>openAccountSecurityModal('security'),20);return account('home');}return account(k,r);},server:()=>server(false),handoff:()=>server(true),hot:flywheel,native:openNative,modules:retiredModulesRoute};
function move(to){if(current()===to)return render(true);dockEditing=false;history.pushState({inside:true},'','#'+to);return render()}
function back(){if(history.state?.inside)history.back();else move('feed')}
function secure(next){if(data.user)return true;returnTo=next;login();return false}
function identity(){
 move('me');
}
async function signed(x){saveSession(x);pop.close();const dest=returnTo||current();returnTo=null;await move(dest);syncWalletBalance();notify('登录成功')}
import {mediaReader} from './media.js';
const reader=mediaReader(post,current,index=>{slide=index});

const shellRoutes=new Set(['services','feed','apps','inbox','modules','server','handoff','hot','search','me','person']);

let shellUserSig='';
async function render(keep=false){
 const existingDock=$('.productRail.dock');
 if(existingDock)dockScrollTop=existingDock.scrollTop;
 reader.reset();
 const seq=++serial,addr=current(),[key,...args]=segments(addr),same=addr===data.active;
 const curScrollEl=$('.publication')||$('.standaloneScroll');
 if(data.active)pos.set(data.active,{y:curScrollEl?curScrollEl.scrollTop:scrollY,focus:document.activeElement?.getAttribute('href'),idx:data.feed?.idx});
 const restore=pos.get(addr);
 if(!same)stopNative();
 data.active=addr;slide=0;pop.close();header(key);
 // Instant optimistic tab highlight on feedbar before async fetch resolves
 if(key==='feed'){
  document.querySelectorAll('.feedbar .tabs a').forEach(link=>{
   const h=(link.getAttribute('href')||'').slice(1);
   const on=h===addr||(addr==='feed'&&h==='feed');
   link.classList.toggle('selected',on);
   link.setAttribute('aria-current',on?'page':'false');
  });
 }
 if(blob){URL.revokeObjectURL(blob);blob=''}
 const _t={server:'中枢控制台',handoff:'多入口接续',hot:'信源飞轮',apps:'领域应用',native:'应用',write:'发布',me:'个人主页',inbox:'消息'}[key];
 document.title=_t?(_t+' · Super Agent'):'Super Agent';
 let html;
 try{
  if(['services','me','write','inbox','server','handoff','hot','native'].includes(key)&&!data.user){returnTo=addr;html=blank('请使用本站账号登录',b('login','登录','solid'));login()}
  else if(['services','server','handoff','hot'].includes(key)&&!data.user.isAdmin)html=blank('当前账号没有管理权限',a('feed','返回社区','link'));
  else if(!Object.hasOwn(pages,key))html=blank('找不到这个页面',a('feed','返回社区','link'));
  else html=await pages[key](...args);
 }catch(err){
  if(seq!==serial)return;
  if(err.code===401&&data.user){saveSession(null);header(key,true);returnTo=addr;login()}
  html=blank(err.message,b('retry','重试','solid')+a('feed','返回社区','link'));
 }
 if(seq!==serial)return;
 dispose?.();dispose=null;
 document.body.classList.add('hasDirectory');
 const wantShell=shellRoutes.has(key)&&Boolean(data.cat);
 const curShellSig=data.user?`${data.user.id}:${data.user.isAdmin?1:0}:${data.user.isFamily?1:0}`:'guest';
 const existingInner=wantShell?$('.browseLayout > .publication > .publicationInner'):null;
 // Reuse mounted shell + left sidebar across all shell routes -> ZERO sidebar/header flicker!
 if(existingInner&&shellUserSig===curShellSig){
  existingInner.innerHTML=html;
  const aside=$('#moduleRail');
  if(aside&&aside.classList.contains('dockEditing')!==dockEditing){
   refreshDockInPlace();
  }
 }else{
  shellUserSig=wantShell?curShellSig:'';
  page.innerHTML=wantShell?withShell(html):`<div class="standaloneScroll"><div class="standaloneInner">${html}</div>${paneFooterHtml()}</div>`;
  bindDockScrollPersistence();
 }
 page.removeAttribute('aria-busy');page.className=key==='desk'?'admin-page':'';

 if($('.deck')){
  try{const editor=await import('./deck.js');if(seq!==serial)return;dispose=editor.mount($('.deck'),data.user?.id||'guest')}
  catch{page.innerHTML=blank('编辑器加载失败。',b('retry','重试','solid'))}
 }
 if($('.stream')){
  dispose=arrange();
 }
 const navLink=$('.portalHeader nav a.active');
 if(navLink){
  navLink.setAttribute('aria-current','page');
  const strip=navLink.parentElement;
  if(strip.scrollWidth>strip.clientWidth)strip.scrollLeft=navLink.offsetLeft-strip.offsetLeft-(strip.clientWidth-navLink.clientWidth)/2;
 }
 if($('.bubbles'))$('.bubbles').scrollTop=$('.bubbles').scrollHeight;
 if(key==='search'&&!args[0])$('.search input')?.focus({preventScroll:true});
 else if(!same)page.focus({preventScroll:true});
 if(restore?.focus&&keep)[...page.querySelectorAll('a')].find(x=>x.getAttribute('href')===restore.focus)?.focus({preventScroll:true});
 const nextScrollEl=$('.publication')||$('.standaloneScroll');
 const targetY=keep&&restore?restore.y:0;
 if(nextScrollEl)nextScrollEl.scrollTop=targetY;
 scrollTo({top:targetY,behavior:'instant'});
 syncHeaderGlass();
}

async function act(value,btn){
 const [cmd,x,z,w]=segments(value);
 switch(cmd){
 case 'toggle-rail':{
  const aside=$('#moduleRail')
  if(!aside)return
  if(dockEditing){notify('请先固定模块');return}
  const expanded=aside.classList.toggle('isOpen')
  $('.railQuick [aria-controls]').setAttribute('aria-expanded',String(expanded))
  break
 }
 case 'dock-edit':
  preEditSnapshot=localStorage.getItem(key());
  dockEditing=true;refreshDockInPlace();if(data.user){syncWalletBalance();if(data.user.isAdmin)syncLiveSvcStates(true);}break;
 case 'dock-done':
  preEditSnapshot=null;
  dockEditing=false;closeStopPopover();refreshDockInPlace();notify('模块布局已固定');break;
 case 'dock-cancel':
  if(preEditSnapshot===null)localStorage.removeItem(key());
  else localStorage.setItem(key(),preEditSnapshot);
  preEditSnapshot=null;configure();
  dockEditing=false;closeStopPopover();refreshDockInPlace();notify('已放弃本次编辑');break;
 case 'dock-reset-default':{
  const p=prefs();
  delete p.groupOrder;delete p.enabledGroups;delete p.domainOrder;delete p.enabledDomains;
  delete p.itemOrder;delete p.enabledItems;delete p.domainChips;delete p.trash;delete p.purged;
  persist(p);refreshDockInPlace();
  notify('已恢复默认顺序与显示');
  break;
 }
 case 'dock-toggle-all':{
  const {orderedGroups,p}=getHierState();
  const vis=orderedGroups.filter(g=>dockEditing||(g.enabled&&!g.softDeleted));
  const allCol=vis.length>0&&vis.every(g=>g.collapsed);
  p.collapsed=allCol?[]:vis.map(g=>g.id);
  persist(p);refreshDockInPlace();
  break;
 }
 case 'toggle-cap':
  toggleDomainQuickCap(x,z);refreshDockInPlace();break;
 case 'dock-add-custom':
  openAddCustomModal();break;
 case 'open-mall':
  await openMallModal();break;
 case 'open-account-security':
  await openAccountSecurityModal('security');break;
 case 'sec-tab':
  await openAccountSecurityModal(x||'security');break;
 case 'sec-revoke':
  await api('me/sessions/'+x,'DELETE');
  await openAccountSecurityModal('security');
  notify('设备已下线');break;
 case 'sec-pick-primary':
  secModalState.primaryId=Number(x);
  await openAccountSecurityModal('accounts');break;
 case 'sec-pick-proj':
  secModalState.projectKeep[x]=Number(z);
  await openAccountSecurityModal('accounts');break;
 case 'sec-unlink':
  secModalState.linkedAccounts=secModalState.linkedAccounts.filter(a=>a.id!==Number(x));
  await openAccountSecurityModal('accounts');break;
 case 'sec-submit-merge':{
  const dropIds=secModalState.linkedAccounts.map(a=>a.id).concat([data.user.id]).filter(id=>id!==secModalState.primaryId);
  const summary=`保留主 ID ${fmtUid(secModalState.primaryId)}，合并舍弃 ID ${dropIds.map(fmtUid).join(', ')}`;
  localStorage.setItem('folio.pending.merge.'+data.user.id,JSON.stringify({primaryId:secModalState.primaryId,dropIds,projectKeep:secModalState.projectKeep,at:new Date().toISOString()}));
  notifyParentIdentity();
  notify(`合并方案已记录（${summary}），等待后端原子合并执行`);
  break;
 }
 case 'toggle-presence-pop':{
  const m=$('#xhsStatusPop');
  if(!m)break;
  const open=m.hidden;
  m.hidden=!open;
  btn.setAttribute('aria-expanded',String(open));
  break;
 }
 case 'pick-presence':{
  await api('presence/preferences','PUT',{status:x});
  const m=$('#xhsStatusPop');if(m)m.hidden=true;
  const dot=$('.xhsStatusDot');
  if(dot){
   dot.classList.remove('isOnline','isBusy','isHidden');
   const map={online:['isOnline','在线'],busy:['isBusy','忙碌'],hidden:['isHidden','隐身']};
   const [cls,lbl]=map[x]||map.online;
   dot.classList.add(cls);
   dot.title=`在线状态：${lbl}（点击切换）`;
   dot.setAttribute('aria-expanded','false');
  }
  document.querySelectorAll('.xhsStatusOpt').forEach(o=>o.classList.toggle('isActive',o.dataset.op==='pick-presence/'+x));
  notify('在线状态已切换');break;
 }
 case 'inline-edit-name':{
  const wrap=$('#xhsNameWrap');
  if(!wrap||wrap.querySelector('form'))break;
  wrap.innerHTML=`<form class="xhsInlineForm" data-form="inline-name">
   <input name="username" value="${e(data.user.username)}" maxlength="16" required autocomplete="off" aria-label="修改昵称" placeholder="2–16 字">
   <button class="xhsSaveMini">保存</button>
   <button type="button" class="xhsCancelMini" data-op="inline-cancel-edit">取消</button>
   <span class="xhsInlineErr" role="alert" hidden></span>
  </form>`;
  const inp=wrap.querySelector('input');inp?.focus();inp?.select();
  break;
 }
 case 'inline-edit-bio':{
  const wrap=$('#xhsBioWrap');
  if(!wrap||wrap.querySelector('form'))break;
  let cur='';try{cur=JSON.parse(localStorage.getItem('folio.profile.meta.'+data.user.id)||'{}').bio||''}catch{}
  wrap.innerHTML=`<form class="xhsInlineForm isBioForm" data-form="inline-bio">
   <input name="bio" value="${e(cur)}" maxlength="120" placeholder="写一句个人简介…" aria-label="编辑个人简介">
   <button class="xhsSaveMini">保存</button>
   <button type="button" class="xhsCancelMini" data-op="inline-cancel-edit">取消</button>
  </form>`;
  const inp=wrap.querySelector('input');inp?.focus();
  break;
 }
 case 'inline-cancel-edit':
  await render(true);break;
 case 'open-wallet':
  await openWalletModal();break;
 case 'toggle-coin-vis':{
  const next=localStorage.getItem('folio-coin-hidden')!=='1';
  localStorage.setItem('folio-coin-hidden',next?'1':'0');
  syncEconomyBar();
  break;
 }
 case 'toggle-vis-group':{
  const p=prefs();
  if(p.trash)delete p.trash['group::'+x];
  persist(p);
  toggleGroup(x);
  refreshDockInPlace();
  break;
 }
 case 'toggle-vis-domain':{
  const p=prefs();
  if(p.trash)delete p.trash['domain:domains:'+x];
  persist(p);
  toggleDomain(x);
  refreshDockInPlace();
  break;
 }
 case 'toggle-vis-sub':{
  const p=prefs();
  if(p.trash)delete p.trash['sub:'+x+':'+z];
  persist(p);
  toggleSubItem(x,z);
  refreshDockInPlace();
  break;
 }
 case 'svc-ask-stop':
  openStopPopover(btn,x,z||x);break;
 case 'svc-cancel-stop':
  closeStopPopover();break;
 case 'svc-confirm-stop':
  await executeModuleServiceOp(x,true,z||x,btn);break;
 case 'svc-restore':
  await executeModuleServiceOp(x,false,z||x,btn);break;
 case 'collapse':
  toggleCollapse(x);refreshDockInPlace();break;
 case 'softdel-group':{
  const {orderedGroups}=getHierState();
  const g=orderedGroups.find(item=>item.id===x);
  if(g?.moduleClass==='foundation'){notify('基础模块不可移出，但内部工具可自由替换或增删');break}
  if(g){softDeleteItem('group','',x,g.title,Number(z)||0);refreshDockInPlace();notify(`已移出「${g.title}」，可点 ↺ 恢复原位`)}
  break;
 }
 case 'softdel-domain':{
  const d=domainDefs.find(item=>item.id===x);
  if(d){softDeleteItem('domain','domains',x,d.title,Number(z)||0);refreshDockInPlace();notify(`已移出「${d.title}」，可点 ↺ 恢复原位`)}
  break;
 }
 case 'softdel-sub':{
  const {orderedGroups}=getHierState();
  const g=orderedGroups.find(item=>item.id===x);
  const it=g?.itemsOrdered?.find(item=>item.id===z);
  if(it){softDeleteItem('sub',x,z,it.label,Number(w)||0);refreshDockInPlace();notify(`已移出「${it.label}」，可点 ↺ 恢复原位`)}
  break;
 }
 case 'restore':{
  const label=restoreSoftDeleted(x);
  if(label){
   if(current()==='modules')await render(true);
   else refreshDockInPlace();
   notify(`已恢复「${label}」到原位置`);
  }
  break;
 }
 case 'ask-purge':
  openDangerConfirm('移除本机入口',`确定从本机删除「${z||'该模块'}」吗？删除后无法从回收站恢复。服务和数据不受影响。`,`do-purge/${enc(x)}`,'确认删除入口');
  break;
 case 'do-purge':{
  const label=permanentDeleteEntry(x);
  pop.close();
  await render(true);
  notify(`已删除本机入口「${label||'模块'}」`);break;
 }
 case 'ask-del-custom':
  openDangerConfirm('删除自定义入口',`确定要删除自定义入口「${z}」吗？删除后将无法恢复，需重新手动添加。`,`do-del-custom/${enc(x)}`,'确认删除入口');
  break;
 case 'do-del-custom':{
  const p=prefs();
  p.customPlugins=(p.customPlugins||[]).filter(c=>c.id!==x);
  persist(p);pop.close();
  if(current()==='modules')await render(true);else refreshDockInPlace();
  notify('已删除自定义入口');break;
 }
 case 'ask-del-app':
  openDangerConfirm('删除自定义应用入口',`确定要删除应用入口「${w}」吗？删除后将无法恢复。`,`do-del-app/${enc(x)}/${enc(z)}`,'确认删除入口');
  break;
 case 'do-del-app':{
  const p=prefs();
  if(p.domainApps?.[x])p.domainApps[x]=p.domainApps[x].filter(a=>a.id!==z);
  persist(p);openAppsOverlay(x);overlayEditing=true;refreshAppsOverlay();
  notify('已删除自定义应用入口');break;
 }
 case 'ask-reset-dock':
  openDangerConfirm('恢复默认模块配置','将清空当前自定义的模块顺序、回收站与自定义插件，恢复至初始默认布局。确定继续吗？','do-reset-dock','确认恢复默认');
  break;
 case 'do-reset-dock':
  localStorage.removeItem(key());configure();pop.close();
  if(current()==='modules')await render(true);else refreshDockInPlace();
  notify('已恢复默认模块配置');break;
 case 'toggle-cap':
  toggleDomainQuickCap(x,z);
  refreshDockInPlace();
  break;
 case 'switch-group':
  toggleGroup(x);
  refreshDockInPlace();
  break;
 case 'switch-domain':
  toggleDomain(x);
  refreshDockInPlace();
  break;
 case 'switch-sub':
  toggleSubItem(x,z);
  refreshDockInPlace();
  break;
 case 'move-group':
  nudgeGroup(x,Number(z));
  refreshDockInPlace()
  break;
 case 'move-domain':
  nudgeDomain(x,Number(z));
  refreshDockInPlace()
  break;
 case 'move-sub':{
  const dir=Number(segments(op)[3]);
  nudgeSubItem(x,z,dir);
  refreshDockInPlace()
  break;
 }
 case 'copy-text':
  await navigator.clipboard.writeText(x);notify('接续指令已复制，发给任意 AI 即可继续');break;
 case 'open-apps':
  openAppsOverlay(x||'all');break;
 case 'open-group':
  openGroupOverlay(x);break;
 case 'open-panel':
  await openLivePanelOverlay(x);break;
 case 'open-flywheel':
  await openLivePanelOverlay('flywheel',x);break;
 case 'overlay-edit-toggle':
  overlayEditing=!overlayEditing;refreshAppsOverlay();
  notify(overlayEditing?'悬浮窗进入排序模式：可拖动卡片或隐藏/新增':'应用卡片排序已固定');break;
 case 'overlay-toggle-app':
  toggleDomainAppHidden(x,z);refreshAppsOverlay();break;
 case 'menu':return move('modules');
 case 'admin':case 'preview':case 'sync':case 'confirm':return deskAction(cmd,x,z,render);
 case 'logout':await api('logout','POST',{});saveSession(null);returnTo=null;return move('feed');
 case 'view':{
  if(x===view())break;
  localStorage.setItem('folio-feed-view',x);
  dispose?.();$('#spread').innerHTML=spread(data.feed.idx||0);dispose=arrange();
  $('.views').outerHTML=controls();$('[data-op="view/'+x+'"]').focus({preventScroll:true});break;
 }
 case 'turn':$('#spread').innerHTML=spread(data.feed.idx+Number(x));$('[data-op="turn/'+x+'"]').focus({preventScroll:true});break;
 case 'slide':{const pics=data.post.images;slide=(slide+pics.length+Number(x))%pics.length;$('.photo .full').src=pics[slide];$('#counter').textContent=slide+1+' / '+pics.length;document.querySelectorAll('.photoDots span').forEach((d,k)=>d.classList.toggle('isActive',k===slide));break}
 case 'login':login();break;
 case 'identity':identity();break;
 case 'register':login(true);break;
 case 'retry':await render(true);break;
 case 'close':returnTo=null;overlayEditing=false;pop.close();break;
 case 'back':back();break;
 case 'focus':($('.commentPill input[name="content"]')||$('.inline input'))?.focus();break;
 case 'like-comment':{
  const pid=data.post?.id;
  if(data.user&&pid){
   const cur=btn.getAttribute('aria-pressed')==='true';
   try{
    const r=await api('posts/'+pid+'/comments/'+x+'/like',cur?'DELETE':'POST');
    const on=Boolean(r.is_liked);
    btn.classList.toggle('isLiked',on);
    btn.setAttribute('aria-pressed',on?'true':'false');
    const sp=btn.querySelector('span');
    if(sp)sp.textContent=r.likes>0?String(r.likes):'赞';
    break;
   }catch(err){
    if(err.code&&err.code!==404)throw err;
   }
  }
  const on=toggleCommentLike(x);
  btn.classList.toggle('isLiked',on);
  btn.setAttribute('aria-pressed',on?'true':'false');
  const sp=btn.querySelector('span');
  if(sp)sp.textContent=on?'1':'赞';
  break;
 }
 case 'reply-comment':{
  const targetName=w||x;
  const targetCid=z||'';
  const form=$('.commentPill');
  if(!form)break;
  const hidden=form.querySelector('input[name="reply_to"]');
  const cidInput=form.querySelector('input[name="reply_to_comment_id"]');
  const input=form.querySelector('input[name="content"]');
  const banner=$('.replyBanner');
  if(hidden)hidden.value=targetName;
  if(cidInput)cidInput.value=targetCid;
  if(banner){banner.hidden=false;$('.replyBannerText',banner).textContent='正在回复 @'+targetName}
  if(input){input.placeholder='回复 @'+targetName+'…';input.focus()}
  break;
 }
 case 'cancel-reply':{
  const form=$('.commentPill');
  const hidden=form?.querySelector('input[name="reply_to"]');
  const cidInput=form?.querySelector('input[name="reply_to_comment_id"]');
  const input=form?.querySelector('input[name="content"]');
  const banner=$('.replyBanner');
  if(hidden)hidden.value='';
  if(cidInput)cidInput.value='';
  if(banner)banner.hidden=true;
  if(input)input.placeholder='说点什么…';
  break;
 }
 case 'expand-replies':{
  expandFloor(x);
  const pid=data.post?.id;
  if(pid){
   const tpl=document.createElement('template');
   tpl.innerHTML=await post(pid);
   $('#discussion')?.replaceWith(tpl.content.querySelector('#discussion'));
  }
  break;
 }
 case 'clear-search-history':{
  clearSearchHistory();
  await render(true);
  notify('搜索历史已清空');
  break;
 }
 case 'write-mode':{
  document.querySelectorAll('.creatorTab').forEach(el=>{
   const active=el.dataset.op==='write-mode/'+x;
   el.classList.toggle('isActive',active);
   el.setAttribute('aria-selected',active?'true':'false');
  });
  const drop=$('#creatorDrop'),file=$('#creatorFile'),dt=$('#dropTitle'),dh=$('#dropHint'),specs=$('#creatorSpecs');
  if(drop)drop.hidden=(x==='text');
  if(specs)specs.hidden=(x==='text');
  if(file){
   if(x==='video'){file.accept='video/mp4';file.multiple=false}
   else{file.accept='image/png,image/jpeg,image/webp';file.multiple=true}
   file.value='';
  }
  if(dt&&dh){
   if(x==='video'){dt.textContent='拖拽视频到此或点击上传';dh.textContent='支持单段 MP4 视频独立发布'}
   else{dt.textContent='拖拽图片到此或点击上传';dh.textContent='支持多张 PNG / JPG / WebP，单篇图文清晰展示'}
  }
  break;
 }
 case 'mail-open':{
  const mid=Number(x);
  const m=(window.__folioMailList||[]).find(it=>Number(it.id)===mid);
  if(!m)break;
  const pv=$('#mailPreviewPane'),dh=$('#mailDetailHost');
  if(pv&&dh){
   dh.innerHTML=renderMailDetailHtml(m);
   pv.hidden=true;
   dh.hidden=false;
   dh.scrollTop=0;
  }
  if(!m.read_at){
   m.read_at=new Date().toISOString();
   api('mail/'+mid+'/read','POST').catch(()=>{});
   const row=$(`.mailPreviewRow[data-mail-id="${mid}"]`);
   if(row){row.classList.remove('isUnread');row.dataset.mailUnread='0';}
  }
  break;
 }
 case 'mail-back':{
  const pv=$('#mailPreviewPane'),dh=$('#mailDetailHost');
  if(pv&&dh){
   dh.hidden=true;
   dh.innerHTML='';
   pv.hidden=false;
  }
  break;
 }
 case 'access-role':{
  const uid=Number(x),nextRole=y;
  if(!uid||!['admin','user'].includes(nextRole))break;
  await api('admin/users/'+uid,'PUT',{role:nextRole});
  notify(nextRole==='admin'?'已设为管理员':'已取消管理员身份');
  if(pop.open&&overlayCtx?.type==='panel'&&overlayCtx.id==='access'){
   const pane=$('.overlayLivePane',pop);
   const scrollEl=$('.modalBody',pop);
   const prevTop=scrollEl?scrollEl.scrollTop:0;
   if(pane){
    pane.innerHTML=await accessApproval(true);
    bindAccessControls(pane);
    if(scrollEl)scrollEl.scrollTop=prevTop;
   }
  }
  break;
 }
 case 'access-family':{
  const uid=Number(x),nextFam=Number(y)?1:0;
  if(!uid)break;
  await api('admin/users/'+uid,'PUT',{is_family:nextFam});
  notify(nextFam?'已标记为家人':'已取消家人身份');
  if(pop.open&&overlayCtx?.type==='panel'&&overlayCtx.id==='access'){
   const pane=$('.overlayLivePane',pop);
   const scrollEl=$('.modalBody',pop);
   const prevTop=scrollEl?scrollEl.scrollTop:0;
   if(pane){
    pane.innerHTML=await accessApproval(true);
    bindAccessControls(pane);
    if(scrollEl)scrollEl.scrollTop=prevTop;
   }
  }
  break;
 }
 case 'mail-read':{
  await api('mail/'+x+'/read','POST',{});
  await render(true);
  break;
 }
 case 'mail-read-all':{
  await api('mail/read-all','POST',{});
  await render(true);
  notify('已全部标为已读');
  break;
 }
 case 'mail-claim-all':{
  await api('mail/claim-all','POST',{},{'Idempotency-Key':btn.dataset.order??(btn.dataset.order=crypto.randomUUID())});
  await render(true);
  notify('狗狗币奖励已领取');syncWalletBalance();
  break;
 }
 case 'access-apply':{
  const reason=window.prompt(`申请开通「${z||x}」的用途说明（选填）：`,'')??null;
  if(reason===null)break;
  await api('access/requests','POST',{app_id:x,reason});
  await render(true);
  notify('已提交开通申请，等待管理员审批');
  break;
 }
 case 'set-presence':{
  await api('presence/preferences','PUT',{status:x});
  document.querySelectorAll('.presenceOpt').forEach(el=>{
   const active=el.dataset.op==='set-presence/'+x;
   el.classList.toggle('isActive',active);
   el.setAttribute('aria-checked',String(active));
  });
  notify('在线状态已更新');
  break;
 }
 case 'access-review':{
  const note=z==='rejected'?(window.prompt('填写驳回原因（选填）：','')??''):'已审批通过';
  await api('admin/access/requests/'+x+'/review','POST',{decision:z,review_note:note});
  if(pop.open&&overlayCtx?.panelKind==='access')await openLivePanelOverlay('access',undefined,{preserveScroll:true});
  else await render(true);
  notify(z==='approved'?'已批准开通并发送站内信通知':'已驳回申请并通知申请人');
  break;
 }
 case 'access-grant':{
  await api('admin/access/grants','PUT',{account_key:x,app_id:z,status:w});
  if(btn&&btn.classList.contains('permChip')){
   const granted=w==='approved';
   const next=granted?'revoked':'approved';
   const lbl=btn.dataset.appLabel||btn.textContent.trim();
   btn.classList.toggle('isGranted',granted);
   btn.classList.toggle('isNone',!granted);
   btn.setAttribute('aria-pressed',String(granted));
   btn.dataset.op=`access-grant/${encodeURIComponent(x)}/${z}/${next}`;
   btn.title=granted?`已授权「${lbl}」· 点击撤销`:`未授权「${lbl}」· 点击立即授予`;
   const mark=btn.querySelector('.permMark');
   if(mark)mark.textContent=granted?'✓':'+';
  }else if(pop.open&&overlayCtx?.panelKind==='access'){
   await openLivePanelOverlay('access',undefined,{preserveScroll:true});
  }else{
   await render(true);
  }
  notify(w==='approved'?'已授予访问权限':'已撤销访问权限');
  break;
 }
  case 'mail-filter':{
  document.querySelectorAll('.mailFilterBtn').forEach(el=>el.classList.toggle('isActive',el.dataset.op==='mail-filter/'+x));
  document.querySelectorAll('.mailItem').forEach(row=>{
   if(x==='all')row.hidden=false;
   else if(x==='unread')row.hidden=row.dataset.mailUnread!=='1';
   else if(x==='reward')row.hidden=row.dataset.mailReward!=='1';
  });
  break;
 }
 case 'share':await navigator.clipboard.writeText(location.origin+location.pathname+'#'+x);notify('链接已复制');break;
 case 'react':{if(!secure(current()))return;
  const p=data.post,on=x==='like'?p.isLiked:p.isSaved;
  await api('posts/'+p.id+'/'+x,on?'DELETE':'POST');
  if(current()==='post/'+p.id){data.post=await get('posts/'+p.id);btn.outerHTML=reaction(x,data.post)}
  break;
 }
 case 'follow':if(!secure(current()))return;await api('users/'+x+'/follow',z==='on'?'POST':'DELETE');await render(true);notify(z==='on'?'已关注':'已取消关注');break;
 case 'dm':if(!secure(current()))return;await move('inbox/'+(await api('conversations/direct/'+x,'POST',{})).conversation_id);break;
 case 'read':await api('conversations/'+x+'/read','POST',{});await render(true);break;
 case 'present':{if(!secure(current()))return;
  const [p,s]=await Promise.all([get('users/'+x),get('store')]);if(!p.is_friend)return notify('互相关注成为好友后可以赠送礼物');
  const cost=s.products.rose.coin_cost;
  popup('确认赠送',`<p class="muted">将向 ${e(p.username)} 赠送一束玫瑰，使用 ${cost} 狗狗币。当前余额 ${s.balance} 狗狗币。</p><div class="dangerActions">${b('close','取消','overlaySubBtn')}${b('give/'+x+'/'+cost,'确认赠送','overlayHotBtn')}</div>`,'modal-sm');break;
 }
 case 'give':await api('users/'+x+'/gift','POST',{product:'rose',confirmed_cost:Number(z)},{'Idempotency-Key':btn.dataset.order??(btn.dataset.order=crypto.randomUUID())});pop.close();await move('me/wallet');notify('礼物已送达好友');break;
 case 'revoke':await api('me/sessions/'+enc(x),'DELETE');await render(true);break;
 case 'more':{const f=data.feed;if(!f.more)return;
  const r=await api('feed?sort='+f.sort+'&q='+enc(f.q)+'&cursor='+enc(f.more)+'&limit=24');
  f.posts.push(...r.data.filter(x=>!f.posts.some(y=>y.id===x.id)));f.more=r.meta?.page?.nextCursor;
  dispose?.();$('#spread').innerHTML=spread(f.idx);dispose=arrange();if(!r.meta?.page?.hasMore)btn.remove();break;
 }
 }
}

async function submit(form){
 const [kind,id]=segments(form.dataset.form),fd=new FormData(form),v=Object.fromEntries(fd);
 if(['login','register'].includes(kind)){
  if(kind==='register')await api('register','POST',v);
  await signed(await api('login','POST',v));return;
 }
 if(kind==='addmod'){
  const label=(v.label||'').trim(),href=(v.href||'').trim(),group=(v.group||'custom-ext').trim();
  if(!label||!validLink(href))throw Error('请填写插件名称和纯净 HTTPS 网址（不含账号或参数）');
  const {orderedGroups,p}=getHierState();
  const mid='custom-'+crypto.randomUUID().slice(0,8);
  p.customPlugins=[...(p.customPlugins||[]),{id:mid,label,desc:'自定义直达服务',href,group}];
  p.enabledItems=p.enabledItems||{};
  const g=orderedGroups.find(x=>x.id===group&&x.kind==='plugins');
  const curSubs=g?g.itemsOrdered.filter(x=>x.enabled).map(x=>x.id):[];
  p.enabledItems[group]=[...new Set([...curSubs,mid])];
  const curG=orderedGroups.filter(x=>x.enabled).map(x=>x.id);
  p.enabledGroups=[...new Set([...curG,group])];
  persist(p);form.reset();
  refreshDockInPlace();if(pop.open)pop.close();
  notify('已添加到大模块：'+label);return;
 }
 if(kind==='add-domain-app'){
  const did=id||'nuclear',name=(v.name||'').trim(),description=(v.description||'').trim(),entry=(v.entry||'').trim();
  if(!name||!description||!validLink(entry))throw Error('请完整填写名称、简介和纯净 HTTPS 地址');
  const p=prefs();
  p.domainApps=p.domainApps||{};
  const aid='capp-'+crypto.randomUUID().slice(0,8);
  p.domainApps[did]=[...(p.domainApps[did]||[]),{id:aid,name,description,entry}];
  persist(p);form.reset();
  refreshAppsOverlay();
  notify('已添加应用卡片：'+name);return;
 }
 if(kind==='publish'){
  const files=fd.getAll('media').filter(x=>x.size);fd.delete('media');
  const video=files.some(x=>x.type==='video/mp4');
  if(video&&files.length!==1)throw Error('视频请单独发布');
  for(const f of files)fd.append('media',f);
  const x=await api(video?'posts/video':'posts','POST',fd);
  localStorage.removeItem('draft-'+data.user.id);
  history.replaceState({inside:true},'','#post/'+x.id);await render();notify('已发布到社区');return;
 }
 if(kind==='search'){const q=v.q.trim();pushSearchHistory(q);return move('search/'+enc(q));}
 if(kind==='apps')return move('apps/'+id+'/'+enc(v.q.trim()));
 if(kind==='comment'){if(!secure(current()))return;const pid=data.post.id;
  const replyCid=(v.reply_to_comment_id||'').trim();
  const payload={content:String(v.content||'').trim()};
  if(replyCid){payload.reply_to_comment_id=Number(replyCid)}
  const created=await api('posts/'+pid+'/comments','POST',payload);
  if(created?.parent_id)expandFloor(created.parent_id);
  if(reader.dialog.open&&current()==='post/'+pid){
   const template=document.createElement('template');template.innerHTML=await post(pid);
   if(current()!=='post/'+pid)return;
   $('#discussion')?.replaceWith(template.content.querySelector('#discussion'));
   $('.commentCountBar')?.replaceWith(template.content.querySelector('.commentCountBar'));
   $('[data-op=focus]')?.replaceWith(template.content.querySelector('[data-op=focus]'));
   form.reset();
   const hidden=form.querySelector('input[name="reply_to"]');if(hidden)hidden.value='';const cidIn=form.querySelector('input[name="reply_to_comment_id"]');if(cidIn)cidIn.value='';
   const banner=$('.replyBanner');if(banner)banner.hidden=true;
   const input=form.querySelector('input[name="content"]');if(input)input.placeholder='说点什么…';
  }else if(current()==='post/'+pid)await render(true);notify('评论已发布');return;
 }
 if(kind==='send'){await api('conversations/'+id+'/messages','POST',v);await render(true);$('.bubbles+form input')?.focus();return}
 if(kind==='profile'){
  if(!data.role&&v.username&&v.username.trim()!==data.user.username){
   data.user=(await api('me/profile','PUT',{username:v.username})).user;
  }
  const metaKey='folio.profile.meta.'+data.user.id;
  localStorage.setItem(metaKey,JSON.stringify({bio:(v.bio||'').trim(),region:(v.region||'中国').trim()||'中国'}));
  header(current().split('/')[0],true);
 }
 if(kind==='presence')await api('presence/preferences','PUT',v);
 if(kind==='password')await api('me/password','PUT',v);
 if(kind==='credentials'){await api('me/credentials','PUT',v);form.reset();notify('统一账号与密码已更新，全站同步生效');return}
 if(kind==='inline-name'){
  const errEl=form.querySelector('.xhsInlineErr');
  const nextName=(v.username||'').trim();
  if(!nextName)return;
  if(nextName===data.user.username){await render(true);return}
  try{
   data.user=(await api('me/profile','PUT',{username:nextName})).user;
   header(current().split('/')[0],true);
   await render(true);notify('昵称已更新');
  }catch(err){
   if(errEl){errEl.textContent=err.message||'昵称不可用';errEl.hidden=false;}
   else notify(err.message||'昵称修改失败');
  }
  return;
 }
 if(kind==='inline-bio'){
  const metaKey='folio.profile.meta.'+data.user.id;
  let prev={};try{prev=JSON.parse(localStorage.getItem(metaKey)||'{}')||{}}catch{}
  localStorage.setItem(metaKey,JSON.stringify({...prev,bio:(v.bio||'').trim()}));
  await render(true);notify('个人简介已保存');return;
 }
 if(kind==='embed-login'){
  const res=await api('login','POST',{username:String(v.username||'').trim(),password:String(v.password||'')});
  saveSession(res);
  notifyParentIdentity();
  await renderSecEmbedView(secModalState.tab);
  notify('登录成功');
  return;
 }
 if(kind==='sec-verify-dup'){
  const r=await fetch('/api/v2/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:v.username,password:v.password})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.user)throw Error(j.error||'账号或密码验证失败');
  if(j.user.id===data.user.id)throw Error('该账号与当前登录账号相同，无需合并');
  if(!secModalState.linkedAccounts.some(a=>a.id===j.user.id)){
   secModalState.linkedAccounts.push({id:j.user.id,username:j.user.username,role:j.user.isAdmin?'管理员':j.user.isFamily?'家人':'成员',current:false});
  }
  form.reset();
  await openAccountSecurityModal('accounts');
  notify(`已验证账号「${j.user.username}」(ID ${fmtUid(j.user.id)})，请选择保留规则`);
  return;
 }
 await render(true);notify('更改已保存');
}

async function run(btn,fn){
 if(btn?.disabled)return;
 if(btn)btn.disabled=true;
 try{await fn()}catch(err){
  if(pop.open){let p=$('.error',pop);if(!p){p=document.createElement('p');p.className='error';p.role='alert';pop.append(p)}p.textContent=err.message}
  else notify(err.message||'请重试');
 }finally{if(btn)btn.disabled=false}
}

pop.addEventListener('click',ev=>{if(ev.target===pop){const r=pop.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom){overlayEditing=false;pop.close()}}});
document.addEventListener('click',ev=>{
 if(dockEditing&&(ev.target.closest('.modTile .modLink')||ev.target.closest('.modTile .domTitleLink'))&&!ev.target.closest('[data-op]')){
  ev.preventDefault();return;
 }
 const sp=$('#xhsStatusPop');if(sp&&!sp.hidden&&!ev.target.closest('.xhsStatusWrap')){sp.hidden=true;$('.xhsStatusDot')?.setAttribute('aria-expanded','false');}
 const noCol=ev.target.closest('[data-no-collapse]');
 const btn=ev.target.closest('[data-op]');
 if(btn){
  if(noCol&&!noCol.hasAttribute('data-op')&&btn.dataset.op?.startsWith('collapse/'))return;
  ev.preventDefault();run(btn,()=>act(btn.dataset.op,btn));return;
 }
 const node=ev.target.closest('a[href^="#"]');
 if(!node||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return;
 ev.preventDefault();overlayEditing=false;pop.close();returnTo=null;const dest=node.getAttribute('href').slice(1);pos.delete(dest);move(dest);
});
document.addEventListener('submit',ev=>{ev.preventDefault();run(ev.submitter,()=>submit(ev.target))});
document.addEventListener('input',ev=>{
 const el=ev.target,form=el.form;
 if(el.id==='find'){
  let n=0;document.querySelectorAll('#list .row').forEach(r=>{r.hidden=!r.textContent.toLowerCase().includes(el.value.toLowerCase());if(!r.hidden)n++});$('#nomatch').hidden=n>0;
 }
 if(el.id==='inboxFilter'){
  const q=el.value.trim().toLowerCase();
  document.querySelectorAll('.inboxItem, .mailItem').forEach(r=>{r.hidden=!!q&&!r.textContent.toLowerCase().includes(q)});
 }
 if(form?.dataset.form==='publish'){
  const {title,content,tags}=Object.fromEntries(new FormData(form));localStorage.setItem('draft-'+data.user.id,JSON.stringify({title,content,tags}));$('#saved').textContent='文字已存本机草稿';
  if(el.type==='file'&&el.files.length){
   if(blob)URL.revokeObjectURL(blob);blob=URL.createObjectURL(el.files[0]);
   $('#preview').innerHTML=(el.files[0].type==='video/mp4'?'<video muted src="'+blob+'"></video>':'<img alt="预览" src="'+blob+'">')+'<small>已选择 '+el.files.length+' 个文件</small>';
  }
 }
});

history.scrollRestoration='manual';
window.onpopstate=()=>{returnTo=null;if(!reader.historyChange())render(true)};
window.addEventListener('storage',ev=>{if(ev.key===sessionKey)location.reload()});
window.addEventListener('pagehide',()=>{page.replaceChildren();stopNative()});
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
setInterval(()=>{if(!document.hidden&&current()==='server'&&data.user?.isAdmin)refreshServer()},30000);
configure();
try{
 const session=JSON.parse(localStorage.getItem(sessionKey)||'null');
 if(session?.token){data.token=session.token;const r=await api('verify');data.user=r.user;configure()}
}catch(err){if(err.code===401)saveSession(null);else data.token=''}
if(isSecEmbed){
 await renderSecEmbedView(urlParams.get('tab')==='accounts'?'accounts':'security');
}else{
 if(!location.hash){
  const pn=location.pathname;
  const qpPost=urlParams.get('post');
  if(qpPost&&/^\d+$/.test(qpPost))history.replaceState({inside:true},'','/#post/'+qpPost);
  else if(/^\/post\/(\d+)/.test(pn))history.replaceState({inside:true},'','/#post/'+pn.match(/^\/post\/(\d+)/)[1]);
  else if(/^\/people\/(\d+)/.test(pn))history.replaceState({inside:true},'','/#person/'+pn.match(/^\/people\/(\d+)/)[1]);
  else if(/^\/messages(\/|$)/.test(pn))history.replaceState({inside:true},'','/#inbox');
  else if(/^\/community(\/|$)/.test(pn))history.replaceState({inside:true},'','/#feed');
 }
 await render();
 if(data.user){syncWalletBalance();if(data.user.isAdmin)syncLiveSvcStates(true);}
 loadSiteFiling();
}


// === Instant Unclipped Hover Tooltip ([data-tip]) ===
(()=>{
 const tip=document.createElement('div');
 tip.id='uiTip';tip.className='uiTip';tip.role='tooltip';tip.hidden=true;
 document.body.append(tip);
 let activeEl=null;
 const place=(el)=>{
  const text=el?.getAttribute('data-tip');
  if(!text){hide();return}
  activeEl=el;tip.textContent=text;tip.hidden=false;
  const r=el.getBoundingClientRect();
  const tw=Math.min(280,window.innerWidth-24);
  tip.style.maxWidth=tw+'px';
  const tr=tip.getBoundingClientRect();
  let left=r.left+r.width/2-tr.width/2;
  left=Math.max(12,Math.min(window.innerWidth-tr.width-12,left));
  let top=r.bottom+8;
  if(top+tr.height>window.innerHeight-12)top=Math.max(12,r.top-tr.height-8);
  tip.style.left=Math.round(left)+'px';
  tip.style.top=Math.round(top)+'px';
  tip.classList.add('isShown');
 };
 const hide=()=>{activeEl=null;tip.classList.remove('isShown');tip.hidden=true};
 document.addEventListener('pointerover',ev=>{
  const t=ev.target.closest?.('[data-tip]');
  if(t)place(t);
 });
 document.addEventListener('pointerout',ev=>{
  if(!activeEl)return;
  const next=ev.relatedTarget?.closest?.('[data-tip]');
  if(next===activeEl)return;
  if(next)place(next);else hide();
 });
 document.addEventListener('focusin',ev=>{
  const t=ev.target.closest?.('[data-tip]');
  if(t)place(t);
 });
 document.addEventListener('focusout',ev=>{if(activeEl&&ev.target===activeEl)hide()});
 window.addEventListener('scroll',hide,true);
})();
