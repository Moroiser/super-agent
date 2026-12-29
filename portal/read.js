import {enabled,domains,view,controls} from './discover.js';
import {hotUrl,e,enc,i,a,ext,b,tab,data,get,api,title,rank,time,relTime,share,thumb,blank,topics,field,fieldTitle,domainAppsFor} from './kit.js';

const head=x=>Array.from(x.title?.trim()||x.content?.trim().split('\n')[0]||(x.video?'视频作品':'摄影作品')).slice(0,85).join('');
const cover=(x,prime=false,visible=false)=>{const src=(prime&&x.images?.[0])||x.thumbnails?.[0]||x.image;
return `<div class="cover">${src?`<img alt="" ${prime?'fetchpriority="high"':visible?'loading="eager"':'loading="lazy"'} src="${e(src)}">`:x.video?`<video muted preload="metadata" src="${e(x.video)}"></video>`:`<blockquote>${e(x.content)}</blockquote>`}${x.video?'<small>'+i('Play',13)+' 视频</small>':x.images?.length>1?'<small>'+i('Images',13)+' <span class="number">'+x.images.length+'</span></small>':''}</div>`}

// Local-persisted comment likes in Candidate (until backend adds reply_reactions table)
const commentLikeKey=()=>'folio.clikes.v1.'+(data.user?.id||'guest');
function getCommentLikes(){try{const arr=JSON.parse(localStorage.getItem(commentLikeKey())||'[]');return new Set(Array.isArray(arr)?arr.map(String):[])}catch{return new Set()}}
export function isCommentLiked(cid){return getCommentLikes().has(String(cid))}
export function toggleCommentLike(cid){
 const set=getCommentLikes(),k=String(cid);
 const on=!set.has(k);
 if(on)set.add(k);else set.delete(k);
 localStorage.setItem(commentLikeKey(),JSON.stringify([...set]));
 return on;
}

// Search history persistence
const searchHistKey='folio.searchHistory.v1';
export function getSearchHistory(){try{const arr=JSON.parse(localStorage.getItem(searchHistKey)||'[]');return Array.isArray(arr)?arr.filter(x=>typeof x==='string'&&x.trim()).slice(0,10):[]}catch{return []}}
export function pushSearchHistory(q){
 const t=String(q||'').trim();if(!t)return;
 const next=[t,...getSearchHistory().filter(x=>x!==t)].slice(0,10);
 localStorage.setItem(searchHistKey,JSON.stringify(next));
}
export function clearSearchHistory(){localStorage.removeItem(searchHistKey)}

const expandedFloors=new Set();
export function expandFloor(rootId){expandedFloors.add(String(rootId))}

function renderCommentBody(c,root){
 const raw=String(c.content||'');
 const isSubToSub=root&&c.parent_id&&c.reply_to_comment_id&&Number(c.reply_to_comment_id)!==Number(root.id)&&c.reply_to_username;
 const m=raw.match(/^回复\s*@([^\s：:]+)[：:]\s*([\s\S]+)$/);
 if(m)return `回复 <span class="replyMention">@${e(m[1])}</span>：${e(m[2])}`;
 if(isSubToSub)return `回复 <span class="replyMention">@${e(c.reply_to_username)}</span>：${e(raw)}`;
 return e(raw);
}

