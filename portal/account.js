import {e,i,a,b,title,blank,get,data,thumb,time,relTime,tab,fmtUid,canonicalAppLabel} from './kit.js';
import {masonry} from './read.js';

const me=()=>data.user.id;
const personRow=x=>`<div class="peopleCard">${a('person/'+x.id,thumb(x.username,x.avatar)+'<div class="peopleMeta"><strong>'+e(x.username)+'</strong><small>'+(x.is_online?'当前在线':'社区成员')+'</small></div>','peopleMain')}${a('person/'+x.id,'查看主页','peopleAction')}</div>`;
const fallback=msg=>blank(msg,a('feed','去社区看看','link'));

let cachedIpRegion=null;
async function fetchSelfIpRegion(){
 if(cachedIpRegion!==null)return cachedIpRegion;
 try{
  const r=await fetch('/api/v2/folio/ip-region',{credentials:'same-origin'});
  const j=await r.json().catch(()=>null);
  const reg=(j?.data?.region||'').trim();
  if(reg){cachedIpRegion=reg;return reg;}
 }catch{}
 cachedIpRegion='未知';
 return cachedIpRegion;
}
function readProfileMeta(uid){
 try{return JSON.parse(localStorage.getItem('folio.profile.meta.'+uid)||'{}')||{}}catch{return {}}
}

const presenceMeta={
 online:{label:'在线',cls:'isOnline'},
 busy:{label:'忙碌',cls:'isBusy'},
 hidden:{label:'隐身',cls:'isHidden'}
};

function profileHeadHtml({user,isSelf,stats,actionsHtml,rolePill='',presenceStatus='online',ipRegion=''}){
 const meta=readProfileMeta(user.id);
 const bio=(user.bio||meta.bio||'').trim();
 const ipLoc=(ipRegion||user.ip_region||user.region||'未知').trim();
 const pm=presenceMeta[presenceStatus]||presenceMeta.online;
 const statusDot=isSelf
  ? `<div class="xhsStatusWrap">
      <button type="button" class="xhsStatusDot ${pm.cls}" data-op="toggle-presence-pop" title="在线状态：${pm.label}（点击切换）" aria-label="在线状态：${pm.label}，点击切换" aria-haspopup="menu" aria-expanded="false"></button>
      <div class="xhsStatusPop" id="xhsStatusPop" role="menu" hidden>
       ${Object.entries(presenceMeta).map(([val,m])=>`<button type="button" role="menuitem" class="xhsStatusOpt${presenceStatus===val?' isActive':''}" data-op="pick-presence/${val}"><i class="presenceDot ${m.cls}"></i><span>${m.label}</span></button>`).join('')}
      </div>
     </div>`
  : (user.is_online?`<span class="xhsStatusDot isOnline isStatic" title="当前在线" aria-label="当前在线"></span>`:'');

 const nameBlock=isSelf
  ? `<div class="xhsInlineNameWrap" id="xhsNameWrap">
      <button type="button" class="xhsEditableName" data-op="inline-edit-name" title="点击修改昵称（自动查重）">
       <h1 class="xhsName">${e(user.username)}</h1>
       <span class="xhsEditPencil" aria-hidden="true">${i('PenLine',12)}</span>
      </button>
      ${rolePill}
     </div>`
  : `<div class="xhsNameLeft"><h1 class="xhsName">${e(user.username)}</h1>${rolePill}</div>`;

 const bioBlock=isSelf
  ? `<div class="xhsInlineBioWrap" id="xhsBioWrap">
      <button type="button" class="xhsEditableBio${bio?'':' isEmpty'}" data-op="inline-edit-bio" title="点击编辑个人简介">
       <span>${bio?e(bio):'点击添加个人简介…'}</span>
       <span class="xhsEditPencil" aria-hidden="true">${i('PenLine',11)}</span>
      </button>
     </div>`
  : (bio?`<p class="xhsBio">${e(bio)}</p>`:'');

 return `<header class="xhsProfileHead">
  <div class="xhsAvatarWrap">${thumb(user.username,user.avatar)}${statusDot}</div>
  <div class="xhsProfileInfo">
   <div class="xhsNameLine">
    ${nameBlock}
    ${actionsHtml?`<div class="xhsActions">${actionsHtml}</div>`:''}
   </div>
   <div class="xhsIdLine">
    <span class="xhsIdSlot">ID ${e(fmtUid(user.id))}</span>
    <span class="xhsDot" aria-hidden="true">·</span>
    <span>IP 属地：${e(ipLoc)}</span>
   </div>
   <div class="xhsStatsLine">
    ${isSelf?`<a class="xhsStat" href="#me/people/following"><strong>${stats.following}</strong><span>关注</span></a>`:`<span class="xhsStat"><strong>${stats.following}</strong><span>关注</span></span>`}
    ${isSelf?`<a class="xhsStat" href="#me/people/followers"><strong>${stats.followers}</strong><span>粉丝</span></a>`:`<span class="xhsStat"><strong>${stats.followers}</strong><span>粉丝</span></span>`}
    <span class="xhsStat"><strong>${stats.likes}</strong><span>获赞</span></span>
    ${isSelf?`<a class="xhsStat" href="#me/saved"><strong>${stats.saves}</strong><span>收藏</span></a>`:`<span class="xhsStat"><strong>${stats.saves}</strong><span>收藏</span></span>`}
   </div>
   ${bioBlock}
  </div>
 </header>`;
}

