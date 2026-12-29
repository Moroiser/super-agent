import {$,data,i,e} from './kit.js';

// Keep one hover owner and one modal. True GPU-composited open/close + multi-slide flex track carousel (zero flash-back).
export function mediaReader(post,current,setSlide) {
 const dialog=document.createElement('dialog');
 dialog.className='folioReader';
 dialog.setAttribute('aria-label','作品详情');
 document.body.append(dialog);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let preview,opened,slideIdx=0,closingTimer=0;
 const cardFor=t=>t?.closest?.('.stream .story');
 const entry=card=>{const h=card.querySelector('a')?.hash;return (data.streamPosts||[]).find(x=>'#post/'+x.id===h)||(data.feed?.posts||[]).find(x=>'#post/'+x.id===h);};
 const positions=new WeakMap();

 function clearSlideFx(s){
  if(!s)return;
  if(s.anims){s.anims.forEach(a=>{try{a.cancel()}catch{}});s.anims=null;}
  if(s.nextEl){s.nextEl.remove();s.nextEl=null;}
  if(s.img){s.img.style.transform='';}
 }
 function stop(reset=true){
  const s=preview;if(!s)return;
  preview=null;clearTimeout(s.timer);
  clearSlideFx(s);
  if(s.video){
   s.video.pause();
   if(reset){
    try{s.video.currentTime=0;}catch{}
    if(s.injectedVideo){s.video.remove();s.video=null;}
   }
  }
  if(reset&&s.img){
   s.img.src=s.orig;s.index=0;positions.delete(s.card);
   if(s.badge)s.badge.textContent=s.originalBadge;
  }
 }
 async function advance(s){
  if(s!==preview)return;
  const n=(s.index+1)%s.item.images.length;
  const nextSrc=s.item.thumbnails?.[n]||s.item.images[n];
  const next=new Image();next.decoding='async';next.src=nextSrc;
  try{await next.decode()}catch{return}
  if(s!==preview||!s.card.isConnected)return;
  if(!reduced.matches&&s.cover&&s.img){
   clearSlideFx(s);
   const overlay=document.createElement('img');
   overlay.className='coverSlideNext';
   overlay.alt='';
   overlay.src=nextSrc;
   s.cover.append(overlay);
   s.nextEl=overlay;
   const opts={duration:300,easing:'cubic-bezier(0.22, 1, 0.36, 1)',fill:'forwards'};
   const aOut=s.img.animate([{transform:'translate3d(0,0,0)'},{transform:'translate3d(-100%,0,0)'}],opts);
   const aIn=overlay.animate([{transform:'translate3d(100%,0,0)'},{transform:'translate3d(0,0,0)'}],opts);
   s.anims=[aOut,aIn];
   try{await Promise.all([aOut.finished,aIn.finished]);}catch{return;}
   if(s!==preview||!s.card.isConnected)return;
   s.img.src=nextSrc;
   clearSlideFx(s);
  }else{
   s.img.src=nextSrc;
  }
  s.index=n;positions.set(s.card,n);
  if(s.badge)s.badge.textContent=(n+1)+' / '+s.item.images.length;
  s.timer=setTimeout(()=>advance(s),1250);
 }
 document.addEventListener('pointerover',ev=>{
  const card=cardFor(ev.target);
  if(!card||ev.pointerType==='touch'||preview?.card===card||opened||document.hidden)return;
  stop();
  const item=entry(card);if(!item)return;
  const cover=$('.cover',card);if(!cover)return;
  const img=$('img',cover),video=$('video',cover);
  if(!item.video&&!(img&&item.images?.length>1))return;
  const s=preview={card,cover,item,img,video,injectedVideo:false,index:0};
  if(item.video){
   s.timer=setTimeout(()=>{
    if(preview!==s||!card.isConnected)return;
    if(!s.video){
     s.video=document.createElement('video');s.video.className='clip';
     s.video.playsInline=true;s.video.loop=true;s.video.muted=true;s.video.src=item.video;
     cover.append(s.video);s.injectedVideo=true;
    }else{
     s.video.loop=true;s.video.muted=true;
    }
    try{s.video.currentTime=0;}catch{}
    s.video.play().catch(()=>{});
   },450);
   s.img=null;
  }else{
   s.orig=img.dataset.original??(img.dataset.original=img.src);
   s.badge=$('.number',cover);
   s.originalBadge=String(item.images.length);
   s.timer=setTimeout(()=>advance(s),450);
  }
 });
 document.addEventListener('pointerout',ev=>{
  if(preview&&!preview.card.contains(ev.relatedTarget))stop();
 });
 window.addEventListener('blur',()=>stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();$('video',dialog)?.pause()}});

 function preloadAdjacent(idx){
  const pics=data.post?.images||[];
  if(pics.length<=1)return;
  const imgs=dialog.querySelectorAll('.photoTrack .slideImg');
  for(const offset of [-1,0,1]){
   const k=(idx+pics.length+offset)%pics.length;
   const el=imgs[k];
   if(el&&el.loading==='lazy')el.loading='eager';
   const pre=new Image();pre.decoding='async';pre.src=pics[k];
  }
 }

 function goToSlide(targetIdx,animate=true){
  const pics=data.post?.images||[];
  if(!pics.length)return;
  const n=pics.length;
  const next=((targetIdx%n)+n)%n;
  slideIdx=next;
  setSlide(next);
  const track=$('.photoTrack',dialog);
  if(track){
   track.style.transition=animate&&!reduced.matches?'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)':'none';
   track.style.transform=`translate3d(${-next*100}%, 0, 0)`;
  }
  const out=$('#counter',dialog);
  if(out)out.textContent=`${next+1} / ${n}`;
  dialog.querySelectorAll('.photoDots .photoDotBtn, .photoDots span').forEach((dot,k)=>{
   dot.classList.toggle('isActive',k===next);
   dot.setAttribute('aria-current',k===next?'true':'false');
  });
  preloadAdjacent(next);
 }

 function finalizeDismiss(s){
  const video=$('video',dialog);video?.pause();
  if(s.original&&video===s.original){
   video.controls=false;video.muted=true;video.className=s.videoClass;
   s.placeholder?.replaceWith(video);
  }
  dialog.removeAttribute('data-closing');
  if(dialog.open)dialog.close();
  dialog.replaceChildren();
  s.link?.focus({preventScroll:true});
 }

 function dismiss(immediate=false){
  if(!opened)return;
  const s=opened;opened=null;drag=null;
  clearTimeout(closingTimer);
  if(immediate||reduced.matches||!dialog.open){
   finalizeDismiss(s);
   return;
  }
  dialog.setAttribute('data-closing','');
  closingTimer=setTimeout(()=>finalizeDismiss(s),175);
 }
 function close(){if(opened)history.back()}

 async function show(link,record){
  clearTimeout(closingTimer);
  dialog.removeAttribute('data-closing');
  const cover=$('.cover',link),original=cover&&$('video',cover);
  const item=entry(cardFor(link));
  const s=opened={link,record,original};
  stop(false);original?.pause();
  const poster=cover&&$('img',cover);
  const hasMedia=Boolean(poster||original||item?.images?.length||item?.video);
  const previewTitle=e(item?.title||item?.content||'');
  const previewAuthor=e(item?.username||'');
  // Pre-render exact 2-column skeleton immediately so opening has ZERO layout jump!
  if(hasMedia){
   const mediaSkeleton=poster
    ? `<div class="photoTrack"><div class="photoSlide"><img class="slideImg full" draggable="false" alt="作品配图" src="${e(poster.src)}"></div></div>`
    : '<div class="loading">正在加载媒体…</div>';
   dialog.innerHTML=`<div class="readerBody"><div class="reading"><div class="photo">${mediaSkeleton}</div><section class="readerPane"><div class="readerTop"><div class="readerAuthor">${previewAuthor?`<strong>${previewAuthor}</strong>`:''}</div><button class="exitReader" aria-label="关闭详情" autofocus>${i('X',18)}</button></div>${previewTitle?`<h1>${previewTitle}</h1>`:''}<div class="readerSkeleton"><span class="skelLine"></span><span class="skelLine isShort"></span></div></section></div></div>`;
  }else{
   dialog.innerHTML=`<button class="exitReader floatingClose" aria-label="关闭详情" autofocus>${i('X',18)}</button><div class="readerBody"><div role="status" class="loading">正在打开作品…</div></div>`;
  }
  if(!dialog.open)dialog.showModal();
  const body=$('.readerBody',dialog);
  try{
   const html=await post(record.id);
   if(opened!==s)return;
   const pics=data.post?.images||[];
   const index=pics.length?Math.min(record.index||0,pics.length-1):0;
   // Pre-decode target full-res slide before swapping so the image NEVER flashes blank!
   if(pics.length){
    const pre=new Image();pre.decoding='async';pre.src=pics[index];
    try{await Promise.race([pre.decode(),new Promise(r=>setTimeout(r,220))])}catch{}
   }
   if(opened!==s)return;
   body.innerHTML=html;
   $('.return',body)?.remove();
   if($('.readerTop .exitReader',body))$('.floatingClose',dialog)?.remove();
   if(pics.length){
    goToSlide(index,false);
   }
   let video=$('video',body);
   if(video){
    if(original&&original.src===video.src){
     s.placeholder=document.createElement('div');s.videoClass=original.className;
     original.replaceWith(s.placeholder);video.replaceWith(original);
     video=original;video.className='';video.controls=true;video.playsInline=true;
    }else if(record.time)video.currentTime=record.time;
    if(record.playing){video.muted=true;video.play().catch(()=>{})}
   }
  }catch(err){
   if(opened===s)body.innerHTML=`<div class="loading">${e(err.message)} <button class="tryAgain">重试</button></div>`;
  }
 }

 dialog.addEventListener('cancel',ev=>{ev.preventDefault();close()});

 // Silky 1:1 mouse left-button drag + touch/iPad swipe on true multi-slide .photoTrack (ZERO flash-back!)
 let drag=null;
 dialog.addEventListener('pointerdown',ev=>{
  if(ev.button!==0||!opened)return;
  const stage=ev.target.closest('.photo');
  if(!stage||ev.target.closest('.arrows,video,button,.photoDots'))return;
  const track=$('.photoTrack',stage),pics=data.post?.images||[];
  if(!track||pics.length<=1)return;
  ev.preventDefault();
  drag={stage,track,n:pics.length,id:ev.pointerId,startX:ev.clientX,startY:ev.clientY,startT:performance.now(),dx:0,locked:false};
  try{stage.setPointerCapture(ev.pointerId)}catch{}
 });
 dialog.addEventListener('pointermove',ev=>{
  if(!drag||ev.pointerId!==drag.id)return;
  const rawDx=ev.clientX-drag.startX,dy=ev.clientY-drag.startY;
  if(!drag.locked){
   if(Math.abs(dy)>Math.abs(rawDx)&&Math.abs(dy)>10){drag=null;return}
   if(Math.abs(rawDx)>4)drag.locked=true;
   else return;
  }
  // Gentle physical rubber-band resistance at edges (first slide dragging right, last slide dragging left)
  let dx=rawDx;
  if((slideIdx===0&&dx>0)||(slideIdx===drag.n-1&&dx<0))dx*=0.28;
  drag.dx=dx;
  drag.track.style.transition='none';
  drag.track.style.transform=`translate3d(calc(${-slideIdx*100}% + ${dx}px), 0, 0)`;
  drag.stage.classList.add('isDragging');
 });
 const endDrag=ev=>{
  if(!drag||ev.pointerId!==drag.id)return;
  const d=drag;drag=null;
  d.stage.classList.remove('isDragging');
  try{if(d.stage.hasPointerCapture(ev.pointerId))d.stage.releasePointerCapture(ev.pointerId)}catch{}
  if(!d.locked)return;
  const dt=Math.max(1,performance.now()-d.startT);
  const w=d.stage.clientWidth||420;
  const vx=d.dx/dt;
  const thresh=Math.min(64,w*0.15);
  let target=slideIdx;
  if(d.dx<-thresh||vx<-0.32){
   if(slideIdx<d.n-1)target=slideIdx+1;
  }else if(d.dx>thresh||vx>0.32){
   if(slideIdx>0)target=slideIdx-1;
  }
  goToSlide(target,true);
 };
 dialog.addEventListener('pointerup',endDrag);
 dialog.addEventListener('pointercancel',endDrag);

 dialog.addEventListener('click',ev=>{
  const slideBtn=ev.target.closest('[data-op^="slide/"]');
  if(slideBtn){
   ev.preventDefault();ev.stopPropagation();
   const delta=Number(slideBtn.dataset.op.split('/')[1])||0;
   goToSlide(slideIdx+delta,true);
   return;
  }
  const dotBtn=ev.target.closest('[data-op^="slide-to/"]');
  if(dotBtn){
   ev.preventDefault();ev.stopPropagation();
   const idx=Number(dotBtn.dataset.op.split('/')[1])||0;
   goToSlide(idx,true);
   return;
  }
  if(ev.target.closest('.tryAgain')){const s=opened;dismiss(true);show(s.link,s.record);return}
  if(ev.target.closest('.exitReader'))return close();
  if(ev.target===dialog){
   const r=dialog.getBoundingClientRect();
   if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)close();
  }
 });
 window.addEventListener('keydown',ev=>{
  if(!opened||$('#pop').open)return;
  if(ev.target.closest('input,textarea,video,[contenteditable]'))return;
  const dir={ArrowLeft:-1,ArrowRight:1}[ev.key];
  if(dir){ev.preventDefault();ev.stopImmediatePropagation();goToSlide(slideIdx+dir,true)}
 },true);
 document.addEventListener('click',ev=>{
  if(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||ev.button!==0)return;
  const link=ev.target.closest('.stream .story a[href^="#post/"]');
  if(!link||opened)return;
  const card=cardFor(link),item=entry(card);
  if(!item)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  const video=$('video',card);
  const record={base:current(),id:item.id,index:positions.get(card)||0,time:video?.currentTime||0,playing:!!video&&!video.paused};
  history.pushState({inside:true,reader:record},'',link.hash);
  show(link,record);
 },true);
 function historyChange(){
  if(opened){const base=opened.record.base;dismiss();return current()===base}
  const record=history.state?.reader;
  if(record&&record.base===data.active&&current()==='post/'+record.id){
   const link=[...document.querySelectorAll('.stream .story a')].find(a=>a.hash===location.hash);
   if(link){show(link,record);return true}
  }
  return false;
 }
 function reset(){stop();dismiss(true)}
 window.addEventListener('pagehide',reset);
 return {reset,historyChange,dialog,goToSlide};
}