function renderSingleComment(c,root,postAuthorId){
 const isSub=Boolean(root);
 const floorId=isSub?root.id:c.id;
 const isAuthor=postAuthorId!=null&&Number(c.user_id)===Number(postAuthorId);
 const hasServerLike=typeof c.likes==='number';
 const liked=hasServerLike?Boolean(c.is_liked):isCommentLiked(c.id);
 const likeCount=hasServerLike?c.likes:(liked?1:0);
 const likeLabel=likeCount>0?String(likeCount):'赞';
 return `<article class="commentItem${isSub?' isSub':' isRoot'}" data-cid="${e(c.id)}" data-root="${e(floorId)}">
  <a href="#person/${e(c.user_id)}" class="commentAvatar">${thumb(c.username,c.avatar)}</a>
  <div class="commentMain">
   <div class="commentAuthorRow">
    <a href="#person/${e(c.user_id)}" class="commentAuthor">${e(c.username)}</a>
    ${isAuthor?'<span class="authorTag">作者</span>':''}
   </div>
   <p class="commentText">${renderCommentBody(c,root)}</p>
   <div class="commentMeta">
    <span class="commentTime">${relTime(c.created_at)}</span>
    <div class="commentActions">
     <button type="button" class="commentActBtn${liked?' isLiked':''}" data-op="like-comment/${e(c.id)}" data-likes="${likeCount}" aria-pressed="${liked?'true':'false'}" title="${liked?'取消点赞':'点赞'}">${i('Heart',13)}<span>${likeLabel}</span></button>
     ${data.live?'':`<button type="button" class="commentActBtn" data-op="reply-comment/${e(floorId)}/${e(c.id)}/${enc(c.username)}" title="回复 ${e(c.username)}">${i('MessageCircle',13)}<span>回复</span></button>`}
    </div>
   </div>
  </div>
 </article>`;
}

export function renderCommentList(replies,postAuthorId){
 if(!replies.length)return blank(data.live?'暂无公开评论':'还没有评论，来说点什么吧');
 const byId=new Map(replies.map(r=>[Number(r.id),r]));
 const roots=[];
 const children=new Map();
 for(const r of replies){
  let pid=r.parent_id?Number(r.parent_id):null;
  if(!pid){
   const m=String(r.content||'').match(/^回复\s*@([^\s：:]+)[：:]/);
   if(m){
    const matchRoot=[...roots].reverse().find(x=>String(x.username||'').toLowerCase()===m[1].toLowerCase());
    if(matchRoot)pid=Number(matchRoot.id);
   }
  }
  if(pid&&byId.has(pid)){
   if(!children.has(pid))children.set(pid,[]);
   children.get(pid).push(r);
  }else{
   roots.push(r);
  }
 }
 return roots.map(root=>{
  const subs=children.get(Number(root.id))||[];
  const isExpanded=expandedFloors.has(String(root.id));
  const limit=2;
  const shown=isExpanded||subs.length<=limit?subs:subs.slice(0,1);
  const hiddenCount=subs.length-shown.length;
  const subsHtml=subs.length?`<div class="subReplies">${shown.map(s=>renderSingleComment(s,root,postAuthorId)).join('')}${hiddenCount>0?`<button type="button" class="expandRepliesBtn" data-op="expand-replies/${e(root.id)}">展开 ${hiddenCount} 条回复</button>`:''}</div>`:'';
  return `<div class="commentFloor" data-floor="${e(root.id)}">${renderSingleComment(root,null,postAuthorId)}${subsHtml}</div>`;
 }).join('');
}