export async function person(id){
 const [p,list]=await Promise.all([
  get('users/'+id),
  get('feed?limit=60&user_id='+encodeURIComponent(id))
 ]);
 const self=+id===data.user?.id;
 if(self)return account('home');
 const buttons=data.live?'':b('follow/'+id+'/'+(p.is_following?'off':'on'),p.is_following?'已关注':'+ 关注','xhsBtn'+(p.is_following?'':' isPrimary'))+b('dm/'+id,'发私信','xhsBtn')+b('present/'+id,i('Gift',13)+'<span>送礼</span>','xhsBtn','赠送礼物');
 const totalLikes=list.reduce((sum,x)=>sum+(Number(x.likes)||0),0);
 const stats={
  following:Number(p.following_count??0),
  followers:Number(p.followers_count??0),
  likes:Number(p.likes_count??totalLikes),
  saves:Number(p.saves_count??0)
 };
 return `<div class="xhsProfileShell">
  ${profileHeadHtml({user:p,isSelf:false,stats,actionsHtml:buttons})}
  <nav class="xhsProfileTabs" aria-label="主页内容"><span class="xhsTab isActive">作品 <em>${list.length}</em></span></nav>
  <section class="xhsProfileBody">${list.length?masonry(list):fallback('暂未发布公开作品。')}</section>
 </div>`;
}

export async function account(k='home',rel='following'){
 if(k==='wallet'||k==='gift'||k==='settings'||k==='sessions'){k='home';}
 const isAdm=Boolean(data.user?.isAdmin);
 const tabs=[
  ['home','作品','me'],
  ['saved','收藏','me/saved'],
  ['people','关系','me/people'],
  ...(!isAdm?[['access','全站权限','me/access']]:[])
 ];
 const [p,myPosts,mySaves,followingList,followersList,pres,selfIpRegion]=await Promise.all([
  get('users/'+me()).catch(()=>data.user),
  get('feed?limit=80&user_id='+encodeURIComponent(me())).catch(()=>[]),
  get('me/saves').catch(()=>[]),
  get('social/following').catch(()=>[]),
  get('social/followers').catch(()=>[]),
  get('presence/preferences').catch(()=>({status:'online'})),
  fetchSelfIpRegion()
 ]);
 const userObj={...data.user,...(p||{})};
 const totalLikes=(myPosts||[]).reduce((sum,x)=>sum+(Number(x.likes)||0),0);
 const stats={
  following:(followingList||[]).length,
  followers:(followersList||[]).length,
  likes:totalLikes,
  saves:(mySaves||[]).length
 };
 const rolePill=isAdm?'<span class="roleBadge roleAdmin">管理员</span>':data.user?.isFamily?'<span class="roleBadge roleFamily">家人</span>':'';
 const body=await accountPage(k,rel,{myPosts,mySaves});
 return `<div class="xhsProfileShell">
  ${profileHeadHtml({user:userObj,isSelf:true,stats,actionsHtml:'',rolePill,presenceStatus:pres?.status||'online',ipRegion:selfIpRegion})}
  <nav class="xhsProfileTabs" aria-label="个人主页导航">${tabs.map(([id,label,href])=>{
   const cnt=id==='home'?`<em>${(myPosts||[]).length}</em>`:id==='saved'?`<em>${(mySaves||[]).length}</em>`:'';
   return `<a href="#${href}" class="xhsTab${id===k?' isActive':''}">${label}${cnt}</a>`;
  }).join('')}</nav>
  <section class="xhsProfileBody">${body}</section>
 </div>`;
}

