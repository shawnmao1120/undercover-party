'use strict';
(() => {
 const $=id=>document.getElementById(id), panel=$('netPanel'), content=$('netContent'), msg=$('netMessage');
 const gameBase=globalThis.location?.pathname?.startsWith('/space-wolves-remake-beta1/')?'/space-wolves-remake-beta1':''; // isolated mount
 const KEY='spaceWolfRoom-remake-beta1',NAME_KEY='spaceWolfName-remake-beta1',PENDING_KEY='spaceWolfPendingEntry-remake-beta1',ACTION_KEY='spaceWolfPendingAction-remake-beta1',DRAFT_KEY='spaceWolfMeetingDraft-remake-beta1';
 const requestIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const inviteCode=hash=>/^#room=([A-HJ-NP-Z2-9]{6})$/i.test(hash||'')?hash.slice(6).toUpperCase():'';
 let invitedRoom=inviteCode(globalThis.location?.hash);
 function clearInvite(){invitedRoom='';if(inviteCode(globalThis.location?.hash))try{globalThis.history?.replaceState(null,'',globalThis.location.pathname+globalThis.location.search)}catch{}}
 let versionCheckedAt=0;
 const pace=new RemakeConnection.ConnectionPace(),clock=new RemakeConnection.ServerClock(),timing=new WeakMap();let corrections=0;
 let syncRequests=0,pendingEnter=null,pendingAction=null,accessRequired=false,recoveredActions=0,resumePending=false,resumeSerial=0,pageFrozen=false,syncController=null,offline=globalThis.navigator?.onLine===false,pollAt=0,lastPollStarted=0,pendingBatch=[],failedRequests=0,recoveries=0,hadOutage=false;
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let characterOpen=false,characterRoom='',chatComposing=false,chatIMEUntil=0,roomViewIdentity='',session=null,state=null,connected=false,busy=false,pollTimer=0,inFlight=null,ping=0,failures=0,trail=[],seq=0,renderKey='',shown=false,restore=false,remote=new Map(),generation=0,bodyMap=new Map(),revealing=false,roleTimer=0,meetingId=null,lastRoleHUD="",lastTick=0,lastEmergencyKey="",openRepairId=null,openRepairNode=null,meetingKey="",chatKey="",selectedVote=null,resultKey="",monitorOpen=false,monitorKey="",seenBodies=new Set();
 function storageGet(key){try{return sessionStorage.getItem(key)}catch{return null}}
 function storageSet(key,v){try{v===null?sessionStorage.removeItem(key):sessionStorage.setItem(key,v)}catch{}}
 // Only the current tab, room, round and meeting may recover an unsent draft.
 function draftFor(room,meeting){
  try{const d=JSON.parse(storageGet(DRAFT_KEY)||'null');if(d&&d.code===room.code&&d.epoch===room.epoch&&d.meetingId===meeting.id&&typeof d.text==='string'&&d.text.length<=160)return d.text}catch{}
  storageSet(DRAFT_KEY,null);return null
 }
 function saveDraft(){
  const r=state?.room,m=r?.meeting;if(!m||m.id!==meetingId||!state.me.alive||m.stage==='result')return;
  const text=$('chatInput').value.slice(0,160);
  storageSet(DRAFT_KEY,text?JSON.stringify({code:r.code,epoch:r.epoch,meetingId:m.id,text}):null)
 }
 function clearSentDraft(room,meeting,text){
  const d=draftFor(room,meeting);if(d!==null&&d.trim()===text)storageSet(DRAFT_KEY,null);
  if(meetingId===meeting.id&&$('chatInput').value.trim()===text)$('chatInput').value='';
 }
 function rememberAction(value){pendingAction=value;storageSet(ACTION_KEY,value?JSON.stringify(value):null)}
 function prepareAction(action,data,epoch){
  if(!['chat','addBot','fillBots'].includes(action))return null;
  const payload=action==='chat'?{meetingId:data.meetingId,text:data.text}:{};
  if(pendingAction?.action===action&&pendingAction.epoch===epoch&&pendingAction.code===session.code&&JSON.stringify(pendingAction.data)===JSON.stringify(payload))return pendingAction;
  const id=globalThis.crypto?.randomUUID?.();if(!id)return null;
  const op={id,action,data:payload,epoch,code:session.code};rememberAction(op);return op
 }
 function reconcileAction(s){
  const op=pendingAction;if(!op)return;
  if(s.room.code!==op.code||s.room.epoch!==op.epoch){rememberAction(null);return}
  if(s.confirmedRequest===op.id){
   if(op.action==='chat'&&s.room.meeting?.id===op.data.meetingId)clearSentDraft(s.room,s.room.meeting,op.data.text);
   recoveredActions++;rememberAction(null);return op.action==='chat'?'已確認先前訊息送出':op.action==='fillBots'?'已確認先前補滿電腦操作':'已確認先前 AI 加入操作';
  }else if(op.action==='chat'&&(!s.room.meeting||s.room.meeting.id!==op.data.meetingId||s.room.meeting.stage==='result'))rememberAction(null);
 }
 // Validate a response before replacing the last authoritative room or seat.
 function invalidResponse(){const e=new Error('伺服器回應不完整，請重新同步');e.key='invalid_response';e.status=200;return e}
 const validCode=v=>typeof v==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(v);
 const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const point=v=>record(v)&&Number.isFinite(v.x)&&Number.isFinite(v.y);
 const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
 const person=v=>record(v)&&safeId(v.id)&&typeof v.name==='string'&&typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color);
 const count=v=>Number.isSafeInteger(v)&&v>=0;
 const validProgress=v=>record(v)&&count(v.done)&&count(v.total)&&v.done<=v.total;
 const signal=v=>record(v)&&safeId(v.senderId)&&typeof v.name==='string'&&Object.hasOwn(QUICK_SIGNALS,v.kind)&&Number.isFinite(v.at);
 const monitorSignal=v=>record(v)&&typeof v.name==='string'&&typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color)&&Number.isFinite(v.u)&&Number.isFinite(v.v);
 function validSnapshot(s,action,data,token){
  if(!record(s)||s.ok!==true)return false;
  if(action!=='leave'&&s.mapVersion!=='remake-beta1')return false;
  if(action==='leave')return s.left===true;
  const r=s.room,m=s.me,entry=action==='create'||action==='join';
  if(!record(r)||!record(m)||!validCode(r.code)||!Number.isSafeInteger(r.epoch)||r.epoch<0||!['lobby','playing','finished'].includes(r.phase)||!Number.isFinite(s.serverNow)||!Number.isInteger(r.capacity)||r.capacity<2||r.capacity>15||!record(r.settings)||!record(r.rules))return false;
  if(!person(m)||!point(m)||!Number.isSafeInteger(m.seq)||m.seq<0||!Number.isSafeInteger(m.tasks)||!Number.isSafeInteger(m.assignment)||typeof m.alive!=='boolean'||!['none','crew','wolf'].includes(m.role))return false;
  if(!Array.isArray(r.roster)||r.roster.length<1||r.roster.length>r.capacity||!r.roster.every(person)||new Set(r.roster.map(p=>p.id)).size!==r.roster.length||!r.roster.some(p=>p.id===m.id)||!r.roster.some(p=>p.id===r.hostId))return false;
  if(r.characterMode===true){
   const charId=v=>Number.isInteger(v)&&v>=0&&v<15;
   if(!charId(m.characterId)||!r.roster.every(p=>charId(p.characterId))||new Set(r.roster.map(p=>p.characterId)).size!==r.roster.length||r.roster.find(p=>p.id===m.id)?.characterId!==m.characterId)return false;
   if(r.phase==='lobby'&&(!Array.isArray(r.characters)||r.characters.length!==15||new Set(r.characters.map(c=>c.id)).size!==15||!r.characters.every(c=>charId(c.id)&&typeof c.name==='string'&&typeof c.title==='string'&&/^#[0-9a-f]{6}$/i.test(c.color))||!r.roster.every(p=>r.characters.find(c=>c.id===p.characterId)?.color===p.color)))return false;
  }
  if(!Array.isArray(s.players)||!s.players.every(p=>person(p)&&point(p))||!Array.isArray(s.bodies)||!s.bodies.every(p=>person(p)&&point(p))||!Array.isArray(s.allies)||!s.allies.every(person)||!Array.isArray(s.signals)||!s.signals.every(signal))return false;
  if(!['easy','normal','hard'].includes(r.settings.difficulty)||!['wolves','discuss','vote','kill'].every(k=>count(r.settings[k]))||typeof r.rules.advanced!=='boolean'||typeof r.rules.events!=='boolean')return false;
  if(r.phase==='lobby'?r.taskProgress!=null||r.stationFaults!==null:!validProgress(r.taskProgress)||!count(r.stationFaults)||r.stationFaults>STATION_MASK)return false;
  if(r.phase!=='finished'&&r.roster.some(p=>Object.hasOwn(p,'role'))||m.role!=='wolf'&&s.allies.length)return false;
  if(r.event!=null&&(!record(r.event)||!Object.hasOwn(SPACE_EVENTS,r.event.type)||!Number.isFinite(r.event.until)))return false;
  if(r.sabotage!=null&&(!record(r.sabotage)||!Object.hasOwn(SABOTAGES,r.sabotage.type)||!['active','repaired','failed'].includes(r.sabotage.state)||!Number.isFinite(r.sabotage.deadline)||!count(r.sabotage.mask)))return false;
  if(r.meeting!=null){const q=r.meeting;if(!record(q)||!safeId(q.id)||!Number.isFinite(q.until)||!Number.isFinite(q.stageUntil)||!count(q.voted)||!count(q.eligible)||q.voted>q.eligible||!['discussion','voting','result'].includes(q.stage)||!Array.isArray(q.voters)||!q.voters.every(v=>record(v)&&typeof v.id==='string')||!Array.isArray(q.chat)||!q.chat.every(c=>record(c)&&typeof c.text==='string'&&typeof c.name==='string')||(q.result!=null&&(!record(q.result)||!record(q.result.tally))))return false}
  if(r.result!=null&&(!record(r.result)||!['crew','wolf'].includes(r.result.winner)))return false;
  if(r.phase==='finished'&&!r.result)return false;
  if(s.monitor!=null&&(!Array.isArray(s.monitor)||!s.monitor.every(z=>record(z)&&typeof z.name==='string'&&Array.isArray(z.signals)&&z.signals.every(monitorSignal))))return false;
  if(entry)return typeof s.token==='string'&&s.token===token&&(action!=='join'||r.code===data.code);
  return !!session&&r.code===session.code&&(!session.playerId||session.playerId===m.id)&&(!state||state.room.code===r.code&&state.me.id===m.id&&r.epoch>=state.room.epoch)&&(!s.token||s.token===session.token)
 }
 function clearInputs(){cancelPlayerInput()}
 function foreground(){return !offline&&!pageFrozen&&!document.hidden}
 function usable(){return connected&&!resumePending&&foreground()}
 function connectionLabel(){
  if(offline)return '網路已離線';
  if(accessRequired)return '需重新驗證網站存取權';
  if(resumePending||pageFrozen||document.hidden)return '恢復同步中';
  return connected?'同步正常':'重連中'
 }
 function status(){
  const synced=usable(),detail=$('networkDetail');
  for(const id of ['networkRetry','netRetry','meetingRetry','resultRetry']){
   const retry=$(id);retry.hidden=!session||synced;
   retry.disabled=busy||!!inFlight||!foreground();
   retry.textContent=offline?'等待網路恢復':busy||inFlight?'正在同步…':accessRequired?'驗證後重新連線':'立即重新連線';
  }
  let note='';
  if(!session){
   $('networkStatus').textContent='星際探索號 · 單人探索';$('networkStatus').classList.remove('netOnline','netOffline');$('netButton').textContent='多人';
  }else{
   $('netButton').textContent='房間';
   $('networkStatus').textContent=(state?.room?.code||session.code)+' · '+(synced?(state.room.meeting?'會議中':state.room.phase==='finished'?'對局結算':state.room.phase==='playing'?(predictionFull()?'同步移動中':ping>600?'連線較慢 '+ping+'ms':'連線 '+ping+'ms'):'等待室'):connectionLabel());
   $('networkStatus').classList.toggle('netOnline',synced);$('networkStatus').classList.toggle('netOffline',!synced);
   note=offline?'網路恢復後會自動同步，暫停遊戲操作。':accessRequired?'完成網站驗證後，再按重新連線。':!synced?'正在恢復房間，請等待新的同步結果。':busy?'正在處理操作，請勿重複按下。':pendingAction?'先前操作待確認；請在原位置重新確認，不會自動重送。':'';
  }
  if(detail.textContent!==note)detail.textContent=note;detail.hidden=!note;
 }
 function showPanel(){shown=true;panel.hidden=false;clearInputs();render(true)}
 function hidePanel(){if(state?.room.phase==='lobby')return;shown=false;panel.hidden=true;msg.textContent='';clearInputs()}
 function message(text){msg.textContent=text||''}
 function clearSession(show=true){pace.reset();clock.reset();corrections=0;rememberAction(null);accessRequired=false;recoveredActions=0;failures=0;syncRequests=0;failedRequests=0;recoveries=0;hadOutage=false;ping=0;syncController?.abort();generation++;clearTimeout(pollTimer);pollAt=0;lastPollStarted=0;pendingBatch=[];inFlight=null;resumePending=false;resumeSerial++;session=null;state=null;connected=false;busy=false;restore=false;trail=[];remote.clear();bodyMap.clear();seenBodies.clear();monitorOpen=false;monitorKey='';signalEffects=[];dismissRole();hideMeeting();hideResult();lastRoleHUD='';lastEmergencyKey="";openRepairId=null;player.ghost=false;player.wolf=false;storageSet(KEY,null);player.name='星星船員';restoreSoloLook();drawPortrait();$('playerName').textContent=player.name;visionEnabled=true;$('visionToggle').disabled=false;$('visionToggle').textContent='◉ 船員視野';$('visionToggle').setAttribute('aria-pressed','true');reset();roleHUD(true);emergencyHUD(true);skillHUD();boostHUD();signalHUD();status();renderKey='';if(show)showPanel();else hidePanel()}
 async function api(action,data={},token=session?.token){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),pace.timeout()),g=generation,ticket=resumeSerial;if(action==='sync'){syncRequests++;syncController=controller;}
  try{if(globalThis.location?.protocol==='file:'){const e=new Error('離線預覽僅支援自由探索與單人 AI。多人請啟動獨立伺服器。');e.status=409;e.key='wrong_version';throw e}
   if(!versionCheckedAt||action==='create'||action==='join'||Date.now()-versionCheckedAt>60000){const h=await fetch(gameBase+'/api/health',{signal:controller.signal,cache:'no-store'});let v;try{v=await h.json()}catch{}if(!h.ok||v?.version!=='1.1.0-remake-beta1'){const e=new Error('此版本只可連接 V1.1.0 REMAKE 伺服器');e.status=409;e.key='wrong_version';throw e}versionCheckedAt=Date.now()}
   const requestStart=performance.now();
   const response=await fetch(gameBase+'/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data,mapVersion:'remake-beta1'}),signal:controller.signal,cache:'no-store'});
   let result;try{result=await response.json()}catch{const e=new Error(response.status===401?'需重新驗證網站存取權':'伺服器回應格式錯誤');e.status=response.status;e.key=response.status===401?'access_required':'invalid_response';throw e}
   if(!response.ok){const e=new Error(result?.error||'連線失敗');e.key=result?.key||(response.status===401?'access_required':undefined);e.status=response.status;throw e}
   if(!validSnapshot(result,action,data,token))throw invalidResponse();
   if(g===generation&&ticket===resumeSerial&&!offline&&!pageFrozen){const mono=performance.now(),rtt=Math.max(0,mono-requestStart);ping=Math.round(rtt);pace.record(rtt);timing.set(result,{mono,rtt});}return result;
  }finally{clearTimeout(timer);if(syncController===controller)syncController=null}
 }
 function playing(){return !!session&&state?.room.phase==='playing'}
 function isWolf(){return playing()&&state.me.role==='wolf'}
 function isAlive(){return playing()&&state.me.alive===true}
 function canTask(){return playing()&&(state.me.role==='crew'||state.me.role==='wolf'&&state.me.alive)}
 function canHatch(){return isAlive()&&(isWolf()||state.me.specialty==='engineer'&&state.me.skillUsed<2)}
 function wolfActions(){return isWolf()&&isAlive()}
 function eventType(){return playing()&&state.room.event?.until>serverTime()?state.room.event.type:null}
 function meetingActive(){return !!state?.room.meeting}
 function serverTime(){return clock.now(performance.now(),Date.now())}
 function currentSabotage(){return playing()?state.room.sabotage:null}
 function activeSabotage(){const s=currentSabotage();return s?.state==='active'?s:null}
 function sightRadius(){return playing()?state.me.sightRadius??SIGHT:SIGHT}
 function sabotageCooldown(){return Math.max(0,Math.ceil(((state?.me.sabotageReadyAt||0)-serverTime())/1000))}
 function repairNodes(){const s=activeSabotage();return s?(SABOTAGES[s.type]?.nodes||[]).filter(n=>!(s.mask&n.bit)):[]}
 function canRepair(){return usable()&&playing()&&state.me.role==='crew'&&isAlive()&&!meetingActive()&&!revealing&&!shown&&!busy}
 function repairable(){if(!canRepair())return null;return repairNodes().filter(n=>lineVisible(player.x,player.y,n.x,n.y,null,1.35)).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]||null}
 function emergencyHUD(force=false){
  const s=currentSabotage(),active=activeSabotage(),cfg=s&&SABOTAGES[s.type],wolf=wolfActions(),cd=sabotageCooldown(),pause=meetingActive();
  const panel=$('emergencyPanel'),button=$('sabotageButton');
  button.hidden=!wolf;button.disabled=!wolf||!usable()||!!active||cd>0||pause||revealing||shown||busy;
  button.textContent=active?'✴ 危機進行中':cd?'✴ 破壞冷卻 '+cd+' 秒':'✴ 破壞系統';
  $('game').classList.toggle('emergencyActive',!!active);
  $('game').classList.toggle('blackout',sightRadius()<=DUST_SIGHT);
  const recent=!!s&&s.state!=='idle'&&(!!active||serverTime()-s.resultAt<9000);
  panel.hidden=!recent;if(!recent){lastEmergencyKey='';return}
  const left=active?Math.max(0,s.deadline-serverTime()-(pause?Math.max(0,state.room.meeting.until-serverTime()):0)):0;
  $('emergencyTime').textContent=active?(pause?'暫停':Math.ceil(left/1000)+' 秒'):s.state==='repaired'?'已解除':'逾時';
  $('emergencyBar').style.width=(active?Math.min(100,left/(cfg?.duration||60000)*100):100)+'%';
  panel.classList.toggle('resolved',s.state==='repaired');panel.classList.toggle('failed',s.state==='failed');
  const key=JSON.stringify([s.id,s.state,s.mask,canRepair(),wolf,pause]);
  if(!force&&key===lastEmergencyKey)return;lastEmergencyKey=key;
  $('emergencyTitle').textContent=(cfg?.icon||'!')+' '+(cfg?.name||'全艦警報');
  $('emergencyStatus').textContent=active?(pause?'簡報期間危機倒數暫停':wolf?'警報已啟動 · 全艦同步':!isAlive()?'幽靈不可執行緊急維修':s.type==='blackout'?'視野受限，前往維修':'維修進度 '+cfg.nodes.filter(n=>s.mask&n.bit).length+' / '+cfg.nodes.length):s.state==='repaired'?'所有緊急設備恢復正常':'電力故障逾時 · 系統已恢復';
  $('emergencyNodes').innerHTML=active?cfg.nodes.map(n=>'<button id="routeRepair-'+n.id+'" class="emergencyNode" '+((s.mask&n.bit)||!canRepair()?'disabled':'')+'>'+(s.mask&n.bit?'✓': '⌖')+' '+n.room+'<small>'+(s.mask&n.bit?'已修復':n.name)+'</small></button>').join(''):'';
  if(active)for(const n of cfg.nodes)$('routeRepair-'+n.id).onclick=()=>{if(canRepair()&&repairNodes().includes(n)){setRoute(n.x,n.y);toast('前往 '+n.room+' · '+n.name)}};
 }
 function openSabotage(){
  if(!wolfActions()||!connected||activeSabotage()||sabotageCooldown()||meetingActive()||revealing||busy)return;
  show('破壞系統','<p>選擇一個全艦事件。全隊狼人共用冷卻時間；同時只能有一場危機。</p><div class="sabotageChoices">'+Object.entries(SABOTAGES).map(([id,c])=>'<button id="sab-'+id+'" class="sabotageChoice"><span>'+c.icon+'</span><div><strong>'+c.name+' · '+c.duration/1000+' 秒</strong><small>'+c.description+'<br>維修：'+c.nodes.map(n=>n.room).join('、')+'</small></div></button>').join('')+'</div>');
  for(const id of Object.keys(SABOTAGES))$('sab-'+id).onclick=async()=>{if(await act('sabotage',{type:id})){closeModal();emergencyHUD(true)}};
 }
 function openRepair(n){
  const s=activeSabotage();if(!s||!canRepair()||!repairNodes().includes(n)||!lineVisible(player.x,player.y,n.x,n.y,null,1.35))return;
  const panel=RemakeTasks.openRepair(n,async()=>{
   if(activeSabotage()?.id!==s.id||!repairNodes().includes(n))return false;
   const version=modalVersion;
   const ok=await act('repair',{sabotageId:s.id,node:n.id});
   if(ok){if(modalVersion===version&&!$('modal').hidden)closeModal();toast(n.name+' 已修復');beep(780)}
   return ok;
  });
  if(panel){openRepairId=s.id;openRepairNode=n}
 }
 function cooldown(){return Math.max(0,Math.ceil(((state?.me.killReadyAt||0)-serverTime())/1000))}
 function killTarget(){if(!usable()||!wolfActions()||meetingActive()||revealing||shown||busy)return null;return [...remote.values()].filter(p=>!p.ally&&!p.ghost&&Math.hypot(p.x-player.x,p.y-player.y)<1.4&&lineVisible(player.x,player.y,p.tx,p.ty,null,1.35)).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]||null}
 function reportable(){if(!playing()||!isAlive()||!usable()||meetingActive()||revealing||shown||busy)return null;return [...bodyMap.values()].filter(b=>lineVisible(player.x,player.y,b.x,b.y,null,1.6)).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]||null}
 function dismissRole(){revealing=false;clearTimeout(roleTimer);$('roleOverlay').hidden=true;clearInputs();boostHUD();signalHUD()}
 function showRole(){if(!playing()||!isAlive()||meetingActive())return;revealing=true;clearInputs();const wolf=isWolf();$('roleCard').classList.toggle('wolf',wolf);$('roleEmblem').textContent=wolf?'✴':'✦';$('roleFaction').textContent='你的秘密身分';$('revealTitle').textContent=wolf?'潛伏狼人':(SPECIALTIES[state.me.specialty]?.name||'星際船員');$('revealInstructions').textContent=wolf?'混入船員之中，靠近目標後使用 Q 或暗殺按鈕。維修通道是你的專用捷徑。透過破壞系統製造危機。你的私人偽裝任務不計入全艦進度。':'完成你的飛船任務。發現失去訊號的船員時，靠近並通報。發生危機時，前往警報指定艙室維修。'+(SPECIALTIES[state.me.specialty]?.info||'');$('revealAllies').textContent=wolf?(state.allies.length?'狼人隊友：'+state.allies.map(a=>a.name).join('、'):'你是唯一的狼人。'):'';$('roleOverlay').hidden=false;globalThis.RemakePresentation?.role(state.me,wolf?'wolf':'crew');clearTimeout(roleTimer);roleTimer=setTimeout(dismissRole,6500)}
 const terminal={...SPAWN,name:'會議終端',type:'meeting'};
 function canEmergency(){return usable()&&isAlive()&&!state.me.emergencyUsed&&!activeSabotage()&&!meetingActive()&&!revealing&&!shown&&!busy}
 function atTerminal(){return lineVisible(player.x,player.y,terminal.x,terminal.y,null,1.35)}
 function terminalNearby(){return canEmergency()&&atTerminal()?terminal:null}
 function callMeeting(remote=false){remote=remote===true;if(!canEmergency())return;if(remote&&(state.me.specialty!=='comms'||eventType()==='comms')){toast('目前無法遠端召集');return}if(!remote&&!atTerminal()){setRoute(terminal.x,terminal.y);toast('前往中央大廳會議終端');return}
  show(remote?'遠端召集會議':'召集緊急會議','<p>每位玩家每局只能主動召集一次會議。確定要暫停全艦探索嗎？</p><button id="confirmMeeting" class="netPrimary">確認召集</button>');
  $('confirmMeeting').onclick=async()=>{if(await act('emergency',{remote}))closeModal()};
 }
 function monitorAvailable(){return playing()&&isAlive()&&usable()&&!meetingActive()&&activeSabotage()?.type!=='blackout'&&eventType()!=='comms'}
 function atMonitor(){return lineVisible(player.x,player.y,MONITOR_TERMINAL.x,MONITOR_TERMINAL.y,null,1.35)}
 function monitorNearby(){return monitorAvailable()&&!shown&&!busy&&!revealing&&atMonitor()?MONITOR_TERMINAL:null}
 function openMonitor(){if(!monitorAvailable()||busy||revealing||shown)return;if(!atMonitor()){setRoute(MONITOR_TERMINAL.x,MONITOR_TERMINAL.y);toast('前往監控室');return}
  show('艙室監視終端','<p class="monitorHint">四個固定感測區域。只顯示區域內存活且在線的船員，不顯示陣營。</p><div id="monitorFeed" class="monitorFeed"><p>正在同步監視訊號…</p></div><div id="monitorStatus" class="monitorStatus">連線中</div>');
  monitorOpen=true;monitorKey='';schedule(1);
 }
 function renderMonitor(feed){
  if(!monitorOpen||$('modal').hidden)return;
  const k=JSON.stringify(feed);if(k===monitorKey)return;monitorKey=k;
  if(!feed){$('monitorFeed').innerHTML='<div class="monitorOffline">◎ 訊號暫停</div>';$('monitorStatus').textContent='須在監控室終端附近，且電力及通訊正常';return}
  $('monitorFeed').innerHTML=feed.map(z=>'<section class="monitorZone"><div class="monitorHeader"><strong>'+escape(z.name)+'</strong><span>'+z.signals.length+' 訊號</span></div><div class="monitorRadar">'+z.signals.map(p=>'<i class="monitorDot" style="left:'+Math.max(5,Math.min(95,50+p.u*.45))+'%;top:'+Math.max(5,Math.min(95,50+p.v*.45))+'%;background:'+escape(p.color)+'" title="'+escape(p.name)+'"></i>').join('')+'<div class="monitorCross">+</div></div><div class="monitorNames">'+(z.signals.length?z.signals.map(p=>'<span><i style="background:'+escape(p.color)+'"></i>'+escape(p.name)+'</span>').join(''):'未偵測到訊號')+'</div></section>').join('');
  $('monitorStatus').textContent='即時同步 · 視線遮蔽及距離限制已啟用';
 }
 function boostHUD(){
  const active=playing()&&state.room.mobility&&state.me.alive,b=$('boostButton');b.hidden=!active;
  if(!active){b.disabled=true;b.classList.remove('boostActive');return}
  const now=serverTime(),boost=state.me.boostUntil>now,cd=Math.max(0,Math.ceil((state.me.boostReadyAt-now)/1000));
  b.classList.toggle('boostActive',boost);b.disabled=!!cd||!usable()||busy||meetingActive()||revealing||shown||paused;
  $('boostLabel').textContent=boost?'衝刺中':cd?cd+' 秒':'衝刺';
 }
 function moveSpeed(){return playing()&&state.room.mobility&&state.me.alive&&state.me.boostUntil>serverTime()?BOOST_SPEED:WALK_SPEED}
 async function boost(){if(!playing()||!state.room.mobility||!isAlive()||!usable()||busy||meetingActive()||revealing||shown||paused||state.me.boostReadyAt>serverTime())return;if(await act('boost')){beep(820);boostHUD()}}
 function signalHUD(){
  const active=playing()&&state.me.alive&&state.room.quickSignals&&!meetingActive(),b=$('quickSignalButton');b.hidden=!active;b.disabled=!active||!usable()||busy||revealing||shown||(state?.me.signalReadyAt||0)>serverTime();
  renderQuickSignals(active?state.signals:[],serverTime());
 }
 function openSignals(){if(!playing()||!isAlive()||!state.room.quickSignals||!usable()||busy||revealing||shown||meetingActive()||paused||state.me.signalReadyAt>serverTime())return;
  const targets=[...remote.values()].filter(t=>!t.ghost&&!t.ally&&lineVisible(player.x,player.y,t.tx,t.ty,null,sightRadius()));
  showSignalDialog(isWolf(),targets,async(kind,target)=>{if(await act('signal',{kind,target})){closeModal();beep(670);signalHUD()}});
 }
 function skillHUD(){
  const me=state?.me,active=playing(),event=eventType(),special=active&&me.alive&&me.specialty!=='none'&&Object.hasOwn(SPECIALTIES,me.specialty),btn=$('skillButton');
  $('spaceEventPanel').hidden=!event;if(event){$('spaceEventTitle').textContent='✧ '+SPACE_EVENTS[event].name+' · '+Math.ceil((state.room.event.until-serverTime())/1000)+' 秒';$('spaceEventInfo').textContent=SPACE_EVENTS[event].info}
  $('skillPanel').hidden=!special;btn.hidden=!special||me.specialty==='engineer';
  if(special){$('skillTitle').textContent=SPECIALTIES[me.specialty].name;const disabled=!usable()||busy||meetingActive()||revealing||shown;
   if(me.specialty==='engineer')$('skillInfo').textContent='維修通道剩餘 '+Math.max(0,2-me.skillUsed)+' / 2 次';
   else if(me.specialty==='scout'){const remaining=Math.max(0,Math.ceil((me.scoutUntil-serverTime())/1000));$('skillInfo').textContent=remaining?'偵察中 · '+remaining+' 秒':me.skillUsed?'本局偵察已使用':'12 秒擴大視野 · 每局一次';btn.textContent='開啟偵察';btn.disabled=disabled||!!me.skillUsed||event==='dust'||activeSabotage()?.type==='blackout';btn.onclick=async()=>{if(await act('scout')){toast('偵察已啟動 · 12 秒');cue('repair')}}}
   else if(me.specialty==='comms'){$('skillInfo').textContent=me.emergencyUsed?'本局會議已使用':'可遠端召集 · 共用一次會議';btn.textContent='遠端召集';btn.disabled=disabled||!canEmergency()||event==='comms';btn.onclick=()=>callMeeting(true)}
   else{$('skillInfo').textContent=me.skillUsed?'本局護盾已使用':'可保護一位附近玩家 · 20 秒';btn.textContent='啟動護盾';btn.disabled=disabled||!!me.skillUsed;btn.onclick=()=>{if(me.skillUsed||!usable()||busy||meetingActive()||revealing)return;const targets=[...remote.values()].filter(t=>!t.ghost&&lineVisible(player.x,player.y,t.tx,t.ty,null,2));if(!targets.length){toast('附近沒有可保護的玩家');return}show('選擇護盾對象','<p>護盾只能提供給附近另一位玩家，無法得知其陣營。</p>'+targets.map(t=>'<button class="netSecondary" id="shield-'+t.id+'">'+escape(t.name)+'</button>').join(''));for(const t of targets)$('shield-'+t.id).onclick=async()=>{if(await act('skill',{target:t.id})){closeModal();toast('護盾已啟動 · 20 秒');cue('repair')}}}}
  }
  const left=active&&me.alive?Math.ceil((me.shieldUntil-serverTime())/1000):0;$('shieldStatus').hidden=!(left>0);if(left>0)$('shieldStatus').textContent='醫療護盾 · '+left+' 秒';
 }
 function teamHUD(){
  skillHUD();boostHUD();signalHUD();
  const progress=state?.room.taskProgress,visible=playing()&&!!progress;
  $('teamProgress').hidden=!visible;if(visible){$('teamCount').textContent=progress.done+' / '+progress.total;$('teamBar').style.width=(progress.total?progress.done/progress.total*100:0)+'%'}
  const mon=$('monitorButton');mon.hidden=!playing()||!isAlive();mon.disabled=!monitorAvailable()||busy||revealing||shown;mon.textContent=eventType()==='comms'?'◎ 通訊干擾':activeSabotage()?.type==='blackout'?'◎ 電力故障':atMonitor()?'◎ 開啟監視':'◎ 前往監控室';
  const b=$('emergencyCall');b.hidden=!playing()||!isAlive();b.disabled=!canEmergency();b.textContent=state?.me.emergencyUsed?'◈ 本局已召集':activeSabotage()?'◈ 危機期間暫停':atTerminal()?'◈ 召集會議':'◈ 前往會議終端';
 }
 function hideMeeting(){
  chatComposing=false;chatIMEUntil=0;
  if(meetingId){meetingId=null;meetingKey='';chatKey='';selectedVote=null;clearInputs()}
  if(!state?.room.meeting||state.room.phase!=='playing'||state.room.meeting.stage==='result'||!state.me.alive)storageSet(DRAFT_KEY,null);
  $('chatLatest').hidden=true;$('meetingOverlay').hidden=true
 }
 function voteOpen(m){return !!m&&m.stage==='voting'&&state.me.alive&&!m.myVote&&usable()&&!busy&&serverTime()<m.stageUntil}
 function mayChat(m){return !!m&&state.me.alive&&m.stage!=='result'&&usable()&&!busy&&serverTime()<m.stageUntil}
 function voteTarget(target){return target==='skip'||state.room.roster.some(p=>p.id===target&&p.id!==state.me.id&&p.alive)}
 function chooseVote(id,target){const m=state?.room.meeting;if(m?.id===id&&voteOpen(m)&&voteTarget(target)){selectedVote=target;showMeeting(m)}}
 function chatAtBottom(log){return !Number.isFinite(log.scrollHeight)||log.scrollHeight-log.scrollTop-log.clientHeight<=24}
 function showLatestChat(){const log=$('meetingChat');log.scrollTop=log.scrollHeight;$('chatLatest').hidden=true}
 function showMeeting(m){
  if(!m){hideMeeting();return}
  if(meetingId!==m.id){chatComposing=false;chatIMEUntil=0;meetingId=m.id;meetingKey='';chatKey='';selectedVote=null;dismissRole();if(!$('modal').hidden)closeModal();hidePanel();clearInputs();$('chatLatest').hidden=true;$('chatInput').value=state.me.alive&&m.stage!=='result'?(draftFor(state.room,m)??(pendingAction?.action==='chat'&&pendingAction.data.meetingId===m.id?pendingAction.data.text:'')):'';$('meetingVictim').textContent=m.victim?m.victim+' 的訊號中斷':'緊急會議已召集';$('meetingDetails').textContent='召集者：'+m.reporter+'　/　艙室：'+m.cabin;$('meetingOverlay').hidden=false;flashImpact('meeting');cue('meeting')}
  const stage=m.stage,eligible=state.me.alive,open=voteOpen(m),canChat=mayChat(m),roster=state.room.roster;
  if(selectedVote&&!voteTarget(selectedVote))selectedVote=null;
  if(m.myVote||stage==='result')selectedVote=null;
  if(!eligible||stage==='result'){storageSet(DRAFT_KEY,null);$('chatInput').value=''}
  const selectedName=selectedVote==='skip'?'棄權':roster.find(p=>p.id===selectedVote)?.name;
  $('meetingStage').textContent=stage==='discussion'?'緊急討論':stage==='voting'?'秘密投票':'投票結果';
  $('votedCount').textContent=m.voted+' / '+m.eligible+' 已投票';
  const left=Math.max(0,m.stageUntil-serverTime());$('meetingTime').textContent=Math.ceil(left/1000);$('meetingBar').style.width=Math.min(100,left/(stage==='result'?50:((stage==='discussion'?state.room.settings?.discuss:state.room.settings?.vote)||25)*10))+'%';
  $('voteSkip').disabled=!open;$('voteSkip').classList.toggle('selected',selectedVote==='skip'||m.myVote==='skip');$('voteSkip').setAttribute('aria-pressed',String(selectedVote==='skip'||m.myVote==='skip'));$('voteConfirm').disabled=!open||!selectedVote;$('voteConfirm').textContent=m.myVote?'已投票':'確認投票';
  $('chatInput').disabled=!eligible||stage==='result';$('chatSend').disabled=!canChat;
  const ballotText=!usable()?connectionLabel()+'，請等待重新同步後再投票。':stage==='discussion'?'討論結束後才能投票。':stage==='result'?'結果已鎖定，短暫展示後恢復探索。':!eligible?'幽靈僅可旁觀，不可投票。':m.myVote?'你的選票已鎖定：'+(m.myVote==='skip'?'棄權':roster.find(p=>p.id===m.myVote)?.name||'已選玩家')+'。':busy?'操作處理中，請等待確認。':serverTime()>=m.stageUntil?'投票時間已到，等待伺服器結算。':selectedName?'已選擇：'+selectedName+'。按確認投票後不能更改。':'選擇一名玩家或棄權，再確認投票；未投票視為不投。';if($('ballotNote').textContent!==ballotText)$('ballotNote').textContent=ballotText;
  const chatText=!eligible?'幽靈只可閱讀訊息。':stage==='result'?'討論已結束。':!usable()?connectionLabel()+'；可繼續編輯草稿，恢復後手動送出。':pendingAction?.action==='chat'&&pendingAction.data.meetingId===m.id?'先前訊息待確認；重送相同內容不會重複送出。':busy?'訊息或操作處理中，請勿重複送出。':serverTime()>=m.stageUntil?'等待下一階段同步，暫停送出。':'每秒最多一則，限 160 字。';if($('chatNote').textContent!==chatText)$('chatNote').textContent=chatText;
  const vm=new Map(m.voters.map(v=>[v.id,v.voted]));globalThis.RemakePresentation?.meeting({id:state.room.code+':'+state.room.epoch+':'+m.id,stage,roster,reporter:m.reporter,victim:m.victim,voters:m.voters,result:stage==='result'?m.result:null});
  const k=JSON.stringify([stage,roster,m.myVote,m.voted,m.result,selectedVote,open,m.voters]);
  if(k!==meetingKey){const view=meetingKey?viewPosition($('meetingRoster'),['meetingRoster']):null;meetingKey=k;
   $('meetingRoster').innerHTML=roster.map(p=>'<button id="vote-'+p.id+'" class="ballotPlayer '+(!p.alive?'dead ':'')+(selectedVote===p.id||m.myVote===p.id?'selected':'')+'" aria-pressed="'+String(selectedVote===p.id||m.myVote===p.id)+'" '+(!open||!p.alive||p.id===state.me.id?'disabled':'')+'>'+RemakePresentation.avatarHTML(p)+'<span class="ballotName">'+escape(p.name)+(p.id===state.me.id?'（你）':p.bot?' · AI':'')+'<small>'+(!p.alive?'已淘汰':vm.get(p.id)?'已投票':p.online?'存活':'暫時離線')+'</small></span>'+(m.result?'<b class="voteTotal">'+(m.result.tally[p.id]||0)+' 票</b>':'')+'</button>').join('');
   for(const p of roster)$('vote-'+p.id).onclick=()=>chooseVote(m.id,p.id);
   const r=m.result,evicted=r&&roster.find(p=>p.id===r.ejectedId);
   restorePosition(view);$('meetingOutcome').hidden=!r;if(r)$('meetingOutcome').textContent=(r.outcome==='ejected'?(evicted?.name||'玩家')+' 被淘汰':r.outcome==='tie'?'平票 · 無人淘汰':r.outcome==='skip'?'棄權最多 · 無人淘汰':'無有效票 · 無人淘汰')+'　/　棄權 '+(r.tally.skip||0)+' 票';
  }
  const ck=JSON.stringify(m.chat);
  if(ck!==chatKey){const log=$('meetingChat'),follow=!chatKey||chatAtBottom(log),oldTop=log.scrollTop||0;chatKey=ck;log.innerHTML=m.chat.length?m.chat.map(c=>'<div class="chatMessage '+(c.senderId===state.me.id?'own':'')+'"><strong>'+escape(c.name)+(c.senderId===state.me.id?'（你）':'')+'</strong><span>'+escape(c.text)+'</span></div>').join(''):'<p class="chatEmpty">尚無訊息，分享你看到的線索。</p>';if(follow)showLatestChat();else{log.scrollTop=oldTop;$('chatLatest').hidden=false}}
 }
 function hideResult(){resetResultFeedback();resultKey='';$('resultOverlay').hidden=true;$('resultReportBox').value='';$('resultReportBox').hidden=true;$('resultReportStatus').textContent=''}
 function showResult(r){if(!r){hideResult();return}const me=state.me,won=me.role===r.winner;
  if($('resultOverlay').hidden){dismissRole();hideMeeting();if(!$('modal').hidden)closeModal();hidePanel();clearInputs();flashImpact(won?'win':'lose');cue(won?'win':'lose')}
  $('resultOverlay').hidden=false;globalThis.RemakePresentation?.result({...r,crisisType:state.room.sabotage?.type},state.room.roster,me,state.room.code+':'+state.room.epoch);
  const k=JSON.stringify([r,state.room.roster,me.host,connected,resumePending,offline,pageFrozen,accessRequired,usable(),busy]);if(k===resultKey)return;resultKey=k;
  $('resultCard').classList.toggle('wolfVictory',r.winner==='wolf');$('resultEmblem').textContent=r.winner==='wolf'?'✴':'✦';
  $('resultTitle').textContent=r.winner==='wolf'?'狼人獲勝':'船員獲勝';$('resultSubtitle').textContent=won?'你的陣營獲得勝利':'你的陣營敗北';
  $('resultReason').textContent=({critical:state.room.sabotage?.type==='reactor'?'反應爐危機失控 · 星艦核心過熱':state.room.sabotage?.type==='oxygen'?'氧氣系統失效 · 星艦生命維持中斷':'關鍵艙室危機未解除',wolves_out:'所有狼人已被淘汰',crew_out:'所有船員已失去訊號',tasks:'全艦船員任務完成',parity:'狼人數已達存活船員數'})[r.reason]||'對局結束';
  resultMetrics(state.room.roster,state.room.taskProgress);setResultReport(resultReport('多人',state.room.roster,state.room.taskProgress,r.winner,$('resultReason').textContent,{settings:state.room.settings,balance:r.balance,features:[state.room.rules?.advanced?'特殊職業':null,state.room.expert?'擴充職業':null,state.room.rules?.events?'隨機事件':null,state.room.mobility?'衝刺':null,state.room.quickSignals?'快捷訊號':null].filter(Boolean)}),'net:'+state.room.code+':'+state.room.epoch+':'+me.id);personalResult(state.room.code+':'+state.room.epoch+':'+me.id,'多人',me.role,won,me.personalStats);$('resultRoster').innerHTML=state.room.roster.map(p=>'<div class="resultPlayer">'+RemakePresentation.avatarHTML(p)+'<span class="ballotName">'+escape(p.name)+(p.id===me.id?'（你）':p.bot?' · AI':'')+'<small>'+(p.alive?'存活':'已淘汰')+'</small></span><span class="faction '+(p.role==='wolf'?'wolf':'')+'">'+(p.role==='wolf'?'狼人':SPECIALTIES[p.specialty]?.name||'船員')+'</span></div>').join('');
  $('resultReturn').hidden=!me.host;$('resultReturn').disabled=!usable()||busy;$('resultLeave').disabled=busy;$('resultWaiting').textContent=!usable()?'連線中斷，等待重新同步。':me.host?'返回等待室後可重新開局。':'等待房主返回等待室，或自行離開房間。';
 }
 function roleHUD(force=false){const wolf=isWolf()||state?.room.phase==='finished'&&state.me.role==='wolf',ghost=(playing()||state?.room.phase==='finished')&&!state.me.alive,role=wolf?'wolf':'crew',cd=wolf?cooldown():0,target=killTarget();
  const key=JSON.stringify([wolf,ghost,cd,target?.id,playing(),connected,meetingActive(),revealing,busy,state?.allies?.map(a=>a.id)]);
  if(!force&&lastRoleHUD===key)return;lastRoleHUD=key;
  $('game').classList.toggle('wolfRole',wolf);$('game').classList.toggle('ghostRole',ghost);$('missionTitle').innerHTML='<span class="light"></span> '+(ghost?'幽靈探索':wolf?'偽裝任務':'船員任務');
  $('roleTag').textContent=ghost?'✧ 幽靈':wolf?'✴ 狼人':'✦ '+(SPECIALTIES[state?.me.specialty]?.name||'船員');player.wolf=wolf;player.ghost=ghost;
  $('killButton').hidden=!playing()||!wolf||ghost;$('killButton').disabled=!wolf||ghost||!target||cd>0;$('killLabel').textContent=cd>0?cd+' 秒':'暗殺';$('killButton').title=target?'暗殺 '+target.name:'靠近目標才能暗殺';
  $('wolfActions').hidden=!wolf||ghost||!playing();if(wolf&&!ghost&&playing()){$('wolfCooldown').textContent=cd>0?'暗殺冷卻 '+cd+' 秒':'Q 暗殺已就緒';$('wolfAllies').textContent=state.allies.length?'隊友：'+state.allies.map(a=>a.name).join('、'):'單獨潛伏'}

 }
 function tickHUD(){const now=performance.now();if(now-lastTick<120)return;lastTick=now;if(session)status();roleHUD();emergencyHUD();teamHUD();if(meetingActive())showMeeting(state.room.meeting);if(state?.room.result)showResult(state.room.result)}
 function setPosition(me){globalThis.RemakePresentation?.resetMotion();player.x=me.x;player.y=me.y;player.face=me.face||1;player.moving=false;clearInputs();trail=[];visibilityPoly=[];near=null;const [x,y]=iso(player.x,player.y);camera={x,y:y-25};$('interact').disabled=true;$('interact').classList.remove('ready');$('actionLabel').textContent='互動'}
 function apply(s,{force=false,sent=null}={}){
  const prev=state;if(hadOutage&&!offline){recoveries++;hadOutage=false}state=s;connected=!offline;accessRequired=false;failures=0;const t=timing.get(s);if(t)clock.observe(s.serverNow,t.rtt,t.mono);if(s.corrected)corrections++;
  if(s.token)session={token:s.token,code:s.room.code,playerId:s.me.id};else if(session){session.code=s.room.code;session.playerId=s.me.id}
  if(session)storageSet(KEY,JSON.stringify(session));
  const reconciled=reconcileAction(s);
  seq=Math.max(seq,s.me.seq);const lookChanged=player.color!==s.me.color||player.outfit!==validOutfit(s.me.outfit)||player.look!==validLook(s.me.look)||!prev;player.name=s.me.name;player.color=s.me.color;player.outfit=validOutfit(s.me.outfit);player.look=validLook(s.me.look);$('playerName').textContent=player.name;if(lookChanged)drawPortrait();
  visionEnabled=true;$('visionToggle').disabled=true;$('visionToggle').textContent='◉ 連線視野';$('visionToggle').setAttribute('aria-pressed','true');
  const changePhase=!prev||prev.room.phase!==s.room.phase||prev.room.epoch!==s.room.epoch;
  const died=!!prev&&prev.room.phase==='playing'&&prev.me.alive&&!s.me.alive&&!changePhase;
  const meetingChanged=(prev?.room.meeting?.id||null)!==(s.room.meeting?.id||null);
  if(changePhase){player.pose='idle';player.poseUntil=0;player.poseFace=null;remote.clear();bodyMap.clear();seenBodies.clear();signalEffects=[];if(!$('modal').hidden)closeModal();dismissRole();hideMeeting()}
  if(died){dismissRole();if(!$('modal').hidden)closeModal();toast('你已失去訊號，成為幽靈');flashImpact('lost');cue('lost')}
  if(force||changePhase||died||meetingChanged||s.corrected){setPosition(s.me);if(s.corrected&&!force&&!changePhase&&!meetingActive())toast('已校正連線位置')}
  else if(sent?.length&&Math.hypot(s.me.x-sent.at(-1).x,s.me.y-sent.at(-1).y)>.15){setPosition(s.me)}
  let changed=taskAssignment!==(s.me.assignment||0);taskAssignment=s.me.assignment||0;tasks.forEach((t,i)=>{const done=!!(s.me.tasks&(1<<i));if(done!==t.done){t.done=done;changed=true}});if(changed||changePhase||force||died)updateHUD();roleHUD(changePhase||force||died||meetingChanged);
  if(force||meetingChanged)remote.clear();
  const seen=new Set(s.players.map(p=>p.id));for(const id of remote.keys())if(!seen.has(id)){remote.delete(id);globalThis.RemakePresentation?.forgetMotion(id)}
  for(const p of s.players){
   let r=remote.get(p.id);
   if(!r){r={...p,outfit:validOutfit(p.outfit),look:validLook(p.look),tx:p.x,ty:p.y,moving:false,track:new RemakeMotion.SnapshotTrack(p,s.serverNow)};remote.set(p.id,r);globalThis.RemakePresentation?.forgetMotion(p.id)}
   else{
    r.track.ingest(p,s.serverNow,SWNavigation);r.tx=p.x;r.ty=p.y;r.name=p.name;r.color=p.color;r.outfit=validOutfit(p.outfit);r.look=validLook(p.look);r.ally=!!p.ally;r.ghost=!!p.ghost;
    r.x=r.track.x;r.y=r.track.y;r.face=r.track.face;r.moving=r.track.moving;
    if(r.track.snapped){globalThis.RemakePresentation?.forgetMotion(p.id);r.track.snapped=false}
   }
  }
  const bodyIds=new Set((s.bodies||[]).map(b=>b.id));for(const id of bodyMap.keys())if(!bodyIds.has(id))bodyMap.delete(id);for(const b of s.bodies||[]){let old=bodyMap.get(b.id);if(old)Object.assign(old,b);else{bodyMap.set(b.id,{...b,type:'body',name:b.name,visualBornAt:clock-(Number.isFinite(b.createdAt)?Math.max(0,(s.serverNow-b.createdAt)/1000):9)});if(!seenBodies.has(b.id)&&prev?.room.phase==='playing'&&!changePhase&&s.serverNow-b.createdAt<1500)signalBurst(b.x,b.y);seenBodies.add(b.id)}}
  if(s.room.phase==='lobby'){if(prev&&prev.room.phase!=='lobby'&&globalThis.location?.search?.includes('pw-room=1')){globalThis.location.assign('/');return}if(!shown)showPanel();else render()}
  else if(changePhase||restore){hidePanel();if(!restore&&s.room.phase==='playing'){showRole();toast('探索開始！'+s.room.roster.length+' 名船員')}}
  else if(shown)render();
  showMeeting(s.room.meeting);showResult(s.room.result);teamHUD();if(monitorOpen)renderMonitor(s.monitor);
  if(s.room.event&&s.room.event.type!==prev?.room.event?.type)toast(SPACE_EVENTS[s.room.event.type].name+' · '+SPACE_EVENTS[s.room.event.type].info);
  if(s.me.shieldHitAt&&s.me.shieldHitAt!==prev?.me.shieldHitAt&&!changePhase){toast('護盾抵擋了一次暗殺！');cue('repair')}
  const oldSab=prev?.room.sabotage,newSab=s.room.sabotage;
  if(openRepairId&&RemakeTasks.snapshot()?.id!==openRepairNode?.id){openRepairId=null;openRepairNode=null}
  if(openRepairId&&(newSab?.id!==openRepairId||newSab.state!=='active'||!!(newSab.mask&openRepairNode?.bit)||meetingActive()||died)){if(!$('modal').hidden)closeModal();openRepairId=null;openRepairNode=null}
  if(newSab?.state==='active'&&(oldSab?.id!==newSab.id||oldSab.state!=='active')){toast('全艦警報：'+SABOTAGES[newSab.type].name);alarmEffect(newSab.type)}
  if(newSab&&oldSab?.id===newSab.id&&oldSab.state==='active'&&newSab.state!=='active'){toast(newSab.state==='repaired'?'緊急維修完成 · 危機解除':'警報逾時 · 系統已恢復');cue(newSab.state==='repaired'?'repair':'lose')}
  restore=false;status();emergencyHUD();tickHUD();if(reconciled){toast(reconciled);if(shown)message('先前操作已確認完成。')}
 }
 function error(e){if(e.key==='session_expired'){clearSession(true);message('房間連線已失效，請重新加入。');return}accessRequired=e.key==='access_required'||e.status===401;connected=false;failures++;failedRequests++;hadOutage=true;trail=[];pendingBatch=[];remote.clear();bodyMap.clear();clearInputs();if(monitorOpen)renderMonitor(null);status();roleHUD(true);if(meetingActive())showMeeting(state.room.meeting);if(state?.room.result)showResult(state.room.result);if(shown){render(true);message(accessRequired?'網站存取權需重新驗證；已保留本機重連資料。':'連線中斷，正在重試…')}else if(failures===1)toast(accessRequired?'請重新驗證網站存取權；已保留本機重連資料。':'連線中斷，正在重連')}
 function schedule(ms){clearTimeout(pollTimer);pollAt=0;if(session&&!offline&&!pageFrozen){pollAt=performance.now()+ms;pollTimer=setTimeout(poll,ms)}}
 async function syncOnce(force=false){
  if(!session||offline||pageFrozen)return false;const g=generation,ticket=resumeSerial,resuming=resumePending&&foreground();force=force||resuming;const batch=force?[]:trail.splice(0,40),data={epoch:state?.room?.epoch??-1,seq:batch.length?++seq:seq,trail:batch,face:player.face,monitor:monitorOpen,...(pendingAction?.code===session.code?{checkRequestId:pendingAction.id}:{})};
  const wasConnected=connected;pendingBatch=batch;
  try{const result=await api('sync',data);
   if(g!==generation||!session)return false;
   // An old response may not unlock controls after a foreground or network transition.
   if(ticket!==resumeSerial||offline||pageFrozen)return false;
   pendingBatch=[];if(resuming&&foreground())resumePending=false;
   apply(result,{force:force||!wasConnected,sent:batch});return true;
  }catch(e){if(g!==generation||ticket!==resumeSerial||offline||pageFrozen)return false;throw e}finally{if(pendingBatch===batch)pendingBatch=[]}
 }
 function pollDelay(){
  const moving=state?.room.phase==='playing'&&!state.room.meeting&&(player.moving||trail.length);
  const quiet=!moving&&!remote.size&&!bodyMap.size&&!activeSabotage()&&!eventType();
  return pace.delay({moving,quiet,meeting:!!state?.room.meeting,hidden:document.hidden,lobby:state?.room.phase!=='playing',failures,connected,resumePending,offline,backlog:trail.length});
 }
 async function poll(){pollAt=0;if(!session||offline||pageFrozen)return;if(busy||inFlight){schedule(160);return}const g=generation;
  lastPollStarted=performance.now();const request=syncOnce(!connected);inFlight=request;status();try{await request}catch(e){if(g===generation&&!offline)error(e)}finally{if(inFlight===request)inFlight=null;if(g===generation)status()}
  if(session&&g===generation)schedule(pollDelay());
 }
 function startBlockers(room){
  const p=room.roster,n=p.length,bot=p.some(x=>x.bot),out=[];
  if(!usable())out.push('等待連線同步');else if(busy)out.push('處理操作中');
  if(n<(bot?4:2))out.push(bot?'含 AI 需至少 4 人':'至少需要 2 人');
  const offlineCount=p.filter(x=>!x.online).length,unready=p.filter(x=>x.online&&!x.ready).length;
  if(offlineCount)out.push(offlineCount+' 人暫時離線');
  if(unready)out.push(unready+' 人尚未準備');
  if((room.settings?.wolves||0)>maxWolfSeats(n))out.push('狼人數超過目前人數上限');
  if(room.rules?.advanced&&n<(room.expert?8:6))out.push((room.expert?'擴充職業需至少 8 人':'特殊職業需至少 6 人'));
  return out
 }
 function viewPosition(container,scrollIds){
  const el=document.activeElement,id=el?.id;
  return {scroll:scrollIds.map(key=>[key,$(key)?.scrollTop||0]),focus:id&&container?.contains?.(el)?id:null}
 }
 function restorePosition(snapshot){
  if(!snapshot)return;
  for(const [id,top] of snapshot.scroll){const el=$(id);if(el)el.scrollTop=top}
  if(snapshot.focus){const el=$(snapshot.focus);if(el&&!el.disabled)try{el.focus?.({preventScroll:true})}catch{}}
 }
 function render(force=false){
  if(!shown)return;
  if(session&&!state){$('netTitle').textContent='重新連線';$('netClose').disabled=false;content.innerHTML='<p class="netNote">正在恢復原房間及船員進度…</p><button id="netCancelResume" class="netSecondary">取消重連</button>';$('netCancelResume').onclick=()=>clearSession(false);return}
  if(!session&&pendingEnter){$('netTitle').textContent='確認房間連線';$('netClose').disabled=busy;content.innerHTML='<p class="netNote">'+(busy?'正在確認原本的房間請求…':!foreground()?'目前無法連線。恢復網路並回到遊戲後，請重新確認原請求。':'上次建房或加入的回應尚未確認。重新確認會使用原憑證，避免多佔一個座位。')+'</p><div class="netButtons"><button id="netRetryEntry" class="netPrimary" '+(busy||!foreground()?'disabled':'')+'>重新確認</button><button id="netWaitSolo" class="netSecondary" '+(busy?'disabled':'')+'>返回探索</button></div>';$('netRetryEntry').onclick=attemptEntry;$('netWaitSolo').onclick=hidePanel;return}
  if(!session||!state){roomViewIdentity='';if(renderKey==='home'&&!force)return;renderKey='home';$('netTitle').textContent='星際船員集結';$('netClose').disabled=false;
   const saved=escape(storageGet(NAME_KEY)||'星星船員');
   content.innerHTML='<p class="netNote">和朋友進入同一遊戲網址，再建立或輸入六碼房號。房間支援 2–15 人，混合 AI 至少 4 人；建議 4 人以上。請勿公開分享不希望陌生人加入的房號；私人封測站仍需存取權。</p><label class="netField">你的暱稱<input id="netName" maxlength="16" autocomplete="off" value="'+saved+'" placeholder="輸入暱稱"></label><div class="netCols"><div class="netCard"><h3>建立房間</h3><p>建立後分享邀請連結或房號，所有真人準備後開始。</p><label class="netField">人數上限<select id="netCapacity">'+Array.from({length:14},(_,i)=>'<option value="'+(i+2)+'" '+(i+2===8?'selected':'')+'>'+(i+2)+' 人</option>').join('')+'</select></label><button id="netCreate" class="netPrimary">建立房間</button></div><div class="netCard"><h3>加入房間</h3><p>輸入同一組六碼房號。</p><label class="netField">房號<input id="netCodeInput" maxlength="6" autocomplete="off" autocapitalize="characters" value="'+invitedRoom+'" placeholder="例如 G7K2XA" style="text-transform:uppercase"></label><button id="netJoin" class="netPrimary">加入房間</button></div></div><div class="netFooterLinks"><button id="netHomeReport" class="netLink">複製封測回報</button><button id="netSolo" class="netLink">返回單人探索</button></div>';
   if(invitedRoom)$('netCodeInput').value=invitedRoom;
   $('netCreate').onclick=()=>joinOrCreate('create');$('netJoin').onclick=()=>joinOrCreate('join');$('netSolo').onclick=hidePanel;$('netHomeReport').onclick=copyNetReport;return
  }
  const {room,me}=state,isHost=me.host,online=room.roster.filter(p=>p.online).length,ready=room.roster.filter(p=>p.ready&&p.online).length,lobby=room.phase==='lobby';
  const rules=room.rules||{advanced:false,events:false},invalidAdvanced=rules.advanced&&room.roster.length<(room.expert?8:6);
  const options=room.settings||{difficulty:'normal',wolves:0,discuss:25,vote:25,kill:25},botCount=room.roster.filter(p=>p.bot).length,humans=room.roster.length-botCount,invalidWolves=options.wolves>maxWolfSeats(room.roster.length),disabled=!usable()||busy;
  const select=(id,items,val)=>'<select id="'+id+'" '+(disabled?'disabled':'')+'>'+items.map(([v,l])=>'<option value="'+v+'" '+(String(v)===String(val)?'selected':'')+'>'+l+'</option>').join('')+'</select>';
  const recommended=recommendedTempo(room.roster.length),explore=explorationTempo(room.roster.length),trial=trialTempo(room.roster.length);
  const seconds=[15,25,35,45].map(v=>[v,v+' 秒']);
  const lookHTML=lobby&&room.characterMode?'<div id="netCharacterPicker"></div>':lobby?'<div class="lobbyLook"><canvas id="netLookPreview" width="104" height="112" aria-label="裝扮預覽"></canvas><div><strong>我的自創人物</strong><p class="netNote">髮型、表情、飾品與太空服材質</p><button id="netCustomLook" class="netSecondary">編輯角色</button></div></div>':'';
  const settingsHTML=lobby?'<section class="roomSettings"><div class="roomSettingsHead"><strong>對局設定</strong>'+(isHost?'<div class="botActionGroup"><button id="netAddBot" class="netSecondary botAdd" '+(disabled||room.roster.length>=room.capacity?'disabled':'')+'>＋ 加入電腦</button><button id="netFillBots" class="netPrimary botAdd" '+(disabled||room.roster.length>=room.capacity?'disabled':'')+'>'+(room.roster.length>=room.capacity?'席位已滿':'一鍵補滿電腦（'+(room.capacity-room.roster.length)+'）')+'</button></div>':'')+'</div><div class="roomSettingsGrid">'+(isHost?'<label>AI 難度'+select('netDifficulty',[['easy','簡單'],['normal','普通'],['hard','困難']],options.difficulty)+'</label><label>狼人數量'+select('netWolfCount',[[0,'自動分配'],...Array.from({length:maxWolfSeats(room.capacity)},(_,i)=>[i+1,i+1+' 名'])],options.wolves)+'</label><label>討論時間'+select('netDiscuss',seconds,options.discuss)+'</label><label>投票時間'+select('netVote',seconds,options.vote)+'</label><label>暗殺冷卻'+select('netKill',[20,25,30,40].map(v=>[v,v+' 秒']),options.kill)+'</label>':'<span>AI '+({easy:'簡單',normal:'普通',hard:'困難'}[options.difficulty]||'普通')+'</span><span>狼人 '+(options.wolves||'自動')+'</span><span>討論 '+options.discuss+' 秒</span><span>投票 '+options.vote+' 秒</span><span>暗殺 '+options.kill+' 秒</span>')+'</div>'+(isHost&&room.roster.length>=4?'<div class="tempoSuggestion"><div><strong>'+room.roster.length+' 人建議節奏</strong><small>'+(recommended.wolves===4?'4 狼 · 開場保護 30 秒':'自動狼人')+' · 討論 '+recommended.discuss+' 秒 · 投票 '+recommended.vote+' 秒 · 暗殺 '+recommended.kill+' 秒</small></div><button id="netTempo" class="netSecondary" '+(disabled?'disabled':'')+'>套用建議</button></div><div class="tempoSuggestion"><div><strong>探索友善</strong><small> '+explore.wolves+' 狼 · 暗殺 '+explore.kill+' 秒 · 討論 '+explore.discuss+' 秒</small></div><button id="netExploreTempo" class="netSecondary" '+(disabled?'disabled':'')+'>套用探索</button></div><div class="tempoSuggestion"><div><strong>實戰試驗</strong><small> '+trial.wolves+' 狼 · 暗殺 '+trial.kill+' 秒 · 討論 '+trial.discuss+' 秒</small></div><button id="netTrialTempo" class="netSecondary" '+(disabled?'disabled':'')+'>套用試驗</button></div>':'')+(invalidWolves?'<p class="settingsWarning">目前人數不足以配置指定狼人數量。</p>':'')+'</section>':'';
  const rulesHTML=lobby?'<section class="roomSettings"><strong>進階規則（選用）</strong><div class="rulesGrid">'+(isHost?'<label>特殊職業'+select('netAdvanced',[[0,'經典'],[1,'基礎 · 6 人以上'],[2,'擴充 · 8 人以上']],room.expert?2:+rules.advanced)+'</label><label>隨機事件'+select('netEvents',[[0,'關閉'],[1,'開啟']],+rules.events)+'</label><label>短距離衝刺'+select('netMobility',[[0,'關閉'],[1,'開啟 · 全員']],+!!room.mobility)+'</label><label>快捷訊號'+select('netSignals',[[1,'開啟'],[0,'關閉']],+!!room.quickSignals)+'</label>':'<span>職業：'+(room.expert?'擴充':rules.advanced?'基礎':'經典')+'</span><span>事件：'+(rules.events?'開啟':'關閉')+'</span><span>衝刺：'+(room.mobility?'開啟':'關閉')+'</span><span>訊號：'+(room.quickSignals?'開啟':'關閉')+'</span>')+'</div>'+(room.expert?'<p class="netNote">8 人加入偵察員，10 人再加入通訊員。</p>':'')+'<p class="netNote">淘汰後可收集私人星光碎片，不影響陣營勝負。</p>'+(invalidAdvanced?'<p class="settingsWarning">特殊職業人數不足（基礎 6 人，擴充 8 人）。</p>':'')+'</section>':'';
  const blockers=lobby?startBlockers(room):[];
  const key=JSON.stringify([pendingAction?.id,accessRequired,rules,room.mobility,room.expert,room.quickSignals,room.code,room.phase,room.capacity,room.roster,options,me.ready,isHost,connected,resumePending,busy]);if(key===renderKey&&!force)return;renderKey=key;
  const identity=room.code+':'+room.epoch+':'+room.phase,view=roomViewIdentity===identity?viewPosition(content,['netDialog','netRoster']):null;roomViewIdentity=identity;
  $('netTitle').textContent=lobby?'等待船員準備':'連線探索中';$('netClose').disabled=lobby;
  content.innerHTML='<div class="netInfo"><div><div class="tiny">房間代碼</div><div class="roomCode">'+room.code+'</div></div><div class="netInviteActions"><button id="netCopy" class="netCopy">複製房號</button>'+(lobby?'<button id="netInvite" class="netCopy">複製邀請連結</button>':'')+'</div></div><div class="netNote">'+online+' / '+room.capacity+' 人在線　·　'+humans+' 真人 / '+botCount+' AI　·　'+ready+' 已準備'+(connected&&!resumePending?'　·　<span class="netOnline">連線正常</span>':'　·　<span class="netOffline">'+(offline?'網路已離線':accessRequired?'需重新驗證網站存取權':resumePending?'恢復同步中':'重連中')+'</span>')+'</div>'+(['addBot','fillBots'].includes(pendingAction?.action)&&pendingAction.epoch===room.epoch?'<p class="netNote actionPending">上一個電腦席位操作待確認；可等待同步或再次按原按鈕確認。</p>':'')+(lobby&&room.characterMode?'<div class="netWaitingSplit"><div class="netWaitingRoster">':'')+'<div id="netRoster" class="netRoster">'+room.roster.map(p=>'<div class="netCrew"><canvas class="crewIcon remakeRosterAvatar" id="rosterLook-'+p.id+'" width="104" height="112" aria-hidden="true"></canvas><div class="crewText"><div class="crewName">'+escape(p.name)+(p.id===me.id?'（你）':'')+'</div><div class="crewState '+(p.online&&p.ready?'ready':'')+'">'+(p.host?'房主 · ':p.bot?'電腦 · ':'')+(!p.online?'暫時離線':lobby?(p.ready?'✓ 已準備':'等待準備'):p.reported?'已通報':'探索中')+'</div></div>'+(lobby&&isHost&&p.bot?'<button id="removeBot-'+p.id+'" class="botRemove" aria-label="移除 '+escape(p.name)+'" '+(disabled?'disabled':'')+'>×</button>':'')+'</div>').join('')+'</div>'+(lobby?'<p class="netNote">本局普通視野：'+(room.roster.length>=11?'5.4':room.roster.length>=7?'6.0':'6.6')+' 格（依開局人數；幽靈及特殊效果另計）</p>':'')+(lobby&&room.characterMode?'</div>':'')+lookHTML+(lobby&&room.characterMode?'</div>':'')+settingsHTML+rulesHTML+(lobby?'<p id="netStartHint" class="startHint '+(blockers.length?'':'startReady')+'" role="status">'+(blockers.length?'開局條件：'+blockers.map(escape).join('；'):(isHost?'✓ 所有開局條件已符合，可以開始遊戲':'✓ 所有開局條件已符合，等待房主開始'))+'</p>':'')+'<div class="netButtons">'+(lobby?'<button id="netReady" class="netSecondary" '+(!usable()||busy?'disabled':'')+'>'+(me.ready?'取消準備':'準備')+'</button>'+(isHost?'<button id="netStart" class="netPrimary" '+(blockers.length?'disabled':'')+'>開始遊戲</button>':''):'<button id="netBackGame" class="netPrimary">繼續探索</button>'+(isHost?'<button id="netReturn" class="netSecondary" '+(!usable()||busy?'disabled':'')+'>返回等待室</button>':''))+'<button id="netLeave" class="netDanger" '+(busy?'disabled':'')+'>離開房間</button></div><p class="netNote">'+(lobby?'至少 2 人（含 AI 至少 4 人），所有真人準備後即可開始。':'任務隨機分配、監控、破壞、秘密投票及正式勝負判定已開放。')+'</p><button id="netRoomReport" class="netLink">複製封測回報</button>';
  $('netCopy').onclick=async()=>{try{await navigator.clipboard.writeText(room.code);message('房號已複製')}catch{message('房號：'+room.code+'（可長按選取）')}};
  $('netRoomReport').onclick=copyNetReport;
  for(const p of room.roster){const avatar=$('rosterLook-'+p.id);if(avatar)outfitPreview(avatar,p.color,validOutfit(p.outfit),validLook(p.look));}
  if(lobby){$('netInvite').onclick=async()=>{const origin=globalThis.location?.origin;if(!origin||!/^[A-HJ-NP-Z2-9]{6}$/.test(room.code)){message('請複製房號並分享遊戲網址。');return}const link=origin+(gameBase?gameBase+'/':'/')+'#room='+room.code;const ok=await copyReport(link);if(state?.room?.code!==room.code)return;message(ok?'邀請連結已複製（需具有網站存取權）。':link+'（請長按選取複製）')};if(room.characterMode){if(characterRoom!==room.code){characterRoom=room.code;characterOpen=false}const root=$('netCharacterPicker');if(globalThis.SWCharacterPicker)SWCharacterPicker.render(root,room,me,(characterId,expectedCharacterId)=>act('selectCharacter',{characterId,expectedCharacterId}),{base:gameBase,disabled,open:characterOpen,onToggle:v=>{characterOpen=v}});else root.textContent='選角介面載入失敗，請重新整理頁面。'}else{outfitPreview($('netLookPreview'),me.color,validOutfit(me.outfit),validLook(me.look));$('netCustomLook').onclick=()=>openCustomWardrobe(me,async changes=>await act('appearance',changes));}$('netReady').onclick=()=>act('ready',{ready:!me.ready});if(isHost){$('netStart').onclick=()=>{if(state?.room.phase==='lobby'&&state.me.host&&!startBlockers(state.room).length)return act('start')};if(room.roster.length>=4){$('netTempo').onclick=()=>act('settings',{...options,...recommended});$('netExploreTempo').onclick=()=>act('settings',{...options,...explore});$('netTrialTempo').onclick=()=>act('settings',{...options,...trial})}$('netAddBot').onclick=()=>act('addBot');$('netFillBots').onclick=()=>act('fillBots');$('netAdvanced').onchange=()=>act('rules',{...rules,advanced:$('netAdvanced').value!=='0',expert:$('netAdvanced').value==='2'});$('netEvents').onchange=()=>act('rules',{...rules,events:$('netEvents').value==='1'});$('netMobility').onchange=()=>act('rules',{...rules,mobility:$('netMobility').value==='1'});$('netSignals').onchange=()=>act('rules',{...rules,quickSignals:$('netSignals').value==='1'});for(const p of room.roster.filter(p=>p.bot))$('removeBot-'+p.id).onclick=()=>act('removeBot',{target:p.id});
   for(const [field,setting,numeric] of [['netDifficulty','difficulty',false],['netWolfCount','wolves',true],['netDiscuss','discuss',true],['netVote','vote',true],['netKill','kill',true]])$(field).onchange=()=>act('settings',{...options,[setting]:numeric?Number($(field).value):$(field).value});
  }}
  else{$('netBackGame').onclick=hidePanel;if(isHost)$('netReturn').onclick=()=>act('return');}
  $('netLeave').onclick=()=>act('leave');restorePosition(view);
 }
 async function copyNetReport(){const report=playtestReport(),ok=await copyReport(report);message(ok?'已複製匿名封測資訊。':report+'（請長按選取複製）')}
 async function joinOrCreate(action){
  if(busy)return;const name=$('netName').value.trim();if(!name){message('請先輸入暱稱');return}
  const data=action==='create'?{name,capacity:+$('netCapacity').value,outfit:prefs.outfit,look:prefs.look}:{name,code:$('netCodeInput').value.trim().toUpperCase(),outfit:prefs.outfit,look:prefs.look};
  if(action==='join'&&!/^[A-HJ-NP-Z2-9]{6}$/.test(data.code)){message('請輸入正確的六碼房號');return}
  const token=globalThis.crypto?.randomUUID?.();if(!token){message('目前瀏覽器不支援安全房間憑證，請使用現代瀏覽器。');return}
  pendingEnter={action,data,token};storageSet(PENDING_KEY,JSON.stringify(pendingEnter));storageSet(NAME_KEY,name);return attemptEntry();
 }
 async function attemptEntry(){
  if(busy||session||!pendingEnter)return;if(!foreground()){render(true);message('網路恢復並回到遊戲後，請重新確認入房。');return}const entry=pendingEnter,g=generation,ticket=resumeSerial;busy=true;render(true);message('正在確認房間連線…');
  try{const result=await api(entry.action,entry.data,entry.token);if(g!==generation||pendingEnter!==entry)return;
   generation++;busy=false;session={token:result.token,code:result.room.code};storageSet(KEY,JSON.stringify(session));pendingEnter=null;storageSet(PENDING_KEY,null);seq=0;clearInvite();resumePending=ticket!==resumeSerial||!foreground();apply(result,{force:true});message('');render(true);schedule(resumePending&&foreground()?1:300);
  }catch(e){if(g!==generation)return;if(e.status===429){message((e.message||'目前連線繁忙')+'。已保留原本入房識別，請稍候再按重新確認。')}else if(e.status>=400&&e.status<500&&e.key!=='access_required'&&e.status!==401){pendingEnter=null;storageSet(PENDING_KEY,null);message(e.message||'無法加入房間')}else message(e.status===401?'網站存取權需重新驗證，已保留建房或入房請求。':'連線結果尚未確認。請按重新確認，不需再次建立房間。')}
  finally{if(g===generation){busy=false;render(true)}}
 }
 async function act(action,data={}){
  if(!session||busy||(!foreground()&&action!=='leave'))return false;busy=true;clearTimeout(pollTimer);status();render(true);
  const g=generation,expectedEpoch=state?.room.epoch,expectedPhase=state?.room.phase,expectedCode=state?.room.code,expectedMeeting=state?.room.meeting?.id??null;let actionTicket=resumeSerial,op=null;
  try{
   if(inFlight)await inFlight.catch(()=>{});
   if(!session||g!==generation)return false;
   if(!usable()&&action!=='leave'){toast('正在重連，請稍後再試');return false}
   if(['hatch','task','kill','report','repair','emergency','skill','boost','scout','signal','ghost'].includes(action)&&!await syncOnce(false)){toast('請等待重新同步');return false}
   if(!session||g!==generation)return false;
   if(action!=='leave'&&!usable()){toast('請等待前景同步完成');return false}
   if(action!=='leave'&&(state?.room.epoch!==expectedEpoch||state?.room.phase!==expectedPhase||state?.room.code!==expectedCode||(state?.room.meeting?.id??null)!==expectedMeeting)){toast('對局已更新，請重新操作');return false}
   actionTicket=resumeSerial;op=prepareAction(action,data,expectedEpoch);const result=await api(action,{...data,epoch:state?.room.epoch,...(op?{requestId:op.id}:{})});
   if(g!==generation)return false;
   if(action==='leave'){clearSession(false);if(globalThis.location?.search?.includes('pw-room=1'))globalThis.location.assign('/');else toast('已離開房間，返回單人探索');return true}
   if(actionTicket!==resumeSerial||!foreground()){resumePending=true;return false}
   if(op&&pendingAction===op)rememberAction(null);apply(result,{force:action==='hatch'||action==='return'||action==='start'});message('');return true;
  }catch(e){if(g!==generation)return false;if(action!=='leave'&&(actionTicket!==resumeSerial||!foreground())){resumePending=true;return false}if(e.key==='session_expired'){clearSession(true);message('房間連線已失效。')}else if(action==='leave'){clearSession(false);toast('已返回單人探索；如果未能通知伺服器，房間會將你標為離線。');return true}else if(!e.status||e.status>=500||e.status===401||e.status===429||e.key==='invalid_response'){if(!$('modal').hidden)closeModal();error(e);toast(accessRequired?'請重新驗證網站存取權，已保留本機重連資料。':'操作結果待同步，正在重連')}else{if(op&&pendingAction===op)rememberAction(null);message(e.message||'連線失敗');toast(e.message||'連線失敗')}return false}
  finally{if(g===generation)busy=false;if(session&&g===generation){render(true);if(meetingActive())showMeeting(state.room.meeting);if(state?.room.result)showResult(state.room.result);teamHUD();status();schedule(resumePending||document.hidden?pollDelay():180)}}
 }
 function capture(p){if(!session||!usable()||state?.room.phase!=='playing'||busy||meetingActive()||revealing)return;
  const first=trail.length===0,anchor=pendingBatch.at(-1)||state.me;
  if(!SWNavigation.appendTrail(trail,anchor,p.x,p.y))return;
  if(first&&!inFlight&&pollAt){const wait=Math.max(45,180-(performance.now()-lastPollStarted));if(pollAt-performance.now()>wait)schedule(wait)}
 }
 function predictionFull(){if(!state)return false;if(trail.length>=36)return true;let d=0,prev=state.me;for(const p of [...pendingBatch,...trail]){d+=Math.hypot(p.x-prev.x,p.y-prev.y);prev=p}return d>3.5}
 // Visual coordinates never extend beyond the latest visible server sample.
 function renderRemotes(){return [...remote.values()]}
 function interpolate(dt){
  for(const r of remote.values()){
   const v=r.track;v.step(dt,SWNavigation);r.x=v.x;r.y=v.y;r.moving=v.moving;r.face=v.face;
   if(v.snapped){globalThis.RemakePresentation?.forgetMotion(r.id);v.snapped=false}
  }
  tickHUD()
 }
 globalThis.SpaceNet={active:()=>!!session,visualAvailable:()=>playing()&&usable()&&!meetingActive()&&!revealing&&!shown,diagnostics:()=>session?{mode:'多人',connection:connectionLabel(),ping:usable()?ping:null,failures,syncRequests,failedRequests,recoveries,recoveredActions,pendingAction:!!pendingAction,corrections,queuedPoints:trail.length+pendingBatch.length,...pace.metrics()}:{mode:'自由探索'},canMove:()=>!shown&&!revealing&&!meetingActive()&&(!session||(usable()&&!busy&&!predictionFull()&&state?.room.phase==='playing')),blocked:()=>shown||revealing||meetingActive()||!!session&&(!usable()||busy||state?.room.phase!=='playing'),remotes:renderRemotes,bodies:()=>[...bodyMap.values()],canTask,canHatch,killTarget,reportable,capture,interpolate,moveSpeed,boost,openSignals,sightRadius,repairNodes,repairable,openRepair,damageState:()=>{const r=state?.room,s=r?.sabotage,pause=meetingActive();return {faults:r?.stationFaults??0,sabotage:s??null,critical:r?.result?.reason==='critical',scope:'net:'+generation+':'+(r?.code||'wait')+':'+(r?.epoch??-1)+':'+(r?.phase==='lobby'?'lobby':'match'),remaining:s?.state==='active'?Math.max(0,(s.deadline-serverTime()-(pause?Math.max(0,r.meeting.until-serverTime()):0))/1000):null,paused:!!pause}},terminalNearby,callMeeting,terminalAvailable:canEmergency,monitorNearby,monitorAvailable,openMonitor,modalClosed:()=>{openRepairId=null;openRepairNode=null;monitorOpen=false;monitorKey=''},
  kill:async()=>{if(!wolfActions()||!usable()||cooldown()>0||meetingActive()||revealing)return;const target=killTarget();if(!target){toast('請靠近可暗殺的船員');return}if(await act('kill',{target:target.id})){if(state.blocked){toast('目標的護盾抵擋了暗殺');cue('repair')}else{toast('暗殺成功 · 冷卻 '+(state.room.settings?.kill||25)+' 秒');flashImpact('kill',target);cue('kill')}roleHUD(true)}},
  ghostMask:()=>playing()&&!meetingActive()&&!state.me.alive?state.me.ghostMask??0:null,collectGhost:async n=>{if(await act('ghost',{node:n.id})){toast('星光碎片 +1');cue('task')}},
  report:async b=>{if(await act('report',{bodyId:b.id})){near=null;toast('已通報失訊船員');cue('meeting')}},
  finishTask:async t=>{const version=modalVersion,epoch=state?.room.epoch;if(!await act('task',{type:t.type}))return false;if(state?.room.epoch===epoch){if(modalVersion===version&&!$('modal').hidden)closeModal();near=null;$('interact').disabled=true;$('interact').classList.remove('ready');$('hint').textContent='WASD / 方向鍵 移動　·　E 互動';toast((isWolf()?'偽裝任務完成：':'任務完成：')+t.name);globalThis.RemakeFX?.confirmed(t);cue('task')}return true},
  useHatch:async t=>{if(await act('hatch',{id:t.id,room:t.room})){closeModal();toast('已抵達 '+t.dest.room);beep(670)}}};
 function retryConnection(){if(session&&!usable()&&foreground()&&!busy&&!inFlight)schedule(1)}
 for(const id of ['networkRetry','netRetry','meetingRetry','resultRetry'])$(id).onclick=retryConnection;
 // Background/BFCache/network changes are barriers. Never replay unconfirmed moves,
 // votes or skills; after a wake use a fresh, empty-trail authoritative snapshot.
 function invalidateSync(clearScene=true){
  clock.reset();
  resumeSerial++;resumePending=true;syncController?.abort();pendingBatch=[];trail=[];clearInputs();
  if(clearScene){remote.clear();bodyMap.clear();if(monitorOpen)renderMonitor(null)}
  status();if(state){roleHUD(true);emergencyHUD(true);skillHUD();boostHUD();signalHUD()}if(shown)render(true);if(meetingActive())showMeeting(state.room.meeting);if(state?.room.result)showResult(state.room.result);
 }
 function entryTransition(){resumeSerial++;if(shown&&pendingEnter&&!busy)render(true)}
 function wake(){if(!session){entryTransition();return}failures=0;invalidateSync();if(foreground()&&!busy&&!inFlight)schedule(1)}
 window.addEventListener?.('offline',()=>{offline=true;if(!session){entryTransition();return}hadOutage=true;connected=false;clearTimeout(pollTimer);pollAt=0;invalidateSync()});
 window.addEventListener?.('online',()=>{offline=false;wake()});
 window.addEventListener?.('pagehide',()=>{pageFrozen=true;clearTimeout(pollTimer);pollAt=0;if(session)invalidateSync();else entryTransition()});
 window.addEventListener?.('pageshow',event=>{if(!pageFrozen&&!event?.persisted)return;pageFrozen=false;offline=globalThis.navigator?.onLine===false;wake()});
 document.addEventListener?.('visibilitychange',()=>{
  if(!session){entryTransition();return}
  if(document.hidden){invalidateSync();if(!busy&&!inFlight)schedule(pollDelay())}
  else wake();
 });
 $('emergencyCall').onclick=callMeeting;$('monitorButton').onclick=openMonitor;
 $('voteSkip').onclick=()=>{const m=state?.room.meeting;if(m)chooseVote(m.id,'skip')};
 $('voteConfirm').onclick=async()=>{const m=state?.room.meeting;if(voteOpen(m)&&selectedVote&&voteTarget(selectedVote)&&await act('vote',{meetingId:m.id,target:selectedVote})){selectedVote=null;showMeeting(state.room.meeting)}};
 $('chatInput').oninput=saveDraft;
 $('chatInput').oncompositionstart=()=>{chatComposing=true};
 $('chatInput').oncompositionend=()=>{chatComposing=false;saveDraft()};
 $('chatInput').onblur=()=>{chatComposing=false;saveDraft()};
 $('chatInput').onkeydown=e=>{if(e.key==='Enter'&&(chatComposing||e.isComposing||e.keyCode===229))chatIMEUntil=performance.now()+180};
 $('meetingChat').onscroll=()=>{if(chatAtBottom($('meetingChat')))$('chatLatest').hidden=true};
 $('chatLatest').onclick=showLatestChat;
 $('chatForm').onsubmit=async e=>{e?.preventDefault();if(chatComposing||e?.isComposing||performance.now()<chatIMEUntil)return;const r=state?.room,m=r?.meeting,text=$('chatInput').value.trim();if(!text||!m||!state.me.alive||m.stage==='result')return;saveDraft();if(mayChat(m)&&await act('chat',{meetingId:m.id,text})&&state?.room.code===r.code&&state.room.epoch===r.epoch&&state.room.meeting?.id===m.id)clearSentDraft(r,m,text)};
 $('resultReturn').onclick=()=>act('return');$('resultLeave').onclick=()=>act('leave');
 $('sabotageButton').onclick=openSabotage;$('killButton').onclick=()=>globalThis.SpaceNet.kill();$('roleContinue').onclick=dismissRole;$('netButton').onclick=()=>{message('');showPanel()};$('netClose').onclick=hidePanel;status();
 try{const saved=JSON.parse(storageGet(KEY)||'null');if(saved&&typeof saved.token==='string'&&typeof saved.code==='string'){session=saved;storageSet(PENDING_KEY,null);
  try{const op=JSON.parse(storageGet(ACTION_KEY)||'null');if(op&&requestIdPattern.test(op.id)&&['chat','addBot','fillBots'].includes(op.action)&&Number.isSafeInteger(op.epoch)&&op.code===saved.code&&op.data&&typeof op.data==='object'&&(['addBot','fillBots'].includes(op.action)||typeof op.data.meetingId==='string'&&typeof op.data.text==='string'))pendingAction=op;else storageSet(ACTION_KEY,null)}catch{storageSet(ACTION_KEY,null)}
  restore=true;shown=true;panel.hidden=false;render(true);message('連線中…');status();schedule(1)}
  else{const pending=JSON.parse(storageGet(PENDING_KEY)||'null');if(pending&&['create','join'].includes(pending.action)&&typeof pending.token==='string'&&typeof pending.data?.name==='string'){pendingEnter=pending;shown=true;panel.hidden=false;render(true);setTimeout(()=>{if(shown&&!session&&pendingEnter)return attemptEntry()},1)}}}catch{storageSet(KEY,null);storageSet(PENDING_KEY,null)}
 if(!session&&!pendingEnter&&invitedRoom){showPanel();message('已帶入邀請房號，輸入暱稱並按加入房間。')}
})();