export function story(x,lead=false,pager='',visible=false){
 const href='post/'+x.id,tag=x.tags?.[0];
 if(!x.images?.length&&!x.thumbnails?.length&&!x.image&&!x.video)
 return `<article class="story written${lead?' lead':''}"><div class="by">${a('person/'+x.user_id,e(x.username))}</div>
 <div class="headline"><h2>${a(href,e(head(x))+i('ArrowUpRight'))}</h2>${pager}</div>
 ${x.title?'<p>'+e(x.content)+'</p>':''}</article>`;
 return `<article class="story${lead?' lead':''}"><a href="#${href}" aria-label="${e(head(x))}">${cover(x,lead,visible)}</a><div class="by">${tag?a('feed/topic/'+enc(tag),e(tag))+'<em>／</em>':''}${a('person/'+x.user_id,e(x.username))}</div>
 <div class="headline"><h2>${a(href,e(head(x))+(lead?i('ArrowUpRight',22):''))}</h2>${pager}</div></article>`;
}
export function masonry(list){
 data.streamPosts=list;
 return `<div class="stream">${list.map((x,j)=>{
  const href='post/'+x.id,tag=x.tags?.[0],name=e(head(x)),media=x.images?.length||x.thumbnails?.length||x.image||x.video;
  return `<article class="story${media?'':' prose'}">
  <a href="#${href}" aria-label="${name}">${media?cover(x,false,j<8):''}<h2>${name}</h2>${!media&&x.title?'<p>'+e(x.content)+'</p>':''}</a>
  <div class="credit">${a('person/'+x.user_id,e(x.username))}${tag?a('feed/topic/'+enc(tag),'#'+e(tag),'topic'):''}${Number.isInteger(x.likes)?`<span aria-label="${x.likes} 人喜欢">${i('Heart',14)} ${x.likes}</span>`:''}</div></article>`;
 }).join('')}</div>`;
}
export const grid=list=>masonry(list);
export async function feed(k='latest',term=''){
 const q=k==='topic'?term:'',sort=['latest','hot','following'].includes(k)?k:'latest';
 const res=await api('feed?limit=24&sort='+sort+'&q='+enc(q));const posts=res.data;
 data.feed={posts,sort,q,more:res.meta?.page?.nextCursor};
 if(sort==='latest'&&!q)data.tags=[...new Set(posts.flatMap(x=>x.tags).filter(x=>x&&x.length<13))].slice(0,6);
 const opts=[['latest','最新','feed'],...(!data.user?[]:[['following','关注','feed/following']]),['hot','热门','feed/hot'],...[...new Set([...(data.tags||[]),q].filter(Boolean))].map(x=>[x,e(x),'feed/topic/'+enc(x)])];
 return '<div class="feedbar">'+tab(opts,q||k,'categories')+controls()+'</div>'+(posts.length?`<div id="spread">${spread(0)}</div>`:blank(k==='following'?'关注感兴趣的作者，他们的作品会出现在这里。':'还没有作品。',data.live?a('feed','返回最新','link'):a('write','分享第一篇','solid')))+(res.meta?.page?.hasMore?b('more','继续浏览','soft center'):'')
}
export function spread(index){
 const list=data.feed.posts,n=list.length;
 const offset=(index+n)%n;data.feed.idx=offset;
 if(view()==='stream')return masonry(list);
 const other=list.filter((_,i)=>i!==offset);
 const controls=n>1?`<div class="arrows">${b('turn/-1',i('ArrowLeft'),'round','上一篇')}<output aria-live="polite">${rank(offset+1)} / ${rank(n)}</output>${b('turn/1',i('ArrowRight'),'round','下一篇')}</div>`:'';
 return `<div class="spread ${n===1?'single':''}">${story(list[offset],true,controls)}<aside>${other.slice(0,2).map(x=>story(x,false,'',true)).join('')}</aside></div>${other.length>2?'<h2 class="sub">更多作品</h2>'+grid(other.slice(2)):''}`
}

