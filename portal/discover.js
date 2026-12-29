import {$,a,b,i,bridge,ext,topics,field,domainAppsFor,hotUrl,data,popup,dogeCoinSvg} from './kit.js';

export const enabled=()=>Object.keys(topics).filter(k=>data.cat?.fields?.includes(k));
export const domains=()=>enabled().map(id=>{
 const count=domainAppsFor(data.cat.apps,id).length;
 return `<div class="domain${data.active?.split('/')[1]===id?' current':''}" data-domain="${id}"><strong>${topics[id]}</strong>${ext(hotUrl(id),'HOT','nativeHot')}${count?a('apps/'+id,'应用 '+count+i('ChevronRight',15),'appCount'):'<small>暂无应用</small>'}</div>`
}).join('');
const sizes=new Map();
export function arrange(){
 const board=$('.stream');
 if(!board)return;
 const nodes=[...board.children];
 function size(media){
  const w=media.naturalWidth||media.videoWidth,h=media.naturalHeight||media.videoHeight;
  const key=media.getAttribute('src');
  if(w&&h){
   if(sizes.size>300)sizes.delete(sizes.keys().next().value);
   sizes.set(key,w/h)
  }
  const ratio=sizes.get(key);
  if(ratio)media.parentNode.style.setProperty('--shape',Math.max(.56,Math.min(ratio,2.2)));
 }
 const spans=list=>{
  const heights=list.map(el=>Math.ceil(el.getBoundingClientRect().height/4));
  list.forEach((el,j)=>{el.style.gridRowEnd='span '+Math.max(1,heights[j])})
 };
 const dirty=new Set();
 let raf=0;
 const schedule=targets=>{
  for(const el of targets)dirty.add(el);
  if(raf)return;
  raf=requestAnimationFrame(()=>{
   raf=0;
   const batch=[...dirty];
   dirty.clear();
   if(batch.length)spans(batch);
  });
 };
 for(const media of board.querySelectorAll('img,video')){
  size(media);
  const card=media.closest('.story');
  const ready=()=>{size(media);schedule(card?[card]:nodes)};
  if(!sizes.has(media.getAttribute('src')))media.addEventListener(media.tagName==='IMG'?'load':'loadedmetadata',ready,{once:true});
  media.addEventListener('error',()=>{media.parentNode.classList.add('unavailable');media.hidden=true;schedule(card?[card]:nodes)},{once:true})
 }
 spans(nodes);
 const observer=new ResizeObserver(entries=>schedule(entries.map(x=>x.target)));
 nodes.forEach(x=>observer.observe(x));
 document.fonts?.ready?.then(()=>schedule(nodes));
 return ()=>{cancelAnimationFrame(raf);observer.disconnect()}
}
export const view=()=>'stream';
export const coinHidden=()=>localStorage.getItem('folio-coin-hidden')!=='0';
export function controls(){
 const mallBtn=`<button type="button" class="econBtn econMallBtn" data-op="open-mall" title="打开商城">${i('ShoppingBag',14)}<span>商城</span></button>`;
 if(!data.user){
  return `<div class="feedEconomyBar" role="group" aria-label="商城与狗狗币">${mallBtn}<button type="button" class="econCoinPill econCoinGuest" data-op="login" title="登录查看狗狗币">${dogeCoinSvg(17)}<span class="econCoinUnit">登录后查看狗狗币</span></button></div>`;
 }
 const hidden=coinHidden();
 const num=Number.isFinite(Number(data.walletBalance))?Math.min(9999,Math.max(0,Math.trunc(Number(data.walletBalance)))):null;
 const shown=hidden?'••••':(num===null?'—':String(num));
 return `<div class="feedEconomyBar" role="group" aria-label="商城与狗狗币">${mallBtn}<button type="button" class="econCoinPill econCoinToggle" data-op="toggle-coin-vis" title="${hidden?'点击显示狗狗币余额':'点击隐藏狗狗币余额'}" aria-label="${hidden?'点击显示狗狗币余额':'点击隐藏狗狗币余额'}" aria-pressed="${!hidden}">${dogeCoinSvg(17)}<strong class="econCoinNum" data-hidden="${hidden?'1':'0'}">${shown}</strong><span class="econCoinUnit">狗狗币</span></button></div>`;
}
