import {topics as _topics, hotOriginFor, bridge as _bridge, extraDomainAppIds as _extraDomainAppIds, labelAliases} from './instance.js';
export const $=(s,r=document)=>r.querySelector(s);

export const canonicalAppLabel=s=>{let v=String(s||'').split(' · ')[0];for(const [a,b] of (labelAliases||[]))v=v.replaceAll(a,b);return v.trim();};
export const dogeCoinSvg=(size=18)=>`<svg class="dogeCoinIcon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <circle cx="15.3" cy="9.2" r="6.3" fill="#FEF3C7" stroke="#B45309" stroke-width="1.4"/>
  <circle cx="9.8" cy="14.2" r="7.3" fill="#FFFBEB" stroke="#92400E" stroke-width="1.45"/>
  <path d="M9.8 13.7c-1.35 0-2.28 1.02-2.28 2 0 .82.72 1.32 1.52 1.22.5-.06.96-.06 1.52 0 .8.1 1.52-.4 1.52-1.22 0-.98-.93-2-2.28-2Z" fill="none" stroke="#92400E" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="6.85" cy="13.2" r="0.92" fill="none" stroke="#92400E" stroke-width="1.1"/>
  <circle cx="8.65" cy="11.35" r="0.92" fill="none" stroke="#92400E" stroke-width="1.1"/>
  <circle cx="10.95" cy="11.35" r="0.92" fill="none" stroke="#92400E" stroke-width="1.1"/>
  <circle cx="12.75" cy="13.2" r="0.92" fill="none" stroke="#92400E" stroke-width="1.1"/>
</svg>`;
export const roseArtSvg=(size=42)=>`<svg class="mallRoseSvg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
  <path d="M20 18.5c-4.4 0-7.5-3.2-7.5-7.1 0-2.6 1.7-5 4.4-5.7.9 1.9 2 2.8 3.1 2.8s2.2-.9 3.1-2.8c2.7.7 4.4 3.1 4.4 5.7 0 3.9-3.1 7.1-7.5 7.1Z" fill="#FAF0EF" stroke="#8B2620" stroke-width="1.55" stroke-linejoin="round"/>
  <path d="M16.8 11.4c.7-1.6 2-2.6 3.2-2.6 1.6 0 2.9 1.2 2.9 2.7 0 1.6-1.4 2.7-3 2.7-1.2 0-2.2-.7-2.4-1.7" stroke="#8B2620" stroke-width="1.45" stroke-linecap="round"/>
  <path d="M20 18.8v14.8" stroke="#4D7C5A" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M20 26.8c-3.8-.3-6.4-2.1-7.4-4.6 3.1-.6 5.9.8 7.4 4.6Z" fill="#EDF5EF" stroke="#4D7C5A" stroke-width="1.45" stroke-linejoin="round"/>
  <path d="M20 29.4c3.6-.3 6-2 6.8-4.2-2.8-.5-5.3.7-6.8 4.2Z" fill="#EDF5EF" stroke="#4D7C5A" stroke-width="1.45" stroke-linejoin="round"/>
</svg>`;