async function accountPage(k,rel,prefetched={}){
 if(k==='home'){
  const list=prefetched.myPosts??await get('feed?limit=80&user_id='+encodeURIComponent(me()));
  return list.length?masonry(list):fallback('暂未发布公开作品。');
 }
 if(k==='access'){
  if(data.user?.isAdmin){
   return `<div class="settingsCard"><div class="settingsCardHead"><div><h3>管理员默认拥有全站访问权限</h3><p>如需管理其他成员或审批开通申请，请在「账号与项目审批」统一操作。</p></div>${b('open-panel/access','打开账号与项目审批','opBtnPrimary')}</div></div>`;
  }
  const ov=await get('access/overview');
  const stLabel={approved:'已开通',pending:'审批中',revoked:'已暂停',none:'未开通'};
  const stCls={approved:'badgeOk',pending:'badgeWarn',revoked:'badgeMuted',none:'badgeMuted'};
  return `<div class="peopleGrid">${(ov.items||[]).map(it=>`<div class="peopleCard">
    <div class="peopleMeta"><strong>${e(canonicalAppLabel(it.label))}</strong><small>${e(it.desc)}</small></div>
    <div class="accessCardCtrl">
     <span class="uxBadge ${stCls[it.status]||'badgeMuted'}">${stLabel[it.status]||it.status}</span>
     ${it.status==='none'||it.status==='revoked'?b('access-apply/'+it.id+'/'+encodeURIComponent(it.label),'申请开通','profileBtn isPrimary'):''}
    </div>
   </div>`).join('')}</div>
   ${(ov.requests||[]).length?`<h3 class="ledgerTitle" style="margin-top:16px;">我的申请记录</h3><div class="ledgerList">${ov.requests.map(r=>`<div class="ledgerRow"><div><strong>${e(r.app_label)}</strong><small>${relTime(r.created_at)}${r.reason?' · '+e(r.reason):''}${r.review_note?' · 审批：'+e(r.review_note):''}</small></div><span class="uxBadge ${stCls[r.status]||'badgeMuted'}">${stLabel[r.status]||r.status}</span></div>`).join('')}</div>`:''}`;
 }
 if(k==='saved'){
  const list=prefetched.mySaves??await get('me/saves');
  return list.length?masonry(list):fallback('收藏的作品会出现在这里。');
 }
 if(k==='people'){
  const rows=['following','followers','blocks'];
  if(!rows.includes(rel))rel='following';
  const people=await get(rel==='blocks'?'me/blocks':'social/'+rel);
  return `<div class="xhsSubRow">
    <div class="subPills">${rows.map((r,j)=>a('me/people/'+r,['关注','粉丝','已屏蔽'][j],rel===r?'isActive':'')).join('')}</div>
    ${a('search','查找成员','xhsBtn')}
   </div>
   <div class="peopleGrid">${people.length?people.map(personRow).join(''):fallback('暂无成员。')}</div>`;
 }
 return '';
}

function mailTheme(m){
 const s=String(m?.subject||'');
 if(Number(m?.reward_amount)>0||/福利|奖励|狗狗币|红包|赠送|礼遇/.test(s)){
  return {emoji:'🎁',cls:'isReward',tag:'福利奖励'};
 }
 if(/审批|授权|开通|权限|申请|通过|驳回/.test(s)){
  return {icon:'ShieldCheck',cls:'isAccess',tag:'权限审批'};
 }
 if(/安全|密码|登录|设备|账号|合并/.test(s)){
  return {icon:'Lock',cls:'isSecurity',tag:'账户安全'};
 }
 if(/关注|点赞|评论|回复|玫瑰|礼物|私信/.test(s)){
  return {icon:'Heart',cls:'isSocial',tag:'社区互动'};
 }
 return {icon:'Bell',cls:'isSystem',tag:'系统通知'};
}

