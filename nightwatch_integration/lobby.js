/* NightWatch adapter: native PARTY WORLD game catalogue, rooms and creation form. */
(()=>{
'use strict'
const key='nightwatch', label='無間警局', entry='/party-world/nightwatch/', seatKey='nw17:'+entry
keys.push(key);data.push({name:label,cat:'推理',art:'/pwmedia376/e43cbf8749532073d30009bb802c65f2c3ee7779d1f2436d911a521c59fcd50f.webp',desc:'6 人｜秘密陣營推理'});capacities.push(6);aliases116[key]='nightwatch 無間 變節 探長 主謀';ranges7[key]=[1,6,6]
$('pickGame').add(new Option(label,key));$('roomGame115').add(new Option(label,key))
const baseChess=chess117;chess117=r=>r.game!==key&&baseChess(r)
const oldConfig=configure7
const extra=document.createElement('div');extra.id='nwNativeConfig';extra.hidden=true
extra.innerHTML='<label>AI 候補<select id="nwAuto"><option value="yes">空位由 AI 補上</option><option value="no">等真人到齊</option></select></label><label>AI 難度<select id="nwRank"><option value="0">簡單</option><option value="1" selected>普通</option><option value="2">困難</option></select></label><label>行動時間<select id="nwTurn"><option>30</option><option>45</option><option selected>60</option><option>90</option><option>120</option></select></label><label>回應時間<select id="nwReply"><option>10</option><option>15</option><option selected>20</option><option>30</option></select></label><label>特殊能力<select id="nwSpecial"><option value="yes">啟用刀與炸彈</option><option value="no">普通局</option></select></label>'
$('config7').append(extra)
configure7=function(){oldConfig();const is=$('pickGame').value===key;extra.hidden=!is;if(is){$('capLabel').hidden=false;$('extras7').hidden=true}}
let nativeRows=null, nwRows=[],fresh=0,busy=false,platformAPI=null
async function post(body){
 const res=await fetch(entry+'api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 const s=await res.json();if(!res.ok||s?.error)throw Error(s?.error||'無間警局連線失敗');return s
}

/* Native PARTY WORLD waiting room, isolated to Night Watch. */
const legacyNWWait=nwWait389,legacyNWEnd=nwEnd389
let nwSnapshot=null,nwWrap=null,nwBody=null,nwChatBox=null,nwChatInput=null,nwChatSend=null,nwChatRows=[],nwChannel='',nwCursor=0,nwWaitTimer=0,nwWaitPoll=null,nwActionBusy=false,nwEpoch=0,nwWaitSig='',nwDraft=null,nwDraftSig=''
const nwRankNames=['簡單','普通','困難']
const nwCss=document.createElement('style');nwCss.textContent=`
#nwWait389.nwNativeWait{padding:10px;display:grid;gap:12px;min-width:0}
#nwWait389.nwNativeWait h3{margin:0;color:#ffe5a4;font-size:16px}
#nwWait389 .nwNativeBody{display:grid;gap:12px;min-width:0}
#nwWait389 .nwNativeRoster{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
#nwWait389 .nwNativeSeat{display:flex;flex-wrap:wrap;align-items:center;align-content:center;gap:6px;min-width:0;min-height:76px;padding:9px;box-sizing:border-box;border:1px solid #3d869a;border-radius:11px;background:#0a3956;overflow-wrap:anywhere}
#nwWait389 .nwNativeSeat strong{flex:1;min-width:0;font-size:14px;color:#fff4d3}
#nwWait389 .nwNativeSeat .face7,#nwWait389 .nwNativeBot{width:32px;height:32px;flex:none}
#nwWait389 .nwNativeBot{display:grid;place-items:center;font-size:24px}
#nwWait389 .nwNativeLabel{width:100%;font-size:12px;color:#78efcc}
#nwWait389 .nwNativeSeat[data-seat-state="ready"]{background:#0b464c;border-color:#4cba9a}
#nwWait389 .nwNativeSeat[data-seat-state="waiting"]{border-color:#c58e64}
#nwWait389 .nwNativeSeat[data-seat-state="waiting"] .nwNativeLabel{color:#ffbb94}
#nwWait389 .nwNativeSeat[data-seat-state="offline"]{background:#233847;border-color:#7c8794}
#nwWait389 .nwNativeSeat[data-seat-state="offline"] .nwNativeLabel{color:#b6c6d3}
#nwWait389 .nwNativeSeat[data-seat-self="true"]{box-shadow:inset 0 0 0 1px #e9c66a}
#nwWait389 .nwNativeEmpty{justify-content:center;border:1px dashed #4d8099;color:#a8cbdd;background:#072b44;text-align:center;font-size:14px}
#nwWait389 .nwNativeEmpty small{width:100%;font-size:12px;color:#a8cbdd}
#hall #nwWait389 .nwNativeTransfer{margin:0;padding:4px 8px;min-height:0;font-size:12px}
#nwWait389 .nwNativeConfig{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:9px}
#nwWait389 .nwNativeConfig select{display:block;width:100%;margin-top:4px}
#nwWait389 .tools{display:flex;flex-wrap:wrap;gap:7px}
#nwWait389 .nwNativeSummary{font-size:13px;color:#d5e7ee;line-height:1.5;overflow-wrap:anywhere;margin:0}
#nwWait389 details{border:1px solid #3d869a;border-radius:10px;padding:9px;min-width:0}
#nwWait389 details summary{cursor:pointer;color:#ffe5a4;font-weight:700}
#nwWait389 .nwNativeHistory{display:grid;gap:5px;font-size:13px;max-height:180px;overflow:auto}
#nwWait389 .nwNativeMsg{border-bottom:1px solid #39728c55;padding:5px;overflow-wrap:anywhere}
#nwWait389 .nwNativeChatForm{display:flex;gap:7px;margin-top:7px}
#nwWait389 .nwNativeChatForm input{min-width:0;flex:1}
#nwWait389 .nwNativeChatForm button{width:auto;flex:none}
@media(max-width:560px){#nwWait389 .nwNativeRoster{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}#nwWait389 .nwNativeSeat{padding:7px;min-height:68px}#nwWait389 .nwNativeConfig{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;document.head.append(nwCss)
function nwSeatRead(){try{return JSON.parse(sessionStorage.getItem(seatKey)||'null')}catch{return null}}
function nwIsState(s){return !!(s&&typeof s.code==='string'&&typeof s.token==='string'&&Array.isArray(s.list)&&s.config&&Number.isInteger(s.i)&&Number.isInteger(s.v))}
function nwRemember(s){sessionStorage.setItem(seatKey,JSON.stringify({code:s.code,token:s.token,remember:true}));sessionStorage.setItem('nw-platform21','1');sessionStorage.setItem('nw-unified389','1')}
function nwClearSeat(){
 const prior=nwSeatRead();for(const k of [seatKey,'nw-platform21','nw-launch21','nw-unified389','nw-wait389','nwProfile19:'+entry])sessionStorage.removeItem(k)
 try{const k='nightwatch-seat17:'+entry,old=JSON.parse(localStorage.getItem(k)||'null');if(old?.token===prior?.token)localStorage.removeItem(k)}catch{}
}
function nwStop(){clearTimeout(nwWaitTimer);nwEpoch++;nwWrap=nwBody=nwChatBox=nwChatInput=nwChatSend=null;nwSnapshot=null;nwWaitPoll=null;nwActionBusy=false;nwWaitSig='';nwDraft=null;nwDraftSig='';nwChatRows=[];nwChannel='';nwCursor=0}
nwEnd389=function(message){nwStop();legacyNWEnd(message)}
function nwEnd(message){
 nwClearSeat();if(platformAPI?.nwExit389)platformAPI.nwExit389(message);else nwEnd389(message)
}
function nwLaunch(){
 clearTimeout(nwWaitTimer);nwEpoch++;nwWrap=null
 // The game page already returns to the platform waiting room on "again".
 sessionStorage.setItem('nw-unified389','1');sessionStorage.removeItem('nw-wait389')
 if(platformAPI?.nwLaunch389)platformAPI.nwLaunch389();else window.top.location.assign(entry)
}
function nwButton(parent,label,handler,disabled=false,cls=''){
 const b=node('button',label,cls);b.type='button';b.disabled=disabled;b.onclick=handler;parent.append(b);return b
}
function nwSelect(parent,label,key,items){
 const labelEl=node('label',label),sel=document.createElement('select')
 for(const [v,t] of items)sel.add(new Option(t,JSON.stringify(v)))
 sel.value=JSON.stringify(nwDraft[key]);sel.onchange=()=>{nwDraft[key]=JSON.parse(sel.value);nwCheckDraft()}
 labelEl.append(sel);parent.append(labelEl)
}
function nwCheckDraft(){
 const b=$('nwApplyNative'),label=$('nwDraftSummary');if(!b||!label||!nwSnapshot||!nwDraft)return
 const n=nwSnapshot.list.length,c=nwDraft
 b.disabled=c.cap<n||JSON.stringify(c)===JSON.stringify(nwSnapshot.config)
 label.textContent=c.cap<n?'真人上限不可低於已入房人數':('固定 '+(6-c.cap)+' 席 AI · '+(c.auto?'未滿的真人席位亦可由 AI 補上':'須等真人席位到齊')+'；套用後其他玩家需要重新準備')
}
async function nwCopy(text,ok){
 try{await navigator.clipboard.writeText(text);info(ok)}catch{info(text)}
}
function nwReceiveChat(chat){
 if(!chat||typeof chat.id!=='string'||!Array.isArray(chat.items))return
 if(chat.id!==nwChannel){nwChannel=chat.id;nwCursor=0;nwChatRows=[]}
 nwChatRows.push(...chat.items.filter(m=>m.n>nwCursor));nwChatRows=nwChatRows.slice(-60);nwCursor=chat.seq
 if(!nwChatBox)return
 nwChatBox.replaceChildren();for(const m of nwChatRows){const row=node('div','','nwNativeMsg');row.append(node('strong',m.name+'：'),node('span',m.text));nwChatBox.append(row)}
 nwChatBox.scrollTop=nwChatBox.scrollHeight
}
function nwPaint(){
 if(!nwBody||!nwSnapshot||nwSnapshot.game)return
 const s=nwSnapshot,c=s.config,n=s.list.length,me=s.list[s.i],ready=s.list.filter(p=>p.ready&&!p.away).length
 $('hallTitle').textContent='無間警局 · 等待玩家';$('hallInfo').textContent=(s.title||'房間')+' · 房號 #'+s.code+' · '+(s.public?'公開房間':'私人房間')
 const sig=JSON.stringify([s.title,s.public,s.passwordProtected,s.platformRoom,s.list,s.i,s.owner,s.host,s.config,s.series,s.failed])
 if(sig===nwWaitSig)return
 nwWaitSig=sig;const statsOpen=$('nwStatsNative')?.open||false;nwBody.replaceChildren()
 nwBody.append(node('h3','真人 '+n+' / '+c.cap+' 人 · '+ready+' 人已準備'))
 const roster=node('div','','nwNativeRoster');nwBody.append(roster)
 for(let j=0;j<6;j++){
  const p=s.list[j],fixed=j>=c.cap,tile=node('div','','nwNativeSeat')
  if(!p&&!fixed){tile.classList.add('nwNativeEmpty');tile.append(node('strong','等待加入'),node('small',c.auto?'AI 候補':'等真人'));roster.append(tile);continue}
  const status=!p||p.bot?'ready':p.away?'offline':p.ready?'ready':'waiting'
  tile.dataset.seatState=status;tile.dataset.seatSelf=String(j===s.i&&!!p)
  tile.append(!p||p.bot?node('span','🤖','nwNativeBot'):avatar7(p),node('strong',p?(j===s.owner?'♛ ':'')+p.name+(j===s.i?'（你）':''):'電腦玩家'))
  tile.append(node('small',!p?'固定 AI':p.bot?'✓ 電腦已準備':p.away?'暫時離線':j===s.owner?'✓ 房主':p.ready?'✓ 已準備':'尚未準備','nwNativeLabel'))
  if(s.host&&p&&j!==s.i&&!p.bot&&!p.away)nwButton(tile,'交接房主',()=>{if(confirm('將房主交接給 '+p.name+'？'))void nwAct('handover',{j},s.v)},false,'nwNativeTransfer')
  roster.append(tile)
 }
 const tools=node('div','','tools');nwBody.append(tools)
 nwButton(tools,'複製房號',()=>nwCopy(s.code,'已複製房號'))
 nwButton(tools,'邀請好友',()=>{const u=new URL('/',location.origin);u.searchParams.set('nightJoin',s.code);nwCopy(u.href,'已複製邀請連結')})
 if(s.host)nwButton(tools,s.public?'改為私人':'改為公開',()=>{const next=!s.public;let password='';if(!next&&s.platformRoom&&!s.passwordProtected){password=prompt('請設定私人房密碼','');if(!password)return}void nwAct('visibility',{public:next,password},s.v)})
 if(!s.host)nwButton(tools,me?.ready?'取消準備':'準備',()=>nwAct('ready',{},s.v),!me||me.away,'gold')
 nwBody.append(node('p',(c.special?'刀與炸彈':'普通局')+' · '+nwRankNames[c.rank]+' AI · 行動 '+c.turn+' 秒 · 回應 '+c.reply+' 秒','nwNativeSummary'))
 if(s.host){
  const spec=JSON.stringify(c);if(!nwDraft||nwDraftSig!==spec){nwDraft={...c};nwDraftSig=spec}
  nwBody.append(node('h3','房主設定'));const config=node('div','','nwNativeConfig');nwBody.append(config)
  nwSelect(config,'真人上限','cap',Array.from({length:6},(_,i)=>[i+1,i+1+' 人']))
  nwSelect(config,'空位處理','auto',[[true,'AI 補位'],[false,'等真人到齊']])
  nwSelect(config,'遊戲模式','special',[[true,'刀與炸彈'],[false,'普通局']])
  nwSelect(config,'AI 難度','rank',nwRankNames.map((t,i)=>[i,t]))
  nwSelect(config,'行動時間','turn',[30,45,60,90,120].map(v=>[v,v+' 秒']))
  nwSelect(config,'回應時間','reply',[10,15,20,30].map(v=>[v,v+' 秒']))
  const summary=node('p','','nwNativeSummary');summary.id='nwDraftSummary';nwBody.append(summary)
  const apply=nwButton(nwBody,'套用房主設定',()=>nwAct('config',{config:{...nwDraft}},s.v));apply.id='nwApplyNative';nwCheckDraft()
 }else{nwDraft=null;nwDraftSig=''}
 const stats=document.createElement('details');stats.id='nwStatsNative';stats.open=statsOpen;stats.append(node('summary','房間戰績 · '+(s.series?.played||0)+' 局'))
 if(s.series?.rows?.length){const box=node('div','','nwNativeHistory');for(const p of s.series.rows)box.append(node('p',p.rank+'. '+p.name+' · '+p.points+' 分 · '+p.win+' 勝 '+p.loss+' 敗 '+p.draw+' 平'+(p.active?'':' · 已離房')));stats.append(box)}
 else stats.append(node('p','尚未完成對局','nwNativeSummary'))
 if(s.series?.history?.length){const box=node('div','','nwNativeHistory');for(const x of s.series.history)box.append(node('p','第 '+x.n+' 局 · '+x.title+' · '+x.rounds+' 輪'));stats.append(box)}
 nwBody.append(stats)
 const footer=node('div','','tools');nwBody.append(footer)
 const allReady=s.list.every(p=>p.ready&&!p.away),canStart=allReady&&(c.auto||n===c.cap)
 if(s.host)nwButton(footer,'開始遊戲 · '+n+' 真人＋'+(6-n)+' AI',()=>nwAct('start',{},s.v),!canStart,'gold')
 nwButton(footer,'離開房間',()=>{if(confirm('確定離開無間警局房間？'))void nwAct('leave',{},s.v)})
 const message=s.failed?'存檔暫時失敗，請注意連線。':s.list.some(p=>p.away)?'有玩家暫時離線，等待重新連線。':!c.auto&&n<c.cap?'還需 '+(c.cap-n)+' 位真人加入':allReady?'全員就緒':'等待其他玩家準備'
 nwBody.append(node('p',message,'nwNativeSummary'))
}
function nwApplySnapshot(s){
 if(!s)return
 if(s.onlyChat){nwReceiveChat(s.chat);return}
 if(!nwIsState(s))throw Error('尚未取得完整房間資料')
 const previous=nwSnapshot;nwSnapshot=s;nwRemember(s)
 if(previous?.code!==s.code){nwWaitSig='';nwDraft=null;nwDraftSig=''}
 if(s.game){nwLaunch();return}
 nwPaint();nwReceiveChat(s.chat)
}
function nwSchedule(){
 clearTimeout(nwWaitTimer);if(nwWrap)nwWaitTimer=setTimeout(nwSync,document.hidden?5000:1700)
}
async function nwSync(){
 if(!nwWrap||nwWaitPoll||nwActionBusy)return
 const seat=nwSeatRead();if(!seat?.code||!seat.token){nwEnd('尚未取得房間座位，請重新加入。');return}
 const epoch=nwEpoch,request=post({a:'poll',code:seat.code,token:seat.token,v:nwSnapshot?.v,channel:nwChannel,cursor:nwCursor})
 nwWaitPoll=request
 try{const s=await request;if(epoch!==nwEpoch||!nwWrap)return;nwApplySnapshot(s);if($('nwLoadingNative'))$('nwLoadingNative').hidden=true;if(!nwActionBusy)info('')}
 catch(e){if(epoch!==nwEpoch||!nwWrap)return;if(e.message==='連線已失效'){nwEnd('原房間已不存在，請重新加入。');return}info('房間連線中斷，正在重新確認：'+(e.message||''))}
 finally{if(nwWaitPoll===request)nwWaitPoll=null;if(epoch===nwEpoch)nwSchedule()}
}
async function nwAct(a,data={},expectedVersion=nwSnapshot?.v){
 if(!nwWrap||!nwSnapshot||nwActionBusy)return false
 const epoch=nwEpoch,code=nwSnapshot.code;nwActionBusy=true;clearTimeout(nwWaitTimer);nwWrap.setAttribute('inert','')
 try{
  if(nwWaitPoll){try{await nwWaitPoll}catch{}}
  if(epoch!==nwEpoch||!nwWrap||nwSnapshot?.code!==code)return false
  if(!['leave','chat'].includes(a)&&expectedVersion!==nwSnapshot.v){info('房間狀態已更新，請重新確認操作。');return false}
  const seat=nwSeatRead();if(!seat?.token)throw Error('連線已失效')
  const s=await post({a,code,token:seat.token,v:nwSnapshot.v,channel:nwChannel,cursor:nwCursor,...data})
  if(epoch!==nwEpoch||!nwWrap)return false
  if(s?.left){nwEnd('已離開房間。');return true}
  nwApplySnapshot(s);info('');return true
 }catch(e){if(epoch===nwEpoch&&nwWrap){if(e.message==='連線已失效')nwEnd('原房間已不存在，請重新加入。');else info(e.message||'操作結果未確認，請等待同步。')}return false}
 finally{if(epoch===nwEpoch){nwActionBusy=false;nwWrap?.removeAttribute('inert');nwSchedule()}}
}
nwWait389=function(){
 // Fresh adapter with an older cached parent still uses the original iframe safely.
 if(!platformAPI?.nwExit389||!platformAPI?.nwLaunch389)return legacyNWWait()
 if(nwWrap)return nwWrap
 finishCreate371(false);joinBusy117=false;selected=key;switchMode('waiting')
 for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=false
 $('returnList').hidden=true;$('dismiss').hidden=true;$('hallArt').hidden=true
 for(const id of ['roomInviteCenter114','roomFriends118','roomNotice119','roomBulletin122'])$(id).hidden=true
 $('hallTitle').textContent='無間警局 · 等待玩家';$('hallInfo').textContent='正在確認房間座位'
 nwWrap=node('section','','nwNativeWait');nwWrap.id='nwWait389';nwWrap.setAttribute('aria-label','無間警局等待房間')
 const loading=node('p','正在連接房間，請稍候…');loading.id='nwLoadingNative';loading.setAttribute('role','status');nwWrap.append(loading)
 nwBody=node('div','','nwNativeBody');nwWrap.append(nwBody)
 const chat=document.createElement('details');chat.append(node('summary','房間聊天'));nwChatBox=node('div','','nwNativeHistory');chat.append(nwChatBox)
 const form=node('form','','nwNativeChatForm');nwChatInput=document.createElement('input');nwChatInput.maxLength=120;nwChatInput.placeholder='輸入訊息';nwChatInput.setAttribute('aria-label','房間聊天訊息');form.append(nwChatInput)
 nwChatSend=node('button','送出');nwChatSend.type='submit';form.append(nwChatSend)
 form.onsubmit=async e=>{e.preventDefault();const text=nwChatInput?.value.trim();if(!text||!nwChannel)return;if(await nwAct('chat',{text})&&nwChatInput)nwChatInput.value=''}
 chat.append(form);nwWrap.append(chat);$('inside7').after(nwWrap);if(!hall.open)hall.showModal()
 const wrap=nwWrap
 // Defer until the parent has registered this waiting-room handle.
 queueMicrotask(()=>{if(!nwWrap||nwWrap!==wrap)return;try{if(nwSnapshot){nwApplySnapshot(nwSnapshot);loading.hidden=true}}catch(e){info(e.message)}if(nwWrap)void nwSync()})
 return wrap
}

function merge(list){return list===null?null:[...list.filter(r=>r.game!==key),...nwRows]}
async function poll(){
 if(busy||document.hidden)return;busy=true
 try{const s=await post({a:'platformRooms'});if(!Array.isArray(s.rooms))throw Error();nwRows=s.rooms;fresh=Date.now()}
 catch{fresh=0;nwRows=[]}
 finally{busy=false;rows=merge(nativeRows);side();if(hall.open&&!action){roomListSig115='';listRooms()}}
}
const origStats=roomStats116;roomStats116=k=>k===key&&!fresh?null:origStats(k)
const origConnect=window.connectLobby
window.connectLobby=api=>{
 platformAPI=api
 const oldFresh=api.roomListFresh?.bind(api), oldRefresh=api.refresh?.bind(api)
 api.roomListFresh=k=>k===key?fresh>0&&Date.now()-fresh<15000:oldFresh?oldFresh(k):true
 api.refresh=(...a)=>{poll();return oldRefresh?.(...a)}
 const result=origConnect(api),update=result.update;result.nwRefresh389=poll
 result.update=(list,...rest)=>{nativeRows=list;return update(merge(list),...rest)}
 document.querySelector('.left footer').textContent='V3.8.1 Alpha 2 · 整合測試'
 return result
}
function profile(){
 if(!platformAPI||platformAPI.entryStatus?.()!=='idle')throw Error('請先離開目前平台房間。')
 const name=parent.document.getElementById('name')?.value?.trim()||'',avatar=platformAPI.face?.()||'pw0f0'
 if(!/^[\p{L}\p{N}_ -]{1,20}$/u.test(name))throw Error('請先設定有效暱稱（1–20 字）。')
 if(!/^pw([0-9]|[1-5][0-9])f[0-7]$/.test(avatar))throw Error('請先設定平台頭像。')
 return {name,avatar}
}
function go(p,seat){
 if(!nwIsState(seat))throw Error('尚未取得完整房間資料。');
 nwSnapshot=seat;
 sessionStorage.setItem(seatKey,JSON.stringify({code:seat.code,token:seat.token,remember:true}))
 sessionStorage.setItem('nw-platform21','1');sessionStorage.setItem('nw-launch21',JSON.stringify(p))
 if(!platformAPI?.nwWait389?.())throw Error('座位已保留，請重新整理大廳後再試。')
}
async function enter(body){
 const p=profile()
 const old=JSON.parse(sessionStorage.getItem(seatKey)||'null')
 if(old?.token){
   let existing
   try{existing=await post({a:'poll',code:old.code,token:old.token})}catch(e){if(e.message!=='連線已失效')throw e}
   if(existing?.token){go(p,existing);return}
   sessionStorage.removeItem(seatKey)
 }
 // Verify session storage before making a room.
 sessionStorage.setItem('nw-platform21','1')
 const seat=await post({...body,...p});if(!seat?.token||!seat?.code)throw Error('尚未取得房間座位。')
 go(p,seat)
}
const origCreate=submitCreate371
submitCreate371=async function(k,name,priv,pw,opts){
 if(k!==key)return origCreate(k,name,priv,pw,opts)
 if(joinBusy117)return
 const config={cap:opts.capacity,auto:$('nwAuto').value==='yes',rank:Number($('nwRank').value),turn:Number($('nwTurn').value),reply:Number($('nwReply').value),special:$('nwSpecial').value==='yes'}
 lockCreate371('sending')
 try{await enter({a:'create',title:name,public:!priv,password:priv?pw:'',config,platform:true})}
 catch(e){finishCreate371();info(e.message||'建立房間失敗')}
}
const origRequest=request
request=async function(k,code,password,name,guard){
 if(k!==key)return origRequest(k,code,password,name,guard)
 if(joinBusy117)return
 joinBusy117=true;for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=true
 info('正在加入房間…')
 try{await enter({a:'join',code,password,roomId:guard?.roomId117,publicOnly:!!guard&&!password});for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=false}
 catch(e){info(e.message||'加入房間失敗');joinBusy117=false;for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=false;poll()}
}
for(const b of $('filters').querySelectorAll('[data-view]')){const n=b.dataset.view;if(n==='全部'||n==='推理')b.textContent=n+' '+(n==='全部'?data.length:data.filter(x=>x.cat===n).length)}
fav=readFavorites116();recent=readRecent116()
try{if(localStorage.getItem('pw:nightwatch:favorite')==='1'&&!fav.includes(key))fav.push(key);if(localStorage.getItem('pw:nightwatch:recent')==='1'&&!recent.some(r=>r.game===key))recent.unshift({game:key,ts:Date.now()})}catch{}
$('recentClearYes116').addEventListener('click',()=>{try{localStorage.removeItem('pw:nightwatch:recent')}catch{}})
librarySignature116='';render();poll()
let timer=setInterval(poll,5000);window.addEventListener('pagehide',()=>clearInterval(timer));window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);poll();timer=setInterval(poll,5000)}})
})();