export const fmtUid=id=>{const s=String(id??"").trim();if(!s)return "0000000";return /^\d+$/.test(s)?s.padStart(7,"0"):s;};
export const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const enc=encodeURIComponent;
export const i=(id,size=18)=>`<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="/folio-app/icons.svg#${id}"/></svg>`;
export const a=(link,text,cls='')=>`<a class="${cls}" href="#${e(link)}">${text}</a>`;
export const ext=(url,text,cls='')=>/^https:\/\//.test(url)?`<a rel="noopener noreferrer" class="${cls}" target="_blank" href="${e(url)}">${text} ${i('ArrowUpRight',15)}</a>`:'';
export const b=(action,text,cls='',title='')=>`<button type="button" class="${cls}" data-op="${e(action)}" ${title?'aria-label="'+e(title)+'" title="'+e(title)+'"':''}>${text}</button>`;
export const tab=(rows,key,c='')=>`<nav class="tabs ${c}">${rows.map(([id,label,url])=>a(url||id,label,id===key?'selected':'')).join('')}</nav>`;
export const blank=(msg,cta='')=>`<section class="empty">${e(msg)}${cta}</section>`;
export const time=s=>s&&Number.isFinite(+new Date(s))?new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(new Date(s)):'—';
export const relTime=s=>{
 if(!s)return '—';
 const d=new Date(s),ms=+d;
 if(!Number.isFinite(ms))return '—';
 const fmt=opt=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',...opt}).format(d);
 const dayKey=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);
 const today=dayKey(new Date()),yest=dayKey(new Date(Date.now()-86400000)),dk=dayKey(d);
 const hm=fmt({hour:'2-digit',minute:'2-digit',hour12:false});
 if(dk===today)return '今天 '+hm;
 if(dk===yest)return '昨天 '+hm;
 return fmt({month:'2-digit',day:'2-digit'})+' '+hm;
};
export const live=false;
export const data={live,user:null,cat:null,active:null,token:'',role:'',feed:null};
export async function api(path,method='GET',obj,more={}) {
 const headers={...more};if(!/^[a-z0-9][a-z0-9./?%=_+&-]*$/i.test(path)||path.includes('..'))throw Error('路径无效');if(data.token)headers.Authorization='Bearer '+data.token;
 let body=obj;
 if(obj&&!(obj instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(obj)}
 const res=await fetch('/api/v2/'+path,{method,body,headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
 const j=await res.json().catch(()=>({}));
 if(!res.ok||j.success===false)throw Object.assign(new Error(j.error||({401:'登录失效，请重新登录',403:'此身份无法查看该内容',409:'其他窗口已更新。草稿已保留，请重新载入后核对。'}[res.status])||'暂时无法读取，请稍后重试'),{code:res.status});
 return j;
}
export const get=async path=>(await api(path)).data;
export function notify(msg){const el=$('#note');el.textContent=msg;el.classList.add('shown');clearTimeout(notify.t);notify.t=setTimeout(()=>el.classList.remove('shown'),3300)}
export function popup(title,html,style=''){
 const p=$('#pop');if(p.open)p.close();p.className=style;p.innerHTML=`<div class="cap"><h2>${title}</h2>${b('close',i('X'),'round','关闭')}</div>${html}`;p.showModal();
}
export function login(reg=false,why=''){
 popup(reg?'创建本站账号':'登录本站',`<p class="muted">${e(why||'使用本站账号继续')}</p><form data-form="${reg?'register':'login'}">
 <label>用户名<input required name="username" maxlength="50" autocomplete="username" placeholder="4 至 24 个字符"></label>
 <label>密码<input required name="password" type="password" autocomplete="${reg?'new-password':'current-password'}" placeholder="至少 8 个字符"></label>
 <button class="solid">${reg?'注册并登录':'登录'}</button>
 ${b(reg?'login':'register',reg?'已有账号，返回登录':'创建新账号','link')}</form>
 `)
}
export const thumb=(x,avatar='')=>{const u=String(avatar||'').trim();if(u&&/^(\/|https?:\/\/)/.test(u))return `<span class="avatar hasImg"><img src="${e(u)}" alt="" loading="lazy"></span>`;return `<span class="avatar">${e((x||'客').slice(0,1))}</span>`};
export const topics=_topics;
export const field=id=>({nuclearPlaza:'nuclear',financePlaza:'finance',gamePlaza:'game',bnctPlaza:'bnct',fusionPlaza:'fusion'})[id]||'tools';
export const fieldTitle=id=>topics[id]||'综合应用';
export const title=(k,h,side='')=>`<div class="section-title"><div><small>${k}</small><h1>${h}</h1></div>${side}</div>`;
export const rank=n=>String(n).padStart(2,'0');
export const side=(rows,key)=>`<aside class="rail">${rows.map(([id,name,icon,count])=>a(id,i(icon)+'<span>'+name+'</span>'+(count?'<small>'+count+'</small>':''),id===key?'here':'')).join('')}</aside>`;
export const textRow=(name,val)=>`<div class="line"><span>${e(name)}</span><b>${e(val)}</b></div>`;
export const share=(link,label)=>b('share/'+enc(link),i('Share2')+label,'link','复制链接');

export const hotUrl=id=>hotOriginFor(id);

export const bridge=_bridge;
export const extraDomainAppIds=_extraDomainAppIds;
export function domainAppsFor(list,did){
 return (list||[]).filter(x=>{
  if(did==='all')return true;
  if(field(x.area)===did)return true;
  return (extraDomainAppIds[did]||[]).includes(x.id);
 });
}