export function renderMailDetailHtml(m){
 const th=mailTheme(m);
 const badge=th.emoji?`<span class="mailEmoji" aria-hidden="true">${th.emoji}</span>`:i(th.icon,18);
 const rewardHtml=Number(m.reward_amount)>0
  ? `<div class="mailDetailReward">
      <div class="mailDetailRewardInfo"><span class="mailEmoji" aria-hidden="true">🎁</span><div><strong>+${m.reward_amount} 狗狗币</strong><small>${m.claimed_at?'已领取并计入余额':'点击即可领取到当前账号余额'}</small></div></div>
      ${m.claimed_at?'<span class="badgeOk uxBadge">已领取</span>':b('mail-claim-all','立即领取','mallSendBtn')}
     </div>`
  : '';
 return `<div class="mailDetailView">
  <div class="mailDetailBar">
   <button type="button" class="mailBackBtn" data-op="mail-back">${i('ArrowLeft',15)}<span>返回</span></button>
   <span class="mailDetailCat ${th.cls}">${e(th.tag)}</span>
  </div>
  <article class="mailDetailCard">
   <header class="mailDetailHead">
    <div class="mailIconBadge ${th.cls}">${badge}</div>
    <div class="mailDetailMeta">
     <h2>${e(m.subject||'系统通知')}</h2>
     <div class="mailDetailSub"><span>${e(m.sender_name_snapshot||'Super Agent')}</span><span aria-hidden="true">·</span><span>${time(m.created_at)}</span></div>
    </div>
   </header>
   ${rewardHtml}
   <div class="mailDetailBody">${e(m.body||'暂无正文内容。')}</div>
  </article>
 </div>`;
}