export async function post(id){
 const [x,replies]=await Promise.all([get('posts/'+id),get('posts/'+id+'/comments')]);if(location.hash==='#post/'+id)data.post=x;
 const pics=x.images||[];
 const dots=pics.length>1?`<div class="photoDots" role="tablist" aria-label="选择配图">${pics.map((_,idx)=>`<button type="button" class="photoDotBtn${idx===0?' isActive':''}" data-op="slide-to/${idx}" aria-label="第 ${idx+1} 张" aria-current="${idx===0?'true':'false'}"></button>`).join('')}</div>`:'';
 const track=pics.length?`<div class="photoTrack" data-count="${pics.length}">${pics.map((src,idx)=>`<div class="photoSlide" role="group" aria-roledescription="slide" aria-label="${idx+1} / ${pics.length}"><img class="slideImg${idx===0?' full':''}" draggable="false" decoding="async" loading="${idx<=1?'eager':'lazy'}" alt="作品配图 ${idx+1}" src="${e(src)}"></div>`).join('')}</div>`:'';
 const media=x.video?`<video playsinline controls preload="metadata" src="${e(x.video)}"></video>`:pics.length?`${track}${pics.length>1?`<div class="arrows">${b('slide/-1',i('ChevronLeft'),'round','上一张')}<output id="counter">1 / ${pics.length}</output>${b('slide/1',i('ChevronRight'),'round','下一张')}</div>${dots}`:''}`:'';
 const isSelf=data.user&&Number(data.user.id)===Number(x.user_id);
 const authorAction=(!data.live&&data.user&&!isSelf)
  ? b('follow/'+x.user_id+'/'+(x.is_following?'off':'on'),x.is_following?'已关注':'关注','readerFollowBtn'+(x.is_following?' isFollowing':''))
  : (!data.user&&!data.live?a('person/'+x.user_id,'主页','readerFollowBtn'):'');
 const showBody=!x.title||x.title.trim()!==(x.content||'').trim();
 const composer=data.live
  ? `<div class="readerComposer"><div class="composerRow readonlyDock"><span class="readonlyCounts">${i('Heart',16)} ${x.likes}</span><span class="readonlyCounts">${i('MessageCircle',16)} ${replies.length}</span>${b('share/'+enc('post/'+id),i('Share2',16),'dockActBtn','分享链接')}</div></div>`
  : `<div class="readerComposer">
   <div class="replyBanner" hidden><span class="replyBannerText"></span><button type="button" data-op="cancel-reply" aria-label="取消回复">${i('X',13)}</button></div>
   <div class="composerRow">
    <form class="commentPill" data-form="comment">
     <input type="hidden" name="reply_to" value=""><input type="hidden" name="reply_to_comment_id" value="">
     ${data.user?thumb(data.user.username,data.user.avatar):''}
     <input aria-label="评论内容" required maxlength="1000" name="content" placeholder="说点什么…">
     <button class="commentSend" aria-label="发送评论">${i('Send',15)}</button>
    </form>
    <div class="readerDockActions">
     ${reaction('like',x)}
     ${reaction('save',x)}
     ${b('focus',i('MessageCircle',17)+'<span>'+replies.length+'</span>','dockActBtn','写评论')}
     ${b('share/'+enc('post/'+id),i('Share2',17),'dockActBtn','分享链接')}
    </div>
   </div>
  </div>`;
 return `<div class="return">${b('back',i('ArrowLeft')+' 返回','link')}${share('post/'+id,' 分享')}</div><div class="reading ${media?'':'textonly'}">${media?'<div class="photo">'+media+'</div>':''}
 <section class="readerPane">
  <div class="readerTop">
   <div class="readerAuthor">${a('person/'+x.user_id,thumb(x.username,x.avatar)+'<strong>'+e(x.username)+'</strong>','userMeta')}</div>
   <div class="readerTopActions">${authorAction}<button type="button" class="readerCloseBtn exitReader" aria-label="关闭详情">${i('X',18)}</button></div>
  </div>
  <div class="readerScroll">
   ${x.title?'<h1>'+e(x.title)+'</h1>':''}${showBody?'<p class="copy">'+e(x.content)+'</p>':''}
   ${x.tags?.length?`<div class="links readerTags">${x.tags.map(tag=>a('feed/topic/'+enc(tag),'#'+e(tag),'tagChip')).join('')}</div>`:''}
   <div class="postDate">${time(x.created_at)}</div>
   <div class="commentCountBar">共 ${replies.length} 条评论</div>
   <div id="discussion" class="commentThread">${renderCommentList(replies,x.user_id)}</div>
  </div>
  ${composer}
 </section></div>`
}
export function reaction(op,x){
 const like=op==='like',on=like?x.isLiked:x.isSaved,word=like?'点赞':'收藏';
 const label=like?`<span>${x.likes}</span>`:`<span>${on?'已收藏':'收藏'}</span>`;
 return `<button type="button" class="dockActBtn${on?' isActive':''}" data-op="react/${op}" aria-label="${on?'取消':''}${word}" aria-pressed="${!!on}" title="${word}">${i(like?'Heart':'Bookmark',17)}${label}</button>`
}

