(()=>{
if(new URLSearchParams(location.search).get('legacy')==='1')return;
const frame=$('betaFrame');
 // Use native platform rooms; navigate only when match starts.
 const baseChooseWerewolf=chooseLobby,baseEnterWerewolf=enter,baseRenderWerewolf=render,baseRulesWerewolf=openRules;
 chooseLobby=function(k,refresh=true){
  if(k!=='werewolf')return baseChooseWerewolf(k,refresh);
  $('gameType').value=k;$('cgConfig').hidden=false;$('pwWcConfig').hidden=true;$('tbPractice').hidden=true;
  $('cgCap').replaceChildren(...[6,7,8,9,10,11,12].map(n=>new Option(n,n)));$('cgCap').value='8';
  $('gameFilter').value=k;if(refresh)refreshRooms();
 };
 enter=function(action,code,password='',seatLimit,guard117){
  if($('gameType').value!=='werewolf')return baseEnterWerewolf(action,code,password,seatLimit,guard117);
  return api(action,{...guard117,name:$('name').value,avatar:$('avatar').value,code,game:$('gameType').value,roomName:$('roomName').value,capacity:seatLimit||Number($('cgCap').value),private:$('privacy').value==='private',password:action==='create'?$('password').value:password});
 };
 openRules=function(inRoom){
  const k=inRoom?currentRulesGame:$('gameType').value;
  if(k==='werewolf'){const root=$('rules');let section=root.querySelector('[data-rules-game="werewolf"]');if(!section){section=document.createElement('section');section.dataset.rulesGame='werewolf';section.textContent='月影村 V1.1 Final：6～12 人。確認身分後，進入夜間技能、黎明、白天發言、投票及放逐。獵人遭襲擊或放逐可反擊（毒殺除外）；女巫兩種藥劑各限一次；守衛不得連續守同一人。狼人數達其他存活人數獲勝，狼人全數出局則村莊獲勝。短暫斷線保留原座位，主動離房由電腦接手。';root.append(section)}$('rulesTitle').textContent='狼人殺・月影村－玩法';root.querySelectorAll('[data-rules-game]').forEach(el=>{el.hidden=el!==section;el.style.display=el.hidden?'none':''});if(!root.open)root.showModal();return}
  return baseRulesWerewolf(inRoom);
 };
 render=function(r){
  if(r.game!=='werewolf')return baseRenderWerewolf(r);
  window.betaState?.(r);
  $('entry').hidden=true;$('game').hidden=true;$('chessHall').hidden=true;
  if(r.phase!=='lobby')location.assign('/werewolf/');
 };

 // Fireball Island: route only Volcano rooms; leave every existing game handler intact.
 const baseChooseVolcano=chooseLobby,baseEnterVolcano=enter,baseRenderVolcano=render,baseRulesVolcano=openRules;
 chooseLobby=function(k,refresh=true){
  if(k!=='volcano')return baseChooseVolcano(k,refresh);
  $('gameType').value=k;$('cgConfig').hidden=false;$('pwWcConfig').hidden=true;$('tbPractice').hidden=true;
  $('cgCap').replaceChildren(...[2,3,4].map(n=>new Option(n,n)));$('cgCap').value='4';
  $('gameFilter').value=k;if(refresh)refreshRooms();
 };
 enter=function(action,code,password='',seatLimit,guard117){
  if($('gameType').value!=='volcano')return baseEnterVolcano(action,code,password,seatLimit,guard117);
  return api(action,{...guard117,name:$('name').value,avatar:$('avatar').value,code,game:'volcano',roomName:$('roomName').value,capacity:seatLimit||Number($('cgCap').value),private:$('privacy').value==='private',password:action==='create'?$('password').value:password});
 };
 openRules=function(inRoom){
  const k=inRoom?currentRulesGame:$('gameType').value;
  if(k!=='volcano')return baseRulesVolcano(inRoom);
  const root=$('rules');let section=root.querySelector('[data-rules-game="volcano"]');
  if(!section){section=document.createElement('section');section.dataset.rulesGame='volcano';section.textContent='2–4 人。大型島嶼 64 個地點、91 條路線。每回合通常 5 步，可沿相鄰路線移動、拾取寶藏，回港存放寶藏。每輪火山噴發，被撞飛可能失去未存放寶藏。先達 12 分觸發終局，或第 10 輪結算時已存放分數最多者獲勝（同分並列）。難度於選角前由房主設定。';root.append(section)}
  $('rulesTitle').textContent='火球島：熔岩秘境－遊戲規則';root.querySelectorAll('[data-rules-game]').forEach(el=>{el.hidden=el!==section;el.style.display=el.hidden?'none':''});if(!root.open)root.showModal();
 };
 render=function(r){
  if(r.game!=='volcano')return baseRenderVolcano(r);
  window.betaState?.(r);
  $('entry').hidden=true;$('game').hidden=true;$('chessHall').hidden=true;
  if(r.phase!=='lobby')location.assign('/volcano/');
 };

let ui,latest=[null,false,[]],room=window.initialRoom11||null,pending=false;
delete window.initialRoom11;
const restoring=!!(session||sgsSession);
window.loadStage11?.(2,restoring?'正在重新連接房間…':'正在載入新版大廳…');
const key=r=>r.game+'#'+r.code;
const games116=['sgs','avalon','whitechapel','undercover','soup','cats','mine','ra','timebomb','gomoku','go','xiangqi','chess','reversi','ember','tide','volcano','werewolf'];
const RECENT116='partyRecent116',ACTIVE116='partyRecentActive116';
let recentActive116='';
try{recentActive116=sessionStorage.getItem(ACTIVE116)||''}catch{}
function clearActive116(){recentActive116='';try{sessionStorage.removeItem(ACTIVE116)}catch{}}
function recordRecent116(r){
 if(!r||!games116.includes(r.game)||!r.code)return;
 if(r.game==='sgs'?!r.started:r.phase==='lobby'||!r.phase){clearActive116();return}
 const index=r.players?.findIndex(p=>p.id===r.me)??-1;
 if(index<0||r.players[index]?.bot||r.players[index]?.spectator||(chessNames[r.game]&&index>=2))return;
 const mark=key(r);
 if(recentActive116===mark)return;
 recentActive116=mark;
 try{
  sessionStorage.setItem(ACTIVE116,mark);
  let prev;try{prev=JSON.parse(localStorage.getItem(RECENT116)||'[]')}catch{prev=[]}
  if(!Array.isArray(prev))prev=[];
  const now=Date.now(),remaining=prev.filter(x=>x&&games116.includes(x.game)&&x.game!==r.game&&Number.isFinite(x.ts)&&x.ts>0);
  remaining.sort((a,b)=>b.ts-a.ts);
  const seen=new Set([r.game]);const next=[{game:r.game,ts:now},...remaining.filter(x=>{if(seen.has(x.game))return false;seen.add(x.game);return true})].slice(0,15);
  localStorage.setItem(RECENT116,JSON.stringify(next));ui?.recentChanged?.();
 }catch{}
}

window.betaReset112=()=>{clearActive116();room=null;ui?.home();queueMicrotask(display);refreshRooms()};
function connection112(){
 if(!ui)return;
 const kind=room&&(room.game==='sgs'?!room.started:room.phase==='lobby')?room.game:'lobby';
 ui.connection?.(window.pw112Connection(kind));
}
setInterval(connection112,500);
function invites(){return chatData.invites||[]}
window.pwInviteClock379=()=>chatData.serverNow;
window.pwModernNotice119=true;
let noticeData119=null,noticeLast119=0,noticeBusy119=false,noticeSeen119=null,noticeContext119=null;
let noticeDnd119=false;try{noticeDnd119=localStorage.getItem('party119.dnd')==='true'}catch{}
window.pwNoticeDnd119=()=>noticeDnd119;
window.pwSetNoticeDnd120=v=>noticeSetPref119('dnd',v);
function noticePrefs119(){return {sound:!!$('chatSound').checked,online:!!$('notify').checked,dnd:noticeDnd119,invites:pwInviteAllowed114()}}
function noticeUnlock119(){
 if(!window.AudioContext)return;
 try{if(!noticeContext119)noticeContext119=new AudioContext();if(noticeContext119.state==='suspended')noticeContext119.resume().catch(()=>{})}catch{}
}
document.addEventListener('pointerdown',noticeUnlock119,{passive:true});
document.addEventListener('keydown',noticeUnlock119,{passive:true});
function noticePlay119(){
 if(!noticeContext119||noticeContext119.state!=='running'||noticeDnd119||!$('chatSound').checked||document.visibilityState!=='visible'||!document.hasFocus())return;
 try{const t=noticeContext119.currentTime,g=noticeContext119.createGain();g.connect(noticeContext119.destination);g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.23);for(const [freq,start] of [[620,0],[820,.08]]){const o=noticeContext119.createOscillator();o.frequency.value=freq;o.connect(g);o.start(t+start);o.stop(t+.23)}}catch{}
}
function noticeSetPref119(k,value){
 if(typeof value!=='boolean')return;
 if(k==='dnd'){noticeDnd119=value;try{localStorage.setItem('party119.dnd',String(value))}catch{}}
 if(k==='sound'||k==='online'){const id=k==='sound'?'chatSound':'notify';$(id).checked=value;try{localStorage.setItem('party18.'+id,String(value))}catch{}if(k==='online')refreshRooms()}
 if(k==='invites')pwSetInviteAllowed114(value);
 ui?.noticePrefs(noticePrefs119());
}
window.pwNoticePrefs119Changed=()=>ui?.noticePrefs(noticePrefs119());
window.addEventListener('storage',e=>{
 if(e.key==='party119.dnd')noticeDnd119=e.newValue==='true';
 else if(e.key==='party18.chatSound')$('chatSound').checked=e.newValue==='true';
 else if(e.key==='party18.notify'){$('notify').checked=e.newValue==='true';refreshRooms()}
 else return;
 ui?.noticePrefs(noticePrefs119())
});
function viewingPeer119(){return !$('chatPanel').hidden&&$('chatScope').value==='private'?$('chatTarget').value:''}
window.noticeChatViewed119=()=>{
 const peer=viewingPeer119();if(!noticeBusy119&&peer&&noticeData119?.items.some(n=>n.kind==='private'&&!n.read&&n.actor===peer))noticeRequest119('notice_read_peer',{target:peer})
};
async function noticeRequest119(action='notice_list',extra={},force=false){
 const polling=action==='notice_list';
 if(!ui||frame.hidden)return '請於大廳或等待房查看通知';
 if(!$('name').value.trim()){ui.noticeUpdate(null,'請先設定暱稱');return '請先設定暱稱'}
 if(noticeBusy119){if(polling&&!force)return '';for(let i=0;i<40&&noticeBusy119;i++)await sleep(50);if(noticeBusy119)return '通知正在同步，請稍後再試'}
 noticeBusy119=true;
 try{
  const data=await PW112.post('/api',{action,visitor,...extra});
  if(!Array.isArray(data.items)||!Number.isInteger(data.unread))throw Error('通知資料回應不完整');
  if(data.suspended){ui?.noticeUpdate(null,'遊戲進行中暫停通知');return '遊戲進行中暫停通知'}
  const previous=noticeSeen119;
  noticeSeen119=new Set(data.items.map(n=>n.id));
  const fresh=previous?data.items.filter(n=>!n.read&&!previous.has(n.id)&&!(n.kind==='private'&&n.actor===viewingPeer119())&&(n.kind!=='friend_online'||$('notify').checked)):[];
  noticeData119=data;noticeLast119=Date.now();ui?.noticeUpdate(data,'');ui?.noticePrefs(noticePrefs119());
  if(fresh.length&&!noticeDnd119)noticePlay119();
  return ''
 }catch(e){if(polling||e.transport)ui?.noticeUpdate(null,e.transport?'通知連線中斷，等待同步':e.message||'通知暫時無法取得');return e.transport&&!polling?'操作結果待確認，請重新同步':e.message||'通知操作失敗'}
 finally{noticeBusy119=false;if(action!=='notice_read_peer')queueMicrotask(()=>window.noticeChatViewed119?.())}
}
function noticePoll119(){if(ui&&!frame.hidden&&latest[0]!==null&&Date.now()-noticeLast119>=3000)noticeRequest119()}
PW112.backgroundPoll(noticePoll119,3500,14000);
let friendBusy118=false,friendLast118=0,friendPollTimer118;
async function friendRequest118(action='social_list',target,force=false){
 const polling=action==='social_list';
 if(!ui||frame.hidden)return '請回到大廳或等待房';
 if(!$('name').value.trim()){ui.friendsUpdate(null,'請先設定暱稱');return '請先設定暱稱'}
 if(friendBusy118){
  if(polling&&!force)return '';
  for(let i=0;i<40&&friendBusy118;i++)await sleep(50);
  if(friendBusy118)return '好友資料正在同步，請稍後再試'
 }
 friendBusy118=true;
 try{
  const data=await PW112.post('/api',{action,visitor,target,includeRecent:!!ui.wantsRecent?.()});
  if(!Array.isArray(data.friends)||!Array.isArray(data.incoming)||!Array.isArray(data.outgoing))throw new Error('好友資料回應不完整');
  friendLast118=Date.now();ui?.friendsUpdate(data,'');return ''
 }catch(e){
  if(polling||e.transport){ui?.friendsUpdate(null,e.transport?'好友連線中斷，等待同步':e.message||'好友資料暫時無法取得')}
  return e.transport&&!polling?'操作結果待確認，請等待好友列表同步':e.message||'好友操作失敗'
 }finally{friendBusy118=false}
}
async function friendFind379(target){
 if(!ui||frame.hidden||!$('name').value.trim())throw Error('請先設定暱稱並回到大廳或等待房');
 return PW112.post('/api',{action:'social_find',visitor,target})
}
window.pwPrivacyChanged120=()=>{friendRequest118('social_list',undefined,true);refreshRooms()};
function friendPoll118(){if(ui&&!frame.hidden&&latest[0]!==null&&Date.now()-friendLast118>=4500)friendRequest118()}
friendPollTimer118=PW112.backgroundPoll(friendPoll118,5000,15000);
window.betaInbox=()=>ui?.inbox(invites());
window.betaCanInvite=()=>room?.phase==='lobby'&&!room.private&&room.players.length<Math.min(chessNames[room.game]?2:99,room.capacity||({avalon:10,undercover:12,soup:12}[room.game]||2));
let accepting114=false;
window.betaAccept=async m=>{
 if(accepting114)return false;
 if(session||sgsSession){window.pwInvalid('請先離開目前的房間');return false}
 const ident=m.inviteId||m.id,invite=invites().find(i=>i.id===ident&&i.direction==='in'&&i.status==='pending');
 if(!invite){window.pwInvalid('邀請已失效，請重新確認');return false}
 accepting114=true;
 try{
  if(!await chatAction('chat_invite_check',{inviteId:ident})){window.pwInvalid($('chatError').textContent||'邀請已失效');return false}
  const checked=invites().find(i=>i.id===ident&&i.direction==='in'&&i.status==='pending');
  if(!checked||!checked.roomId117||checked.roomId117!==invite.roomId117){window.pwInvalid('房間邀請已變更，請重新確認');return false}
  $('chatPanel').hidden=true;
  frame.contentWindow.openHall(checked.game);
  const ok=await enterLive(checked.game,String(checked.invite),'',undefined,undefined,undefined,{roomId117:checked.roomId117,joinMode117:'seat'});
  if(ok){queueMicrotask(chatPoll);noticePoll119();return true}
  return false;
 }finally{accepting114=false}
};
function chatOpen(scope,u){
 $('chatScope').value=scope;
 if(u){
  const sel=$('chatTarget');
  if(![...sel.options].some(o=>o.value===u.id))sel.add(new Option(u.name,u.id));
  sel.value=u.id
 }
 if($('chatPanel').hidden)toggleChat();else{drawChat();chatPoll()}
 $('chatText').focus();window.noticeChatViewed119?.()
}
let tideRows=[],tideReady=false,tideBusy=false,tideLast=0
async function refreshTide(force=false){
 if(tideBusy||document.hidden||(!force&&Date.now()-tideLast<5500))return; tideBusy=true;tideLast=Date.now();
 try{const r=await fetch("/party-world/tide/hub",{signal:AbortSignal.timeout(4500),cache:"no-cache"});const j=await r.json();if(!r.ok||!Array.isArray(j.tables))throw Error();tideRows=j.tables.map(x=>({game:"tide",code:x.id,name:x.host+" 的房間",host:x.host,private:false,count:x.count,capacity:x.size,seatCapacity:x.size,seatCount:x.count,phase:"lobby"}));tideReady=true}catch{tideRows=[];tideReady=false}finally{tideBusy=false;publish()}
}
let emberRows=[],emberReady=false,emberBusy=false,emberLast=0
async function refreshEmber(force=false){
 if(emberBusy||document.hidden||(!force&&Date.now()-emberLast<5500))return
 emberBusy=true;emberLast=Date.now()
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500)
 try{
  const r=await fetch('/ember-keep/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'directory'}),signal:controller.signal})
  const j=await r.json()
  if(!r.ok||!Array.isArray(j.list))throw Error()
  emberRows=j.list.map(x=>({game:'ember',code:String(x.code),name:'兇煞迴廊 · '+(x.individual?'個人賽':'雙隊輪控'),private:false,host:'兇煞房主',count:x.seats,capacity:x.capacity,seatCount:x.seats,seatCapacity:x.capacity,phase:x.started?'playing':'lobby',emberJoin:x.join,emberWatch:x.watch}))
  emberReady=true
 }catch{emberRows=[];emberReady=false}
 finally{clearTimeout(timer);emberBusy=false;publish()}
}
function publish(){
 const [list,ok,users]=latest;
 ui?.update(list===null?null:[...list,...emberRows,...tideRows],ok,$('name').value||'設定暱稱',users);connection112()
}
window.betaList=(...args)=>{latest=args;publish();refreshEmber();refreshTide();if(!document.hidden){friendPoll118();noticePoll119()}};
document.addEventListener("visibilitychange",()=>{ui?.performance125?.(frame.hidden||document.hidden);if(!document.hidden){connection112();friendPoll118();noticePoll119()}});
window.addEventListener("online",()=>{if(!document.hidden){connection112();friendPoll118();noticePoll119()}});
window.addEventListener('offline',connection112);
window.betaError=msg=>{if(!frame.hidden&&ui)ui.error(msg);else window.pwInvalid(msg)};
window.roomFeed14=(r,badge)=>{
 if(window.docked14&&room)ui?.chat(key(room),r,badge);window.pw18Feed?.(r)
};
function display(){
 const home=!$('entry').hidden&&!session&&!sgsSession;
 if(home&&room){clearActive116();$('chatPanel').hidden=true;$('chatText').value='';$('chatScope').value='global';$('chatLog').replaceChildren();room=null;ui?.home();refreshRooms()}
 const waiting=room&&(room.game==='sgs'?!room.started:room.phase==='lobby')&&!room.ranked;
 const docked=!!(ui&&waiting);
 if(docked!==!!window.docked14){
  window.docked14=docked;
  document.body.classList.toggle('docked14',docked);
  const opt=$('chatScope').querySelector('option[value="room"]');
  opt.hidden=opt.disabled=docked;
  if(docked){
   $('chatPanel').hidden=true;
   if($('chatScope').value==='room')$('chatScope').value='global';
   queueMicrotask(chatPoll)
  }
 }

 const renderRoom=home||room?.game==='volcano'||room?.game==='werewolf'?null:room;const modern18=window.pw18Sync?.(renderRoom);window.PWGame129?.sync(renderRoom,modern18);
 exit12.hidden=modern18||!(room&&room.game!=='sgs'&&room.phase==='end'&&session);
 frame.hidden=!(ui&&(home||waiting));$('entry').inert=!frame.hidden;ui?.performance125?.(frame.hidden||document.hidden);
 if(waiting)ui?.room(room);else{ui?.closeOptions();if(!home){ui?.closeFriends?.();ui?.closeNotices?.();$('peerCard120')?.close()}}connection112();
 if(!frame.hidden&&ui)window.reveal11?.();
 else if(room&&!waiting&&$('entry').hidden){
  const game=room.game==='sgs'&&$('sgsNative').querySelector('iframe');
  if(game&&!game.contentDocument?.URL.includes('/sgs/')){
   if(!game.dataset.bootHook){game.dataset.bootHook='1';game.addEventListener('load',()=>window.reveal11?.(),{once:true})}
  }else window.reveal11?.()
 }
}
window.betaState=r=>{
 recordRecent116(r);

 if(!room||key(room)!==key(r)||room.phase!==r.phase){
 $('chatPanel').hidden=true;$('chatText').value='';$('chatLog').replaceChildren();
 if(r.phase==='lobby')refreshRooms()
 }
 if(r.recovery_notice&&room?.recovery_notice!==r.recovery_notice)window.pw112Notice?.(r.recovery_notice);
 room=r;queueMicrotask(display)
};
new MutationObserver(display).observe($('entry'),{attributes:true,attributeFilter:['hidden']});

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(fn){
 if(pending)return;
 pending=true;
 try{for(let i=0;i<50&&(busy||sgsBusy);i++)await sleep(40);
 if(busy||sgsBusy)throw Error('正在同步，請稍後再試');
 return await fn()
 }catch(e){betaError(e.message);return false}finally{pending=false;display()}
}
function entryFresh375(k){return pw112Lobby.healthy()&&(k!=='sgs'||sgListKnown121())}
// Ember waits in the existing platform room dialog. Seat credentials remain
// in same-tab sessionStorage, never in postMessage or the URL.
let emberWait386=null;
const emberWaitKey386='ek-wait386';
function openEmberWait386(){
 if(emberWait386)return true;
 if(!ui?.emberWait386)return false;
 try{sessionStorage.setItem(emberWaitKey386,'1')}catch{return false}
 emberWait386=ui.emberWait386();
 return !!emberWait386;
}
function closeEmberWait386(message=''){
 try{sessionStorage.removeItem(emberWaitKey386)}catch{}
 emberWait386=null;ui?.emberEnd386?.(message);refreshEmber(true);
}
window.addEventListener('message',e=>{
 if(!emberWait386||e.origin!==location.origin||e.source!==emberWait386.contentWindow||e.data?.channel!=='pw-ember-wait386')return;
 const {type,message}=e.data;
 if(type==='ready')ui?.emberReady386?.();
 else if(type==='started'){
  try{sessionStorage.removeItem(emberWaitKey386)}catch{}
  location.assign('/ember-keep/');
 }else if(type==='left'||type==='error')closeEmberWait386(typeof message==='string'?message.slice(0,160):'');
});
let tideWait387=null;
const tideWaitKey387='tide-wait387';
function openTideWait387(path='/party-world/tide/?preview=1&pw-wait=1'){
 if(tideWait387)return true;
 if(!ui?.tideWait387)return false;
 try{sessionStorage.setItem(tideWaitKey387,'1')}catch{return false}
 tideWait387=ui.tideWait387(path);return !!tideWait387;
}
function closeTideWait387(message=''){
 try{sessionStorage.removeItem(tideWaitKey387)}catch{}
 tideWait387=null;ui?.tideEnd387?.(message);refreshTide(true);
}
window.addEventListener('message',e=>{
 if(!tideWait387||e.origin!==location.origin||e.source!==tideWait387.contentWindow||e.data?.channel!=='pw-tide-wait387')return;
 const {type,message}=e.data;
 if(type==='ready')ui?.tideReady387?.();
 else if(type==='started'){
  try{sessionStorage.removeItem(tideWaitKey387)}catch{}
  location.assign('/party-world/tide/?preview=1');
 }else if(type==='left'||type==='error')closeTideWait387(typeof message==='string'?message.slice(0,160):'');
});
let nwWait389=null;
const nwWaitKey389='nw-wait389';
function openNWWait389(){
 if(nwWait389)return true;
 if(!ui?.nwWait389||session||sgsSession||emberWait386||tideWait387)return false;
 try{sessionStorage.setItem(nwWaitKey389,'1')}catch{return false}
 nwWait389=ui.nwWait389();return !!nwWait389;
}
function launchNWWait389(){
 try{sessionStorage.removeItem(nwWaitKey389)}catch{}
 location.assign('/party-world/nightwatch/');
}
function closeNWWait389(message=''){
 try{sessionStorage.removeItem(nwWaitKey389)}catch{}
 nwWait389=null;ui?.nwEnd389?.(message);ui?.nwRefresh389?.();
}
window.addEventListener('message',e=>{
 if(!nwWait389||e.origin!==location.origin||e.source!==nwWait389.contentWindow||e.data?.channel!=='pw-nw-wait389')return;
 const {type,message}=e.data;
 if(type==='ready')ui?.nwReady389?.();
 else if(type==='started'){
  launchNWWait389();
 }else if(type==='left'||type==='error')closeNWWait389(typeof message==='string'?message.slice(0,160):'');
});
function enterLive(k,code,pw,name,priv,opt,guard117){
 if(emberWait386||tideWait387||nwWait389){ui?.error('請先離開目前房間');return false} if(['ember','tide'].includes(k)){
  if(session||sgsSession||pw112Entry||pending){ui?.error('請先離開目前房間');return false}
  if(!$('name').value.trim()){ui?.error('請先設定暱稱');openProfile();return false}
  if(pw){ui?.error('私人房使用六位房號，不使用密碼。');return false}
  if(k==='tide'){const n=$('name').value.trim();if(!/^[\p{L}\p{N}_]{1,5}$/u.test(n)){ui?.error('推倒堤基暱稱限 1–5 字，請先調整平台暱稱');return false}try{sessionStorage.setItem('tide:preview:profile',JSON.stringify({name:n,avatar:$('avatar').value,create:!code?{...opt,listed:!priv}:null,join:code||null,listing:!!guard117}))}catch{ui?.error('請允許分頁儲存');return false}const u=new URL('/party-world/tide/',location.origin);u.searchParams.set('preview','1');if(!code)u.searchParams.set('create','1');else u.searchParams.set(guard117?'table':'room',code);u.searchParams.set('pw-wait','1');return openTideWait387(u.pathname+u.search)}
  try{sessionStorage.setItem('ek-platform45','1');sessionStorage.setItem('ek-launch44',JSON.stringify({name:$('name').value,avatar:$('avatar').value,code,create:!code?{...opt,listed:!priv}:null,watch:guard117?.joinMode117==='spectate',publicOnly:!!guard117}))}catch{ui?.error('請允許分頁儲存');return false}
  return openEmberWait386()
 }


 const clickedStamp=pw112Lobby.stamp(),sgStamp=sgListTrack121.stamp();
 return run(async()=>{
 if(session||sgsSession)return;
 if(!pw112Lobby.current(clickedStamp)||k==='sgs'&&!sgListTrack121.current(sgStamp)||!entryFresh375(k)){ui.error('正在確認最新房間資料，請同步後重新按下加入或建立房間。');window.pw112Retry();return false}
 if(!$('name').value.trim()){ui.error('請先在個人中心設定暱稱，再試一次。');openProfile();if($('pcRenameBox').hidden)pwRenameToggle();return}
 chooseLobby(k,false);
 if(!code){
 $('roomName').value=name;$('privacy').value=priv?'private':'public';$('password').value=pw;
 if(k==='whitechapel'){$('pwWcCap').value=opt.capacity;$('pwWcMode').value=opt.mode;$('pwWcAssign').value=opt.assignment}
 else $('cgCap').value=opt.capacity;
 }
 try{return await enter(code?'join':'create',code,pw,opt?.capacity,guard117)}finally{$('password').value=''}
 })
}
const exit12=document.createElement('button');
exit12.textContent='返回新版大廳';exit12.hidden=true;
exit12.style.cssText='position:fixed;right:12px;top:12px;z-index:89999;background:#073450;color:#ffe49a;border:1px solid #f4c363;padding:10px;border-radius:12px';
document.body.append(exit12);
exit12.onclick=()=>{if(room?.phase==='end'&&session)run(()=>api('leave',{},true))};
frame.onload=()=>{
 if(!frame.contentDocument||typeof frame.contentWindow?.connectLobby!=='function'){window.loadError11?.();return}
 window.loadStage11?.(3,restoring?'正在同步房間資料…':'正在準備遊戲列表…');
 ui=frame.contentWindow.connectLobby({
 invites,inviteClock:window.pwInviteClock379,accept:window.betaAccept,noticeAction:noticeRequest119,noticeRefresh:()=>noticeRequest119('notice_list',{},true),noticeSetPref:noticeSetPref119,noticeUnlock:noticeUnlock119,friendAction:friendRequest118,friendFind:friendFind379,friendRefresh:()=>friendRequest118('social_list',undefined,true),canFriendInvite:()=>window.betaCanInvite(),inviteAllowed:()=>pwInviteAllowed114(),setInviteAllowed:pwSetInviteAllowed114,
 inviteDecision:async (id,action)=>await chatAction(action==='cancel'?'chat_invite_cancel':'chat_invite_decline',{inviteId:id})?'':$('chatError').textContent||'目前無法更新邀請',
 otherChat:()=>chatOpen('global'),
 postRoom:async(id,text)=>{
  if(!window.docked14||!room||key(room)!==id)return '房間已變更，訊息沒有送出';
  return await chatAction('chat_send',{scope:'room',target:'',text})?'':$('chatError').textContent||'訊息未送出，請稍後重試'
 },whisper:u=>chatOpen('private',u),
 ring:a=>PWAvatar377a.info(a).ring,
 invite:async u=>{
  if(!window.betaCanInvite())return '請確認房間仍有空位並開放加入';
  return await chatAction('chat_invite',{target:u.id,scope:'private'})?'':$('chatError').textContent||'邀請失敗，請稍後再試'
 },
 emberReady:()=>emberReady,tideReady:()=>tideReady,health:()=>window.pwHealth121?.(),peerCard:u=>window.pwPeerCard120?.(u),refresh:()=>{window.pw112Retry();refreshEmber(true);refreshTide(true)},settings:()=>{openProfile();pcTab("settings")},profile:openProfile,avatar:a=>avatarNode(a).querySelector('img')?.src,face:()=>$('avatar').value,
 rules:k=>{chooseLobby(k,false);openRules(false)},
 roomRules:()=>{if(room){currentRulesGame=room.game;openRules(true)}},
 practice:k=>{chooseLobby(k,false);$('tbPractice').click()},
 player:u=>{const matches=latest[0]?.filter(r=>String(r.code)===String(u.join)&&!r.private&&r.phase==='lobby'&&r.count<Math.min(chessNames[r.game]?2:99,r.capacity||12)&&(!u.game||r.game===u.game));if(matches?.length===1)enterLive(matches[0].game,String(u.join),'',undefined,undefined,undefined,{roomId117:matches[0].roomId117,joinMode117:'seat'});else window.pwInvalid('請從遊戲房列表加入')},
 entryStatus:()=>pw112Entry?'pending':session||sgsSession||emberWait386||tideWait387||nwWait389?'inRoom':'idle',roomListFresh:k=>k==='ember'?emberReady:k==='tide'?tideReady:entryFresh375(k),
 nwWait389:openNWWait389,nwExit389:closeNWWait389,nwLaunch389:launchNWWait389,create:(k,n,p,w,o)=>enterLive(k,'',w,n,p,o),join:(k,c,p,g)=>enterLive(k,c,p,undefined,undefined,undefined,g),

 act:(id,a,d)=>{
 const tr=room?.game==='sgs'?pw112Sgs:pw112Room,stamp=tr.stamp();
 return run(async()=>{
 if(!room||key(room)!==id||room.phase!=='lobby')return;
 if(!tr.current(stamp)||!tr.healthy()){ui?.error('房間正在重新同步，請確認後再操作。');window.pw112Retry(true);return}
 if(d?.actionContext123&&d.actionContext123!==room.actionContext123){window.pwInvalid('房間狀態已變更，請重新確認操作');return}
 const sg=room.game==='sgs',ch=!!chessNames[room.game],send=sg?sgsAct:api;
 if(a==='start'&&(sg||ch)&&!room.players.find(p=>p.id===room.me)?.ready){
 await send(sg?'ready':'ch_ready');
 if(!room||key(room)!==id||!tr.current(stamp)||!tr.healthy()||!room.players.find(p=>p.id===room.me)?.ready)return
 }
 const ok=await send(a,d);if(ok&&['save_setup','settings','room_settings','ch_settings'].includes(a))ui?.closeOptions()
 })}
 });
 if(room)recordRecent116(room);publish();display();refreshRooms();friendPoll118();ui.noticePrefs(noticePrefs119());noticePoll119();
 try{if(!session&&!sgsSession){
  if(sessionStorage.getItem(emberWaitKey386)==='1')openEmberWait386();
  else if(sessionStorage.getItem(tideWaitKey387)==='1')openTideWait387();
  else if(sessionStorage.getItem(nwWaitKey389)==='1')openNWWait389();
 }}catch{}
 const emberInvite=new URL(location.href);
 if(emberInvite.searchParams.has('emberJoin')){
  const code=emberInvite.searchParams.get('emberJoin');emberInvite.searchParams.delete('emberJoin');
  try{history.replaceState(history.state,'',emberInvite.href)}catch{}
  if(!/^\d{6}$/.test(code||''))window.pwInvalid('房號格式不正確');
  else if(session||sgsSession||pw112Entry||emberWait386||tideWait387||nwWait389)window.pw112Notice('請先離開目前的房間。');
  else ui.emberInvite386?.(code);
 }
 const tideInvite=new URL(location.href);
 if(tideInvite.searchParams.has('tideJoin')){
  const code=tideInvite.searchParams.get('tideJoin');tideInvite.searchParams.delete('tideJoin');
  try{history.replaceState(history.state,'',tideInvite.href)}catch{}
  if(!/^[a-f0-9]{6}$/i.test(code||''))window.pwInvalid('房號格式不正確');
  else if(session||sgsSession||pw112Entry||emberWait386||tideWait387||nwWait389)window.pw112Notice('請先離開目前的房間。');
  else ui.tideInvite387?.(code.toUpperCase());
 }
 const nwInvite=new URL(location.href);
 if(nwInvite.searchParams.has('nightJoin')){
  const code=nwInvite.searchParams.get('nightJoin');nwInvite.searchParams.delete('nightJoin');
  try{history.replaceState(history.state,'',nwInvite.href)}catch{}
  if(!/^\d{6}$/.test(code||''))window.pwInvalid('房號格式不正確');
  else if(session||sgsSession||pw112Entry||emberWait386||tideWait387||nwWait389)window.pw112Notice('請先離開目前的房間。');
  else ui.nwInvite389?.(code);
 }
 const share=window.PWShare128?.parse(location.href);
 if(share){
  const clean=new URL(location.href);for(const k of ['pwJoin','game','roomId'])clean.searchParams.delete(k);try{history.replaceState(history.state,'',clean.href)}catch{}
  if(share.invalid)window.pwInvalid('分享連結格式不正確。');
  else if(session||sgsSession||pw112Entry||emberWait386||tideWait387||nwWait389)window.pw112Notice('你已有房間或正在確認入房結果；請先返回大廳，再開啟分享連結。');
  else frame.contentWindow.pwOpenSharedRoom128?.(share);
 }
};
if(session&&!busy)api('state');
frame.src='/lobby.html?v=3.8.1-volcano-finala';
})();