export async function inbox(key='all'){
 const [rooms,letters]=await Promise.all([get('conversations'),get('mail')]);
 const msgs=letters.messages||[];
 window.__folioMailList=msgs;
 window.__folioMailPendingRewards=Number(letters.pending_rewards||0);
 const unreadMail=msgs.filter(m=>!m.read_at).length;
 const mail=key==='mail'||key.startsWith('mail/');
 const mailId=key.startsWith('mail/')?Number(key.slice(5)):0;
 const room=mail?null:(rooms.find(x=>x.id===+key)||(key==='all'?rooms[0]:null));
 const thread=room?await get('conversations/'+room.id+'/messages'):[];
 const picked=mail||Boolean(room&&key!=='all');

 const chatListHtml=rooms.length?rooms.map(x=>`<a class="inboxItem${!mail&&room?.id===x.id?' isActive':''}" href="#inbox/${x.id}">
  ${thumb(x.display_name,x.avatar)}
  <div class="inboxItemMeta">
   <div class="inboxItemTop"><strong>${e(x.display_name)}</strong>${x.unread_count?`<span class="unreadDot">${x.unread_count>99?'99+':x.unread_count}</span>`:''}</div>
   <small>${e(x.last_message||'开始聊天吧')}</small>
  </div>
 </a>`).join(''):'<div class="inboxListEmpty">暂无私信会话</div>';

 const mailSummary=unreadMail?`有 ${unreadMail} 条未读通知`:`共 ${msgs.length} 条通知与站内信`;

 let stageHtml='';
 if(mail){
  const activeMail=mailId?msgs.find(x=>Number(x.id)===mailId):null;
  const listHtml=msgs.length?msgs.map(m=>{
   const th=mailTheme(m);
   const badge=th.emoji?`<span class="mailEmoji" aria-hidden="true">${th.emoji}</span>`:i(th.icon,17);
   const preview=(m.body||'').replace(/\s+/g,' ').trim();
   return `<button type="button" class="mailItem mailPreviewRow${!m.read_at?' isUnread':''}" data-op="mail-open/${m.id}" data-mail-id="${m.id}" data-mail-unread="${!m.read_at?'1':'0'}" data-mail-reward="${m.reward_amount>0?'1':'0'}">
    <span class="mailIconBadge ${th.cls}">${badge}</span>
    <span class="mailMain">
     <span class="mailHead"><strong>${e(m.subject||'系统通知')}</strong>${m.reward_amount>0?`<span class="rewardChip">+${m.reward_amount} 狗狗币${m.claimed_at?'':' · 待领'}</span>`:''}</span>
     <span class="mailPreviewText">${e(preview||'点击查看通知详情')}</span>
    </span>
    <span class="mailSide">
     <span class="mailTime">${relTime(m.created_at)}</span>
     <span class="mailChevron" aria-hidden="true">${i('ChevronRight',14)}</span>
    </span>
   </button>`;
  }).join(''):blank('暂时没有通知或站内信。');

  const previewShell=`<div class="mailPreviewPane" id="mailPreviewPane"${activeMail?' hidden':''}>
   <div class="mailTopBar">
    <div class="subPills inlinePills">
     <button type="button" class="mailFilterBtn isActive" data-op="mail-filter/all">全部 (${msgs.length})</button>
     <button type="button" class="mailFilterBtn" data-op="mail-filter/unread">未读 (${unreadMail})</button>
     <button type="button" class="mailFilterBtn" data-op="mail-filter/reward">福利奖励</button>
    </div>
    <div class="mailActions">
     ${unreadMail?b('mail-read-all','全部已读','profileBtn'):''}
     ${letters.pending_rewards>0?b('mail-claim-all','领取 '+letters.pending_rewards+' 狗狗币','profileBtn isPrimary'):''}
    </div>
   </div>
   <div class="mailFeed">${listHtml}</div>
  </div>
  <div class="mailDetailHost" id="mailDetailHost"${activeMail?'':' hidden'}>${activeMail?renderMailDetailHtml(activeMail):''}</div>`;
  stageHtml=previewShell;
 }else if(room){
  stageHtml=`<div class="chatTopBar">
   <div class="chatPeer">${a('inbox',i('ArrowLeft',18),'mobile chatBack')}${thumb(room.display_name,room.avatar)}<div><strong>${e(room.display_name)}</strong><small>${room.type==='group'?'群聊会话':'私信会话'}</small></div></div>
   <div class="chatTopActions">${room.unread_count?b('read/'+room.id,'标为已读','profileBtn'):''}</div>
  </div>
  <div class="bubbles chatFeed">${thread.length?thread.map((x,idx)=>{
   const mine=x.sender_id===me();
   const prev=thread[idx-1];
   const showTime=!prev||(new Date(x.created_at)-new Date(prev.created_at)>300000);
   return `${showTime?`<div class="chatTimeStamp">${relTime(x.created_at)}</div>`:''}<div class="chatBubbleRow${mine?' isMine':''}">${mine?'':thumb(x.username,x.avatar)}<div class="chatBubble">${mine?'':`<span class="chatSender">${e(x.username)}</span>`}<p>${e(x.content)}</p></div></div>`;
  }).join(''):blank('打个招呼，发出第一条消息吧。')}</div>
  <div class="chatComposer">
   <form class="commentPill chatPill" data-form="send/${room.id}">
    <input name="content" maxlength="2000" autocomplete="off" required placeholder="发消息…" aria-label="消息内容">
    <button class="commentSend" aria-label="发送消息">${i('Send',15)}</button>
   </form>
  </div>`;
 }else{
  stageHtml=`<div class="inboxEmptyStage">${i('MessagesSquare',36)}<h3>选择一段对话</h3><p>从左侧选择联系人，或在社区主页发起新的私信。</p></div>`;
 }

 const pinnedMail=`<a class="inboxItem inboxItemPinned${mail?' isActive':''}" href="#inbox/mail">
  <span class="avatar mailBadgeIcon">${i('Bell',16)}</span>
  <div class="inboxItemMeta">
   <div class="inboxItemTop"><strong>通知与站内信</strong>${unreadMail?`<span class="unreadDot">${unreadMail>99?'99+':unreadMail}</span>`:''}</div>
   <small>${e(mailSummary)}</small>
  </div>
 </a>`;

 return `<div class="inboxShell${picked?' isPicked':''}">
  <aside class="inboxSidebar">
   <div class="inboxSideHead"><h1>消息</h1></div>
   <div class="inboxSearchWrap">${i('Search',14)}<input id="inboxFilter" type="search" placeholder="搜索会话或通知…" aria-label="筛选消息"></div>
   <div class="inboxList">
    ${pinnedMail}
    ${chatListHtml}
   </div>
  </aside>
  <section class="inboxStage">${stageHtml}</section>
 </div>`;
}