export function write(){
 const draft=JSON.parse(localStorage.getItem('draft-'+data.user.id)||'{}');
 return `<form data-form="publish" class="write creatorShell">
 <div class="creatorTop">
  <div class="creatorTabs" role="tablist" aria-label="发布类型">
   <button type="button" class="creatorTab isActive" data-op="write-mode/image" role="tab" aria-selected="true">上传图文</button>
   <button type="button" class="creatorTab" data-op="write-mode/video" role="tab" aria-selected="false">上传视频</button>
   <button type="button" class="creatorTab" data-op="write-mode/text" role="tab" aria-selected="false">写文字</button>
  </div>
  <div class="creatorTopRight">
   <span id="saved" class="draftBadge">${draft.content?'已恢复草稿':'草稿箱'}</span>
   ${b('back','取消','overlaySubBtn')}
   <button class="solid creatorSubmit">发布作品 ${i('ArrowUpRight',15)}</button>
  </div>
 </div>
 <div class="creatorBody">
  <label class="creatorDrop" id="creatorDrop">
   <div id="preview" class="creatorDropInner">
    <span class="creatorDropIcon">${i('Camera',28)}</span>
    <strong id="dropTitle">拖拽图片到此或点击上传</strong>
    <small id="dropHint">支持多张 PNG / JPG / WebP，单篇图文清晰展示</small>
    <span class="creatorDropBtn">选择文件</span>
   </div>
   <input id="creatorFile" type="file" multiple accept="image/png,image/jpeg,image/webp" name="media">
  </label>
  <div class="creatorSpecs" id="creatorSpecs">
   <div><strong>图片格式</strong><small>支持 PNG、JPG、WebP 多图连传</small></div>
   <div><strong>视频规格</strong><small>切换「上传视频」可单独发布 MP4</small></div>
   <div><strong>草稿保护</strong><small>文字自动保存在当前浏览器本机</small></div>
  </div>
  <section class="creatorFields">
   <input name="title" class="creatorTitleInput" placeholder="填写标题，更容易吸引阅读" maxlength="80" value="${e(draft.title)}">
   <textarea name="content" required maxlength="5000" rows="7" placeholder="记录想法、经验或精彩瞬间…">${e(draft.content)}</textarea>
   <input name="tags" class="creatorTagsInput" maxlength="300" placeholder="# 添加话题标签，用空格分开" value="${e(draft.tags)}">
  </section>
 </div></form>`
}

export async function search(q=''){
 const historyList=getSearchHistory();
 const baseRecs=[...(data.tags||[]),'旅行','摄影','视频','核科技','核聚变','BNCT'];
 const recs=[...new Set(baseRecs.filter(x=>x&&String(x).trim()))].slice(0,8);
 const [posts,people]=q?await Promise.all([get('feed?q='+enc(q)),get('members/search?q='+enc(q.slice(0,24)))]):[[],[]];
 const list=q?data.cat.apps.filter(t=>(t.name+t.description).toLowerCase().includes(q.toLowerCase())):[];
 const discoveryPanel=`<div class="searchDiscovery">
  ${historyList.length?`<div class="searchBlock"><div class="searchBlockHead"><span>历史记录</span><button type="button" class="searchClearBtn" data-op="clear-search-history" title="清空历史记录" aria-label="清空历史记录">${i('X',14)}<span>清空</span></button></div><div class="searchChips">${historyList.map(h=>a('search/'+enc(h),e(h),'searchChip')).join('')}</div></div>`:''}
  <div class="searchBlock"><div class="searchBlockHead"><span>猜你想搜</span></div><div class="searchSuggestGrid">${recs.map(r=>a('search/'+enc(r),i('Search',14)+'<span>'+e(r)+'</span>','searchSuggestItem')).join('')}</div></div>
 </div>`;
 return `<section class="searchHub">
  <form data-form="search" class="searchPillMain">
   ${i('Search',19)}
   <input name="q" aria-label="搜索内容" required maxlength="120" value="${e(q)}" placeholder="搜索作品、作者或领域应用…">
   <button class="solid searchPillBtn">搜索</button>
  </form>
  ${!q?discoveryPanel:!(posts.length+people.length+list.length)?`<div class="searchEmpty">${blank('没有找到与「'+q+'」匹配的结果，换个关键词试试。')}</div>${discoveryPanel}`:`
   <div class="searchResultMeta">找到 ${posts.length} 篇作品${people.length?` · ${people.length} 位作者`:''}${list.length?` · ${list.length} 个应用`:''}</div>
   ${(people.length||list.length)?`<div class="searchEntityRow">${people.map(x=>a('person/'+x.id,thumb(x.username,x.avatar)+'<span>'+e(x.username)+'</span>','entityChip')).join('')}${list.map(x=>entry(x,e(x.name),'entityChip appChip')).join('')}</div>`:''}
   ${posts.length?grid(posts):''}`}
 </section>`;
}

export function catalog(k='all',q=''){
 const ids=enabled();
 if(![...ids,'tools','all'].includes(k))k='all';
 const apps=domainAppsFor(data.cat.apps,k).filter(x=>(x.name+x.description).toLowerCase().includes(q.toLowerCase()));
 const icon=x=>x.kind==='official'?'Globe':({dsa:'ChartNoAxesCombined',mcskin:'UserRound',mcsm:'Gamepad2',transport:'FileText',appearance:'Camera',circuitjs:'Cpu'})[x.id]||'Activity';
 return `<div class="directory"><section><div class="domainTitle"><h1>领域与应用</h1></div><small>资讯由 AIHOT 提供</small>
 <div class="domainList">${domains()}</div>
 <div class="shortcuts">${a('apps','全部应用','link')}${a('apps/tools','综合应用','link')}${b('menu','其他模块 '+i('LayoutGrid',16),'link')}</div></section>
 <section><div class="appHead"><h2>${k==='all'?'全部应用':fieldTitle(k)+' · 应用'} <em>${apps.length}</em></h2>
 <form class="inline" data-form="apps/${e(k)}">${i('Search')}<input name="q" type="search" aria-label="查找应用" placeholder="查找应用" value="${e(q)}"><button>搜索</button></form></div>
 <div class="tools">${apps.map(x=>entry(x,`<span class="toolIcon">${i(icon(x),22)}</span><div><h3>${e(x.name)}</h3><p>${e(x.description)}</p><small>${fieldTitle(field(x.area))}　／　${({native:'独立应用',official:'原始资料',system:'站内服务'})[x.kind]}${x.protected?' · 需站点授权':''}</small></div>`,'tool')).join('')}</div>${apps.length?'':blank(q?'没有匹配的应用。':'该领域尚未挂载应用。',q?a('apps/'+k,'清除搜索','link'):a('apps','全部应用','link'))}</section></div>`
}

function entry(x,body,cls){
 if(x.id==='transport')return a('tool/transport',body+i('ArrowRight',16),cls);
 if(x.protected)return a('native/'+x.id,body+i('ArrowRight',15),cls);
 if(x.entry)return ext(x.entry,body,cls);
 if(cls==='tool')return '<div class="tool">'+body+i('Lock',16)+'</div>';
 return '<div class="'+cls+'">'+body+'<small>'+(x.protected?'需站点授权 · '+fmtLimit(x.limit):'待接入')+'</small></div>'
}
const fmtLimit=x=>Number.isSafeInteger(x)?'并发上限 '+x:'';
export function tool(id){
 if(id==='transport'&&data.cat.apps.some(x=>x.id===id))return `<div class="deck"><div class="return">${b('back',i('ArrowLeft')+' 返回','link')}<small>仅在本标签页保留草稿 · 文件不会上传</small></div>
 <div class="hosttitle"><h1>输运输入编辑器</h1><div class="links"><select aria-label="输入格式"><option value="mcnp">MCNP</option><option value="phits">PHITS</option></select><label class="soft localfile">选择文件<input type="file" accept=".inp,.i,.txt,.dat"></label><button class="solid export">下载</button></div></div>
 <div class="deckgrid"><div class="code"></div><aside><h3>检查与定位</h3><small role="status"></small><div class="outline"></div><small>仅作文本检查，不执行计算。</small></aside></div></div>`;

 const x=data.cat.apps.find(x=>x.id===id);
 if(x?.entry&&/^https:\/\//.test(x.entry))return location.replace(x.entry);
 return catalog(x?field(x.area):'all')
}
