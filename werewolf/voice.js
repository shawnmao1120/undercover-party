
/* V1.1.3 Final: bounded microphone permission, cancellation and stale stream cleanup; RC1 signaling guards retained. */
window.WolfVoice=(()=>{
 const $=id=>document.getElementById(id),peers=new Map(),members=new Map(),prefs=new Map();
 let narrationH=false,narratorKeyH='',narratorVolume=.65,narratingK=false;try{narrationH=localStorage.getItem('wolfNarrationH')==='on';let v=localStorage.getItem('wolfNarratorVolumeK');if(v!==null&&Number.isFinite(+v))narratorVolume=Math.max(0,Math.min(1,+v))}catch(e){}
 let game=null,session='',stream=null,enabled=false,starting=false,intent=false,suspended=false,scope=null,canSpeak=false,label='尚未開局',rev=-1,match='',ack=0,timer=0,loopBusy=false,epoch=0,serial=0,lastError='',speaker=null,publicSpeech=false,renderKey='';
 let mode='toggle',master=1,held=null;try{mode=localStorage.getItem('wolfVoiceModeJ')==='hold'?'hold':'toggle';let x=localStorage.getItem('wolfVoiceMasterJ');if(x!==null&&Number.isFinite(+x))master=Math.max(0,Math.min(1,+x))}catch(e){}
 let micInterrupted=false,micFallbackBlocked=false,micDeviceEnded=false;
 const peerState=pc=>pc.connectionState||({completed:'connected',checking:'connecting'}[pc.iceConnectionState]||pc.iceConnectionState||'new');
 let audioCtx=null,micMeter=null,testStream=null,testMeter=null,testUntil=0,testEpoch=0,activityTimer=0,lastStats=0;const peerUI=new Map(),speaking=new Set();
 function meterFor(media){if(!media||!audioCtx)return null;try{let source=audioCtx.createMediaStreamSource(media),analyser=audioCtx.createAnalyser();analyser.fftSize=256;source.connect(analyser);return {source,analyser,data:new Uint8Array(analyser.fftSize),until:0}}catch(e){return null}}
 function disconnectMeter(m){try{m?.source.disconnect();m?.analyser.disconnect()}catch(e){}}
 function prepareMeter(){try{let C=window.AudioContext||window.webkitAudioContext;if(C&&!audioCtx)audioCtx=new C();audioCtx?.resume().catch(()=>{})}catch(e){}}
 function level(m,now){if(!m||audioCtx?.state!=='running')return 0;m.analyser.getByteTimeDomainData(m.data);let sum=0;for(let v of m.data)sum+=((v-128)/128)**2;let rms=Math.sqrt(sum/m.data.length);if(rms>.028)m.until=now+350;return Math.min(100,Math.round(rms*400))}
 function participantName(id){let i=game?.players?.findIndex(p=>p.id===id)??-1;return i>=0?(i+1)+' 號 '+game.players[i].name:'玩家'}
 function paintRings(){
  const audible=enabled&&!suspended&&leaseOK()&&scope?new Set([...speaking].filter(id=>id===game?.me?localMic():members.has(id)&&peers.has(id)&&!peers.get(id).audio.muted&&!peers.get(id).playBlocked&&peers.get(id).audio.volume!==0)):new Set();
  for(let n of document.querySelectorAll?.('[data-voice-seat]')||[])n.classList.toggle('voice-i-speaking',audible.has(n.dataset.voiceSeat));
  for(let [id,rows] of peerUI)for(let ui of rows){ui.row.classList.toggle('voice-peer-active108',audible.has(id));let activity=audible.has(id)?'正在說話':'';if(ui.activity.textContent!==activity)ui.activity.textContent=activity}
  const names=[...audible].map(id=>id===game?.me?'你':participantName(id));
  const text=names.length?'正在說話：'+names.join('、'):'';
  for(let id of ['voiceActivityH','voiceActivityModalH']){let n=$(id);if(n){n.hidden=!text;if(n.textContent!==text)n.textContent=text}}
 }
 // The turn indicator is public game state, separate from detected audio.
 function updateTurnClock(s,left){
  let g=s?.werewolf,stage=g?.stage,who=stage==='discussion'?g.day?.speaker:stage==='last_words'?g.day?.exiled:null;
  let player=who?s.players?.find(p=>p.id===who):null,own=!!who&&who===s.me,seconds=Math.max(0,Math.ceil(Number(left)||0));
  let label=player?(own?(stage==='last_words'?'你的遺言':'輪到你發言'):(player.name+(stage==='last_words'?' 的遺言':' 發言中')))+' · '+seconds+' 秒':'';
  for(let id of ['voiceTurnH','voiceTurnModalH']){let n=$(id);if(!n)continue;n.hidden=!label;if(n.textContent!==label)n.textContent=label;n.classList.toggle('voice-turn-urgent108',!!label&&own&&seconds<=10&&seconds>0)}
 }
 function clearRings(){speaking.clear();paintRings()}
 // Native getUserMedia cannot be aborted portably. Cancel the UI wait immediately,
 // keep a bounded count until the browser settles, and destroy every late stream.
 const MIC_PERMISSION_MS=25000,MAX_PENDING_MIC=2,micWaits=new Map();let nativeMicPending=0;
 function stopMicTracksRC2(media){for(const t of media?.getTracks?.()||[]){try{t.stop()}catch(_){}}}
 function cancelMicWaitRC2(kind){micWaits.get(kind)?.cancel()}
 function acquireMicRC2(kind,constraints,valid){
  if(nativeMicPending>=MAX_PENDING_MIC)return Promise.reject(Error('尚有麥克風權限視窗未處理，請完成或關閉後再試'));
  cancelMicWaitRC2(kind);
  return new Promise((resolve,reject)=>{
   let active=true,timeout=0;const finish=(error,media)=>{
    if(!active){stopMicTracksRC2(media);return}
    active=false;clearTimeout(timeout);if(micWaits.get(kind)===wait)micWaits.delete(kind);
    if(error||!valid()){stopMicTracksRC2(media);reject(error||Error('麥克風請求已取消'));return}resolve(media)
   };
   const wait={cancel:()=>finish(Error('麥克風請求已取消'))};
   micWaits.set(kind,wait);timeout=setTimeout(()=>finish(Error('等待麥克風權限逾時，請確認瀏覽器權限後重試')),MIC_PERMISSION_MS);
   nativeMicPending++;
   let native;try{native=navigator.mediaDevices.getUserMedia(constraints)}catch(e){nativeMicPending--;finish(e);return}
   Promise.resolve(native).then(media=>{nativeMicPending--;finish(null,media)},error=>{nativeMicPending--;finish(error||Error('無法取得麥克風'))})
  })
 }
 function endTest(){testEpoch++;cancelMicWaitRC2('test');disconnectMeter(testMeter);testMeter=null;if(testStream){for(let t of testStream.getTracks())t.stop();testStream=null}testUntil=0;if(!enabled&&!starting){try{audioCtx?.close().catch(()=>{})}catch(e){}audioCtx=null}$('voiceTestI').textContent='測試麥克風（僅自己）';$('voiceTestStatusI').textContent='測試不會傳送聲音';$('voiceMeterI').style.width='0%';draw()}
 async function testMic(){if(testStream||testUntil){endTest();return}if(starting||document.hidden||pauseReasons.size)return;if(!navigator.mediaDevices?.getUserMedia){$('voiceTestStatusI').textContent='瀏覽器不支援麥克風測試';return}intent=false;held=null;cancelNarratorK();syncMedia();prepareMeter();let id=++testEpoch;testUntil=Date.now()+MIC_PERMISSION_MS+1000;startActivity();draw();$('voiceTestI').textContent='停止測試';$('voiceTestStatusI').textContent='等待麥克風權限…';try{let media=await acquireMicRC2('test',{audio:{echoCancellation:true,noiseSuppression:true},video:false},()=>id===testEpoch&&!document.hidden&&!pauseReasons.size);if(id!==testEpoch||document.hidden||pauseReasons.size){stopMicTracksRC2(media);return}if(!media.getAudioTracks().some(t=>t.readyState!=='ended')){stopMicTracksRC2(media);throw Error('找不到可用麥克風')}testStream=media;testMeter=meterFor(media);testUntil=Date.now()+15000;$('voiceTestStatusI').textContent=testMeter?'請說話，音量條應隨聲音變動（15 秒）':'已取得麥克風，但此瀏覽器無法顯示音量';startActivity()}catch(e){if(id===testEpoch){endTest();$('voiceTestStatusI').textContent='無法取得麥克風：'+String(e.message||e)}}}
 // Quality uses same-stream interval deltas, never lifetime loss or stale
 // counters after track replacement. Jitter is in seconds per WebRTC stats.
 function qualitySample(report,previous=new Map()){
  let pair=null,next=new Map(),received=0,lost=0,hasDelta=false,jitter=null;
  const nonneg=x=>Number.isFinite(x)&&x>=0;
  report.forEach(x=>{if(x.type==='transport'&&x.selectedCandidatePairId){let q=report.get(x.selectedCandidatePairId);if(q?.state==='succeeded')pair=q}});
  report.forEach(x=>{
   if(!pair&&x.type==='candidate-pair'&&x.state==='succeeded'&&x.nominated)pair=x;
   if(x.type!=='inbound-rtp'||(x.kind!=='audio'&&x.mediaType!=='audio'))return;
   if(nonneg(x.jitter))jitter=Math.max(jitter??0,x.jitter);
   if(!nonneg(x.packetsReceived)||!Number.isFinite(x.packetsLost))return;
   const k=x.id??x.ssrc;if(k==null)return;let old=previous.get(k);
   next.set(k,{received:x.packetsReceived,lost:x.packetsLost});
   if(old&&x.packetsReceived>=old.received&&x.packetsLost>=old.lost){let n=x.packetsReceived-old.received,l=x.packetsLost-old.lost;if(n+l>0){received+=n;lost+=l;hasDelta=true}}
  });
  let ms=nonneg(pair?.currentRoundTripTime)?Math.round(pair.currentRoundTripTime*1000):null,loss=hasDelta?Math.round(100*lost/(received+lost)):null,jit=jitter===null?null:Math.round(jitter*1000);
  let grade=ms===null&&loss===null&&jit===null?'品質資料暫無':(ms>350||loss>8||jit>60?'不穩':ms>180||loss>3||jit>30?'普通':'良好');
  return {next,text:grade+(ms===null?'':' · '+ms+'ms')+(loss===null?'':' · 遺失 '+loss+'%')+(jit===null?'':' · 抖動 '+jit+'ms')};
 }
 function invalidateQuality(p){p.statsVersion=(p.statsVersion||0)+1;p.lastPkt=new Map();p.quality='等待品質資料';for(let ui of peerUI.get(p.id)||[])ui.quality.textContent=p.quality}
 async function stats(p){
  if(p.statsBusy||(p.statsPending||0)>=2||!p.pc.getStats||peerState(p.pc)!=='connected')return;
  let version=p.statsVersion||0,timeout;p.statsBusy=true;
  try{
   let raw=Promise.resolve(p.pc.getStats());p.statsPending=(p.statsPending||0)+1;const settled=()=>{p.statsPending--};raw.then(settled,settled);
   let r=await Promise.race([raw,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('stats timeout')),2200)})]);
   if(!isCurrent(p)||peerState(p.pc)!=='connected'||(p.statsVersion||0)!==version)return;
   let sample=qualitySample(r,p.lastPkt);p.lastPkt=sample.next;p.quality=sample.text;
   for(let ui of peerUI.get(p.id)||[])ui.quality.textContent=p.quality;
  }catch(e){if(isCurrent(p)&&(p.statsVersion||0)===version)invalidateQuality(p)}
  finally{clearTimeout(timeout);p.statsBusy=false}
 }
 function startActivity(){if(activityTimer)return;activityTimer=setTimeout(activityTick,160)}
 function activityTick(){activityTimer=0;if(document.hidden){suspend('hidden');return}let now=Date.now();if(testUntil&&now>=testUntil)endTest();if(enabled&&!suspended&&authorityAt!==null&&!leaseOK()){authorityAt=null;needsRenew=true;intent=false;held=null;dropAll();lastError='語音授權逾時，已靜音等待同步';syncMedia()}speaking.clear();let vol=0;if(testStream)vol=level(testMeter,now);else if(localMic()){vol=level(micMeter,now);if(micMeter?.until>now)speaking.add(game.me)}
  for(let p of peers.values())if(!p.audio.muted&&!p.playBlocked&&p.audio.volume!==0&&peerState(p.pc)==='connected'){level(p.meter,now);if(p.meter?.until>now)speaking.add(p.id)}
  if(speaking.size){cancelNarratorK();window.WolfFX?.quietAudio?.()}paintNarrator109();$('voiceMeterI').style.width=vol+'%';paintRings();if(now-lastStats>=3000){lastStats=now;for(let p of peers.values())stats(p)}if(enabled&&!suspended||testUntil)startActivity()
 }
 // Fail closed even if a media peer survives a stalled signaling request.
 // This is a client-side safety guard, not a server-side media relay.
 const pauseReasons=new Set();let authorityAt=null,authorityMono=null,needsRenew=false,ownGeneration=0,missingOfferAt=null,retryFailures=0;const LEASE_MS=4500,PEER_REPAIR_MS=15000,DISCONNECT_GRACE_MS=6000,MAX_ICE_BUFFER=72;
 // A browser API can remain pending even after abort/close. Bound the
 // entire operation (including parsing), not just its underlying request.
 async function deadline(task,ms,onTimeout=()=>{}){
  let timeout;
  try{return await Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timeout=setTimeout(()=>{try{onTimeout()}finally{reject(Error('語音操作逾時'))}},ms)})])}
  finally{clearTimeout(timeout)}
 }
 async function rtc(p,task){
  if(!isCurrent(p))throw Error('語音連線已更新');
  try{let result=await deadline(()=>{if(!isCurrent(p))throw Error('語音連線已更新');return task()},2500);if(!isCurrent(p))throw Error('語音連線已更新');return result}
  catch(e){if(isCurrent(p)){drop(p.id);lastError='語音協商中斷，嘗試重連';syncMedia()}throw e}
 }
 const monoNow=()=>typeof window.performance?.now==='function'?window.performance.now():null;
 const withinLease=(wall,mono)=>{let elapsed=Date.now()-wall,m=monoNow(),delta=m===null||mono==null?0:m-mono;return wall!==null&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<LEASE_MS&&Number.isFinite(delta)&&delta>=0&&delta<LEASE_MS};
 const leaseOK=()=>withinLease(authorityAt,authorityMono);
 // A long-lived connection is not a 15-second-old failed negotiation.
 // Give transient ICE disconnects a fresh, bounded grace period.
 function peerExpired(p,now=Date.now()){
  let state=peerState(p.pc);
  if(state==='failed'||state==='closed')return true;
  if(state==='connected'){p.disconnectedAt=null;p.everConnected=true;return false}
  if(p.everConnected||state==='disconnected'){
   if(p.disconnectedAt==null){p.disconnectedAt=now;invalidateQuality(p)}
   let elapsed=now-p.disconnectedAt;return elapsed<0||elapsed>=DISCONNECT_GRACE_MS
  }
  let elapsed=now-p.created;return elapsed<0||elapsed>=PEER_REPAIR_MS
 }
 function queueICE(p,field,body){if(p[field].length>=MAX_ICE_BUFFER){if(isCurrent(p)){drop(p.id);lastError='語音候選資料超限，嘗試重連';syncMedia()}return false}p[field].push(body);return true}
 const uuid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const valid=()=>enabled&&game?.seat?.code&&game?.seat?.token&&game?.match;
 function isCurrent(p){return enabled&&!suspended&&!document.hidden&&!pauseReasons.size&&leaseOK()&&scope===p.scope&&peers.get(p.id)===p}
 function drop(id,quiet=false){
  let p=peers.get(id);if(!p)return;peers.delete(id);
  // Fail closed first; retired event closures cannot retain or restart media.
  try{p.audio.muted=true;p.audio.pause()}catch(e){}
  try{p.audio.srcObject=null;p.audio.remove()}catch(e){}
  disconnectMeter(p.meter);p.meter=null;p.statsVersion=(p.statsVersion||0)+1;p.lastPkt=new Map();
  p.playAttempt=(p.playAttempt||0)+1;
  for(let key of ['ontrack','ondatachannel','onicecandidate','onconnectionstatechange','oniceconnectionstatechange']){try{p.pc[key]=null}catch(e){}}
  try{p.pc.close()}catch(e){}
  speaking.delete(id);if(!quiet)paintRings()
 }
 function dropAll(){for(const id of [...peers.keys()])drop(id,true);members.clear();missingOfferAt=null;renderKey='';paintRings()}
 function refreshMicA2(){
  if(!enabled||!stream)return;
  const tracks=stream.getAudioTracks();if(!tracks.length)return;
  const ended=tracks.some(t=>t.readyState==='ended'),blocked=ended||tracks.some(t=>t.muted===true);
  micDeviceEnded=ended;
  if(blocked){micFallbackBlocked=true;micInterrupted=true;intent=false;held=null}
  else if(micFallbackBlocked){micFallbackBlocked=false;micInterrupted=false;intent=false;held=null}
 }
 function localMic(){refreshMicA2();let on=!!(enabled&&!suspended&&!document.hidden&&!pauseReasons.size&&leaseOK()&&scope&&canSpeak&&intent&&!micInterrupted&&!testUntil);for(let t of stream?.getAudioTracks()||[])t.enabled=on;return on}
 function syncMedia(){if(localMic()){cancelNarratorK();window.WolfFX?.quietAudio?.()}for(const [id,p] of peers){let m=members.get(id),pref=prefs.get(id)||{mute:false,volume:1};p.audio.muted=!enabled||suspended||document.hidden||pauseReasons.size>0||!leaseOK()||!scope||!m?.canSpeak||pref.mute||pref.volume*master===0||(publicSpeech&&id!==speaker);try{p.audio.volume=pref.volume*master}catch(e){}}if(!localMic())speaking.delete(game?.me);for(const id of [...speaking])if(id!==game?.me&&(!peers.has(id)||peers.get(id).audio.muted||peers.get(id).audio.volume===0))speaking.delete(id);paintRings();draw()}
 function draw(){
  refreshMicA2();
  let connected=[...peers.values()].filter(p=>peerState(p.pc)==='connected').length;
  $('voiceEnableH').textContent=enabled?'關閉語音':starting?'取消啟用':'啟用語音';$('voiceEnableH').disabled=!starting&&!enabled&&(!game?.match||pauseReasons.size>0);$('voiceTestI').disabled=starting;
  $('voiceMicH').disabled=!enabled||suspended||!leaseOK()||!scope||!canSpeak||micInterrupted||!!testUntil;$('voiceMicH').textContent=mode==='hold'?(localMic()?'發話中・放開靜音':'按住發話（V）'):(localMic()?'麥克風開':'麥克風關');$('voiceMicH').setAttribute('aria-pressed',String(localMic()));
  $('voiceStatusH').textContent=enabled?(suspended?'語音暫停・等待同步':label+(scope?' · '+connected+'/'+members.size+' 位玩家連線':''))+(micDeviceEnded?' · 麥克風已停止，請關閉語音後重新啟用':micInterrupted?' · 麥克風暫時中斷，請等待裝置恢復':'')+([...peers.values()].some(p=>p.playBlocked&&(p.playPending||0)>=2)?' · 聆聽裝置未回應，請重新啟用語音':[...peers.values()].some(p=>p.playBlocked)?' · 請按恢復聆聽':'')+(lastError?' · '+lastError:''):(lastError||'語音未啟用');
  $('voiceEnableModalH').textContent=$('voiceEnableH').textContent;$('voiceEnableModalH').disabled=$('voiceEnableH').disabled;
  $('voiceMicModalH').textContent=$('voiceMicH').textContent;$('voiceMicModalH').disabled=$('voiceMicH').disabled;$('voiceMicModalH').setAttribute('aria-pressed',String(localMic()));$('voiceStatusModalH').textContent=$('voiceStatusH').textContent;
  let key=JSON.stringify([enabled,scope,[...members.values()],[...peers].map(([id,p])=>[id,peerState(p.pc)]),game?.players?.map(x=>[x.id,x.name])]);
  if(renderKey!==key){
   renderKey=key;peerUI.clear();
   for(let list of [$('voicePeerListH'),$('voicePeerListModalH')].filter(Boolean)){
    list.replaceChildren();
    if(!enabled||!members.size){let empty=document.createElement('p');empty.textContent=enabled?'此頻道尚無其他已啟用語音的玩家':'啟用語音後可調整各玩家音量';list.append(empty);continue}
    for(let m of members.values()){
     let row=document.createElement('div');row.className='voice-peer-h';let name=document.createElement('strong');name.textContent=participantName(m.id);
     let st=document.createElement('small');st.textContent=(peers.has(m.id)?peerState(peers.get(m.id).pc):'new')==='connected'?'已連線':'連線中';
     let b=document.createElement('button');b.type='button';
     let v=document.createElement('input');v.type='range';v.min='0';v.max='1';v.step='.05';v.setAttribute('aria-label',name.textContent+' 音量');
     let volume=document.createElement('span');volume.className='voice-peer-volume108';
     let slider=document.createElement('div');slider.className='voice-peer-slider108';slider.append(v,volume);
     let quality=document.createElement('small');quality.className='voice-quality-i';quality.textContent=peers.get(m.id)?.quality||'等待品質資料';
     let activity=document.createElement('small');activity.className='voice-peer-activity108';
     // Bind to the scope of this rendered row, not to any later recycled seat.
     let rowScope=scope;
     const live=()=>enabled&&!suspended&&scope===rowScope&&members.get(m.id)?.session===m.session&&members.get(m.id)?.generation===m.generation;
     b.onclick=()=>{if(!live())return;let pref=prefs.get(m.id)||{mute:false,volume:1};prefs.set(m.id,{...pref,mute:!pref.mute});syncMedia()};
     v.oninput=()=>{if(!live())return;let pref=prefs.get(m.id)||{mute:false,volume:1};prefs.set(m.id,{...pref,volume:Math.max(0,Math.min(1,Number(v.value)||0))});syncMedia()};
     row.append(name,st,b,slider,activity,quality);list.append(row);
     if(!peerUI.has(m.id))peerUI.set(m.id,[]);peerUI.get(m.id).push({row,b,v,volume,activity,quality,name:name.textContent});
    }
   }
  }
  for(let [id,rows] of peerUI){let pref=prefs.get(id)||{mute:false,volume:1};for(let ui of rows){
   ui.b.textContent=pref.mute?'解除靜音':'靜音';ui.b.setAttribute('aria-pressed',String(pref.mute));ui.b.setAttribute('aria-label',ui.name+(pref.mute?' 解除靜音':' 靜音'));if(ui.v.value!==String(pref.volume))ui.v.value=String(pref.volume);ui.volume.textContent=Math.round(pref.volume*100)+'%';ui.row.classList.toggle('voice-peer-muted108',pref.mute||pref.volume===0)
  }}
  paintRings();paintNarrator109()
 }
 function policy(p,r){
  if(!p||r<rev)return false;
  if(scope!==p.scope){dropAll();intent=false;held=null;scope=p.scope}
  if(!p.canSpeak){intent=false;held=null;}
  canSpeak=!!p.canSpeak;label=p.label||'語音';rev=r;syncMedia();return true;
 }
 // Public information only: never synthesize a private role, target or chat.
 function narrationPlan(g,players=[]){
  let d=g.day||{},stage=g.stage,seat=id=>{let i=players.findIndex(p=>p.id===id);return i<0?'':(i+1)+'號玩家'},who=stage==='discussion'?seat(d.speaker):stage==='exile'||stage==='last_words'?seat(d.exiled):'';
  let key=JSON.stringify([g.match_id,g.cycle,stage,['discussion','vote','vote_result'].includes(stage)?d.round||0:0,stage==='discussion'?d.speaker:stage==='last_words'?d.exiled:null]);
  let deaths=[...new Set(Array.isArray(g.night?.casualties)?g.night.casualties:[])].map(seat).filter(Boolean);
  let r=stage==='vote_result'?d.results?.at(-1):null,top=Array.isArray(r?.top)?r.top.map(seat).filter(Boolean):[],target=stage==='hunter_result'?seat(g.hunter?.result?.target):'';
  let text=({identity:'月影村的故事即將開始。請確認自己的秘密身分。',night:'第'+Math.max(1,g.cycle||1)+'夜。天黑請閉眼。各位依照自己的秘密指令行動。',witch:'夜間行動繼續，尚未輪到的玩家請等待。',dawn:'天亮了，請睜眼。'+(deaths.length?'昨夜，'+deaths.join('、')+'離世。':'昨夜是平安夜，無人離世。'),discussion:who?'現在請'+who+'發言，其他玩家請聆聽。':'村莊議會開始。',vote:d.round===2?'平票，請進行第二輪投票。':'發言結束，請秘密投票選擇放逐對象。',vote_result:'投票結束，公開計票。'+(top.length>1?'最高票平手。':top.length===1?top[0]+'獲得最高票。':r?'無人得票。':''),exile:who?who+'遭到放逐。':'放逐審判。',knight_result:d.duel?.success?'騎士決鬥成功，狼人出局，白天結束。':'騎士決鬥失敗，騎士出局，請繼續議會。',whitewolf_burst:seat(d.burst?.actor)+'白狼王自爆，帶走'+seat(d.burst?.target)+'。白天結束。',idiot_reveal:seat(d.pardoned)?seat(d.pardoned)+'翻牌免除放逐。此後仍可發言，但失去投票權。':'白癡翻牌免除放逐。',last_words:who?'請'+who+'留下最後遺言。':'請留下最後遺言。',day_end:'本日議會結束，請準備迎接下一夜。',hunter:'進入獵人反擊階段，請等待公開結果。',hunter_result:target?target+'被獵人帶走。':'本次獵人反擊沒有帶走任何玩家。',finished:g.winner==='wolf'?'本局結束，狼人陣營獲勝。':g.winner==='village'?'本局結束，村莊陣營獲勝。':'本局結束，雙方平局。'})[stage]||'';
  let link=g.charmResult;if(link&&link.cycle===g.cycle&&link.stage===stage)text+='狼美人出局，牽連'+seat(link.target)+'一同出局。';
  return {key,text,match:g.match_id}
 }
 let narratorMatchK='',utteranceK=null,latestPlan109=null;
 function narrationSupported(){return !!(window.speechSynthesis&&window.SpeechSynthesisUtterance)}
 function narratorBlocked(){return document.hidden||pauseReasons.size>0||localMic()||speaking.size>0||!!testUntil}
 function paintNarrator109(){
  let text=latestPlan109?.text||'';
  for(let id of ['narratorCaptionK','narratorCaptionModal109','judgeLiveTextB3','judgeModalTextB3']){let n=$(id);if(n){n.hidden=!text;if(n.textContent!==text)n.textContent=text}}
  for(let id of ['judgeLiveB3','judgeModalB3']){let n=$(id);if(n)n.hidden=!text}
  for(let id of ['narratorReplay109','narratorReplayModal109','judgeReplayB3','judgeModalReplayB3']){let n=$(id);if(n)n.disabled=!text||!narrationH||!narrationSupported()||narratorVolume<=0||narratorBlocked()}
 }
 function cancelNarratorK(){if(narratingK){narratingK=false;utteranceK=null;try{window.speechSynthesis?.cancel()}catch(e){}}}
 function sayK(text){
  if(!text||!narrationH||narratorVolume<=0||narratorBlocked()||!narrationSupported())return false;
  try{cancelNarratorK();window.WolfFX?.quietAudio?.();let u=new window.SpeechSynthesisUtterance(text),voices=window.speechSynthesis.getVoices?.()||[];let chosen=voices.find(v=>/^zh[-_]TW$/i.test(v.lang))||voices.find(v=>/^zh[-_]Hant/i.test(v.lang))||voices.find(v=>/^zh/i.test(v.lang));if(chosen)u.voice=chosen;u.lang=chosen?.lang||'zh-TW';u.rate=.96;u.volume=narratorVolume;utteranceK=u;narratingK=true;u.onend=u.onerror=()=>{if(utteranceK===u){narratingK=false;utteranceK=null}};window.speechSynthesis.speak(u);return true}catch(e){narratingK=false;utteranceK=null;return false}
 }
 function narrateH(g){
  let plan=narrationPlan(g,game?.players||[]),old=narratorKeyH,oldMatch=narratorMatchK;narratorKeyH=plan.key;narratorMatchK=plan.match;latestPlan109=plan;paintNarrator109();
  if(!old||oldMatch!==plan.match||old===plan.key||document.hidden)return;
  cancelNarratorK();sayK(plan.text)
 }
 function observe(s,seat){
  let g=s?.werewolf||s?.voiceLobby;if(!g)return;
  if(match&&match!==g.match_id){stop(false);rev=-1;scope=null;ack=0;prefs.clear()}
  if(g.rev<rev&&match===g.match_id)return;
  match=g.match_id;game={seat,match,players:s.players,me:s.me,rosterRev:g.rev};
  // Keep preferences for seated players only (lobby churn can recycle many IDs).
  if(Array.isArray(s.players)){
   let seated=new Set(s.players.filter(p=>!p.bot).map(p=>p.id));
   for(let id of prefs.keys())if(!seated.has(id))prefs.delete(id);
   // Authoritative roster withdrawal is immediate; do not wait for the next
   // independent voice poll to silence a revoked or bot-replaced seat.
   for(let id of [...members.keys()])if(!seated.has(id)){
    members.delete(id);drop(id,true)
   }
   for(let id of [...peers.keys()])if(!seated.has(id))drop(id,true)
  }
  publicSpeech=!!g.voicePolicy?.scope?.endsWith(':council');speaker=g.stage==='discussion'?g.day?.speaker:g.stage==='last_words'?g.day?.exiled:null;
  policy(g.voicePolicy,g.rev);narrateH(g);
 }
 async function rpc(op,extra={},id=session,context=game){
  let ctl=new AbortController(),sentAt=Date.now(),sentMono=monoNow();
  return deadline(async()=>{let r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'wolf_voice',code:context.seat.code,token:context.seat.token,match_id:context.match,voiceSession:id,voiceOp:op,...extra}),signal:ctl.signal});
   let j=await r.json();if(!r.ok||j.error||!j.voice)throw Error(j.error||'語音連線失敗');if(op!=='signal'&&op!=='leave'&&!withinLease(sentAt,sentMono))throw Error('語音授權回應逾時');return {...j.voice,authorityAt:sentAt,authorityMono:sentMono}
  },4000,()=>ctl.abort())
 }
 function emit(p,body){
  if(!isCurrent(p))return Promise.resolve();
  if((p.pendingSignals||0)>=MAX_ICE_BUFFER){drop(p.id);lastError='語音送出佇列超限，嘗試重連';syncMedia();return Promise.resolve()}
  p.pendingSignals=(p.pendingSignals||0)+1;
  p.serial=p.serial.then(async()=>{if(!isCurrent(p))return;await rpc('signal',{to:p.id,toSession:p.session,generation:ownGeneration,toGeneration:p.generation,voiceScope:p.scope,voiceCall:p.call,signal:body})}).catch(()=>{if(isCurrent(p)){drop(p.id);draw()}}).finally(()=>{p.pendingSignals--});return p.serial
 }
 // Safari can reject autoplay independently for each audio element. Keep the
 // blocked state until that exact current peer actually succeeds.
 function playPeer(p){
  if(!isCurrent(p)||!p.audio.srcObject)return;
  // Some mobile browsers leave play() pending indefinitely. Bound outstanding
  // promises while keeping the user-gesture retry path for ordinary rejection.
  if((p.playPending||0)>=2){p.playBlocked=true;draw();return}
  const stamp=epoch,attempt=(p.playAttempt||0)+1;p.playAttempt=attempt;
  const done=blocked=>{if(stamp===epoch&&isCurrent(p)&&p.playAttempt===attempt){p.playBlocked=blocked;draw()}};
  try{let raw=Promise.resolve(p.audio.play());p.playPending=(p.playPending||0)+1;
   raw.then(()=>{p.playPending--;done(false)},()=>{p.playPending--;done(true)})
  }catch(e){done(true)}
 }
 function newPeer(m,call){
  drop(m.id);
  // Only audio track is added. Remote video/data channels are ignored/closed.
  let pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  let audio=document.createElement('audio');audio.autoplay=true;audio.playsInline=true;audio.setAttribute('playsinline','');audio.setAttribute('webkit-playsinline','');audio.muted=true;$('voiceAudioH').append(audio);
  let p={id:m.id,session:m.session,generation:m.generation||0,call,scope,pc,audio,serial:Promise.resolve(),early:[],localIce:[],localSent:false,created:Date.now(),everConnected:false,disconnectedAt:null,statsVersion:0,lastPkt:new Map()};peers.set(m.id,p);
  for(let track of stream.getAudioTracks())pc.addTrack(track,stream);
  pc.ontrack=e=>{if(!isCurrent(p)||e.track.kind!=='audio')return;disconnectMeter(p.meter);invalidateQuality(p);audio.srcObject=new MediaStream([e.track]);p.meter=meterFor(audio.srcObject);syncMedia();playPeer(p)};
  pc.ondatachannel=e=>e.channel.close();
  pc.onicecandidate=e=>{if(!isCurrent(p)||!e.candidate)return;let c=e.candidate.toJSON(),body={type:'candidate',candidate:c.candidate,sdpMid:c.sdpMid,sdpMLineIndex:c.sdpMLineIndex};if(p.localSent)emit(p,body);else queueICE(p,'localIce',body)};
  pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{if(!isCurrent(p))return;if(peerExpired(p)){drop(p.id);lastError='部分語音連線失敗，嘗試重連'}else if(peerState(pc)==='connected')lastError='';syncMedia()};
  return p
 }
 async function localDescription(p,type){
  let desc=await rtc(p,()=>type==='offer'?p.pc.createOffer():p.pc.createAnswer());
  await rtc(p,()=>p.pc.setLocalDescription(desc));
  await emit(p,{type,sdp:p.pc.localDescription.sdp});if(!isCurrent(p))return;p.localSent=true;for(let c of p.localIce.splice(0))emit(p,c)
 }
 async function remote(p,sdp){await rtc(p,()=>p.pc.setRemoteDescription(sdp));for(let c of p.early.splice(0))await rtc(p,()=>p.pc.addIceCandidate(c))}
 async function receive(msg){
  let m=members.get(msg.sender);if(!m||m.session!==msg.senderSession||!scope||(msg.senderGeneration!==undefined&&msg.senderGeneration!==m.generation))return;
  let p=peers.get(m.id),b=msg.signal;
  if(b.type==='offer'){
   if(game.me<m.id)return; // deterministic offer owner prevents glare
   if(p?.call===msg.voiceCall)return;
   p=newPeer(m,msg.voiceCall);await remote(p,{type:'offer',sdp:b.sdp});if(isCurrent(p))await localDescription(p,'answer');return
  }
  if(!p||p.call!==msg.voiceCall)return;
  if(b.type==='answer'){if(p.pc.signalingState==='have-local-offer')await remote(p,{type:'answer',sdp:b.sdp})}
  else if(b.type==='candidate'){let c={candidate:b.candidate,sdpMid:b.sdpMid,sdpMLineIndex:b.sdpMLineIndex};if(p.pc.remoteDescription)await rtc(p,()=>p.pc.addIceCandidate(c));else queueICE(p,'early',c)}
 }
 // Process each sender in order, but do not block unrelated peers behind a
 // slow offer/ICE operation. Acknowledgements only advance over the completed
 // prefix in the server's delivered sequence, never across a pending message.
 async function drainSignalsB1(signals,fresh){
  if(!fresh())return;
  const ordered=[...new Map(signals.filter(m=>Number.isSafeInteger(m.seq)&&m.seq>ack).map(m=>[m.seq,m])).values()].sort((a,b)=>a.seq-b.seq);
  const lanes=new Map(),done=new Set();let cursor=0;
  for(let m of ordered){if(!lanes.has(m.sender))lanes.set(m.sender,[]);lanes.get(m.sender).push(m)}
  await Promise.all([...lanes.values()].map(async lane=>{
   for(let m of lane){
    if(!fresh())return;
    try{await receive(m)}catch(e){/* rtc() retires only that exact peer. */}
    if(!fresh())return;
    done.add(m.seq);
    while(cursor<ordered.length&&done.has(ordered[cursor].seq)){ack=Math.max(ack,ordered[cursor++].seq)}
   }
  }))
 }
 function retryDelayB1(failures,activeScope,random=Math.random()){
  if(failures){let cap=Math.min(8000,1000*2**(failures-1));return Math.round(cap*(.8+.2*random))}
  return (activeScope?900:2000)+Math.floor(random*121)
 }
 async function apply(view){
  const stamp=epoch;
  if(!enabled||suspended||document.hidden||pauseReasons.size||view.rev<rev)return;
  if(!view.joined){stop(false);lastError='語音連線已過期或其他分頁接管，請重新啟用';draw();return}
  let generation=view.generation||0;if(generation!==ownGeneration){dropAll();ack=0;intent=false;held=null}ownGeneration=generation;authorityAt=view.authorityAt;authorityMono=view.authorityMono??null;if(lastError==='語音授權逾時，已靜音等待同步')lastError='';
  if(!policy(view,view.rev))return;
  // A voice response at the same/older roster revision cannot reintroduce
  // a seat removed by an authoritative game snapshot. Newer voice revisions
  // may contain newly joined waiting-room players before the next game poll.
  let seated=Array.isArray(game?.players)&&view.rev<=game.rosterRev?new Set(game.players.filter(p=>!p.bot).map(p=>p.id)):null;
  let allowed=new Map(view.peers.filter(m=>!seated||seated.has(m.id)).map(m=>[m.id,m]));
  for(const [id,p] of peers){let m=allowed.get(id);if(!m||m.session!==p.session||(m.generation||0)!==p.generation||peerExpired(p))drop(id)}
  members.clear();for(let [id,m] of allowed)members.set(id,m);syncMedia();
  // Async WebRTC callbacks may finish after a new match/session or phase.
  // Never advance the replacement session's acknowledgement or drop its peers.
  const fresh=()=>stamp===epoch&&enabled&&!suspended&&!document.hidden&&!pauseReasons.size&&leaseOK()&&scope===view.scope&&view.rev>=rev;
  await drainSignalsB1(view.signals,fresh);
  if(!fresh())return;
  for(let m of members.values())if(scope&&game.me<m.id&&!peers.has(m.id)){try{let p=newPeer(m,uuid());localDescription(p,'offer').catch(()=>{if(isCurrent(p))drop(p.id)})}catch(e){lastError='無法建立語音連線'}}
  // The higher seat waits for a remote offer. If that peer still thinks its
  // previous connection is healthy, a local failure alone cannot recover it.
  // Renew our generation after a bounded grace period; mute during repair.
  let waiting=scope&&[...members.values()].some(m=>game.me>m.id&&!peers.has(m.id));
  if(!waiting)missingOfferAt=null;
  else if(missingOfferAt===null)missingOfferAt=Date.now();
  else if(Date.now()-missingOfferAt>=PEER_REPAIR_MS){authorityAt=null;needsRenew=true;intent=false;held=null;dropAll();lastError='語音連線重新協商，麥克風保持關閉'}
  syncMedia()
 }
 async function loop(){
  if(!valid()||suspended||document.hidden)return;if(loopBusy){clearTimeout(timer);timer=setTimeout(loop,700);return}loopBusy=true;let stamp=epoch;
  try{let renewing=needsRenew;let view=renewing?await rpc('resume',{renew:true,generation:ownGeneration}):await rpc('poll',{voiceAck:ack,generation:ownGeneration});if(stamp===epoch&&enabled&&!suspended){retryFailures=0;if(renewing){needsRenew=false;lastError='語音已恢復，麥克風保持關閉'}if(lastError.startsWith('語音暫時斷線，正在重試'))lastError='';if(!view.joined&&view.canResume){intent=false;held=null;dropAll();syncMedia();view=await rpc('resume');if(stamp!==epoch||!enabled||suspended)return;lastError='語音已恢復，麥克風保持關閉'}await apply(view)}}
  catch(e){if(stamp===epoch&&enabled){if(/語音對局已更新|請重新加入|找不到房間/.test(String(e.message))){forget();return}retryFailures=Math.min(retryFailures+1,4);authorityAt=null;needsRenew=true;intent=false;held=null;dropAll();lastError='語音暫時斷線，正在重試（退避 '+Math.min(8,2**(retryFailures-1))+' 秒）';syncMedia()}}
  finally{loopBusy=false;if(enabled&&!suspended&&stamp===epoch){clearTimeout(timer);timer=setTimeout(loop,retryDelayB1(retryFailures,scope))}}
 }
 async function enable(){
  if(starting||enabled||pauseReasons.size||document.hidden||!game?.match)return;if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){lastError='此瀏覽器不支援安全語音連線';draw();return}
  endTest();prepareMeter();starting=true;lastError='';draw();let stamp=++epoch,context=game;
  try{
   let mic=await acquireMicRC2('enable',{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false},()=>stamp===epoch&&game?.match===context.match&&!document.hidden&&!pauseReasons.size);
   if(stamp!==epoch||game?.match!==context.match||document.hidden||pauseReasons.size){stopMicTracksRC2(mic);return}
   if(!mic.getAudioTracks().length||mic.getAudioTracks().every(t=>t.readyState==='ended')){mic.getTracks().forEach(t=>t.stop());throw Error('找不到可用麥克風')}
   stream=mic;micDeviceEnded=false;micFallbackBlocked=false;micInterrupted=mic.getAudioTracks().some(t=>t.muted);micMeter=meterFor(stream);
   for(let t of stream.getAudioTracks()){
    t.enabled=false;
    const current=()=>stream===mic&&enabled;
    t.onmute=()=>{if(!current())return;micFallbackBlocked=false;micInterrupted=true;intent=false;held=null;syncMedia()};
    t.onunmute=()=>{if(!current())return;micFallbackBlocked=false;micInterrupted=mic.getAudioTracks().some(k=>k.muted||k.readyState==='ended');intent=false;held=null;syncMedia()};
    t.onended=()=>{if(!current())return;stop(true);lastError='麥克風已停止，請重新啟用';draw()}
   }
   session=uuid();ack=0;retryFailures=0;needsRenew=false;ownGeneration=0;enabled=true;intent=false;suspended=false;startActivity();renderKey='';let view=await rpc('join');
   if(stamp!==epoch)return;await apply(view);if(enabled&&!suspended){clearTimeout(timer);timer=setTimeout(loop,350)}
  }catch(e){if(stamp===epoch){stop(false);lastError='語音未啟用：'+(({NotAllowedError:'請在瀏覽器設定允許麥克風權限',NotFoundError:'找不到麥克風，請檢查裝置',NotReadableError:'麥克風可能被其他程式使用，請關閉後重試',AbortError:'麥克風啟用中斷，請重試',SecurityError:'瀏覽器禁止麥克風存取'})[e.name]||String(e.message||e));draw()}}
  finally{if(stamp===epoch){starting=false;draw()}}
 }
 function stop(send=true){
  updateTurnClock(null,0);latestPlan109=null;cancelNarratorK();narratorKeyH='';narratorMatchK='';
  let id=session,context=game,was=enabled,generation=ownGeneration;epoch++;cancelMicWaitRC2('enable');clearTimeout(timer);enabled=false;starting=false;intent=false;held=null;suspended=false;authorityAt=null;needsRenew=false;ownGeneration=0;session='';dropAll();
  endTest();clearTimeout(activityTimer);activityTimer=0;clearRings();disconnectMeter(micMeter);micMeter=null;try{audioCtx?.close().catch(()=>{})}catch(e){}audioCtx=null;if(stream){for(let t of stream.getTracks()){t.onended=t.onmute=t.onunmute=null;t.stop()}stream=null}micInterrupted=false;micFallbackBlocked=false;micDeviceEnded=false;lastError='';localMic();draw();
  if(send&&was&&context?.match&&id)rpc('leave',{generation},id,context).catch(()=>{})
 }
 // Independent blockers: a browser event must not release the game's sync gate.
 function suspend(reason='game'){pauseReasons.add(reason);endTest();clearTimeout(activityTimer);activityTimer=0;clearRings();narratorKeyH='';narratorMatchK='';latestPlan109=null;cancelNarratorK();paintNarrator109();if(!enabled){if(starting)stop(false);draw();return}if(suspended)return;epoch++;starting=false;suspended=true;authorityAt=null;needsRenew=true;intent=false;held=null;clearTimeout(timer);dropAll();syncMedia()}
 function resume(reason='game'){pauseReasons.delete(reason);if(pauseReasons.size||document.hidden){draw();return}if(!enabled||!suspended){draw();return}suspended=false;retryFailures=0;lastError='';startActivity();clearTimeout(timer);timer=setTimeout(loop,loopBusy?800:0);syncMedia()}
 function allowed(){refreshMicA2();return enabled&&leaseOK()&&canSpeak&&scope&&!suspended&&!document.hidden&&!pauseReasons.size&&!micInterrupted&&!testUntil}
 function release(id){if(held!==null&&(id===undefined||held===id)){held=null;intent=false;syncMedia()}}
 function press(id){if(mode==='hold'&&held===null&&allowed()){prepareMeter();held=id;intent=true;syncMedia()}}
 function bindMic(b){b.onclick=()=>{if(mode==='toggle'&&allowed()){prepareMeter();intent=!intent;syncMedia()}};b.onpointerdown=e=>{if(mode!=='hold'||e.button!==0)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch(_){}press('p'+e.pointerId)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release('p'+e.pointerId);b.oncontextmenu=e=>{if(mode==='hold')e.preventDefault()};b.onkeydown=e=>{if(mode==='hold'&&[' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)press('button')}};b.onkeyup=e=>{if([' ','Enter'].includes(e.key))release('button')};b.onblur=()=>release('button')}
 $('voiceEnableH').onclick=()=>enabled||starting?stop():enable();$('voiceEnableModalH').onclick=$('voiceEnableH').onclick;bindMic($('voiceMicH'));bindMic($('voiceMicModalH'));
 const modeControls=[$('voiceModeJ'),$('voiceModeModal108')].filter(Boolean),masterControls=[$('voiceMasterJ'),$('voiceMasterModal108')].filter(Boolean);
 for(let control of modeControls){control.value=mode;control.onchange=()=>{mode=control.value==='hold'?'hold':'toggle';for(let n of modeControls)n.value=mode;intent=false;held=null;try{localStorage.setItem('wolfVoiceModeJ',mode)}catch(e){}syncMedia()}}
 function paintMaster(){for(let n of masterControls)n.value=String(master);for(let id of ['voiceMasterValue108','voiceMasterModalValue108']){let n=$(id);if(n)n.textContent=Math.round(master*100)+'%'}}
 for(let control of masterControls)control.oninput=()=>{master=Math.max(0,Math.min(1,Number(control.value)||0));paintMaster();try{localStorage.setItem('wolfVoiceMasterJ',String(master))}catch(e){}syncMedia()};paintMaster();
 window.addEventListener('keydown',e=>{if(e.code!=='KeyV'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT','BUTTON'].includes(e.target?.tagName)||mode!=='hold'||!allowed())return;e.preventDefault();press('key')});
 window.addEventListener('keyup',e=>{if(e.code==='KeyV')release('key')});window.addEventListener('blur',()=>release());
  $('voiceTestI').onclick=testMic;$('voiceListenH').onclick=()=>{prepareMeter();lastError='';for(const p of peers.values())playPeer(p);draw()};
 $('voiceListenModalH').onclick=$('voiceListenH').onclick;
 window.addEventListener('offline',()=>suspend('network'));window.addEventListener('online',()=>resume('network'));
 document.addEventListener('visibilitychange',()=>document.hidden?suspend('hidden'):resume('hidden'));
 document.addEventListener('freeze',()=>suspend('frozen'));
 document.addEventListener('resume',()=>resume('frozen'));
 const connectionA2=typeof navigator!=='undefined'?navigator.connection:null;
 const transportA2=()=>['wifi','cellular','ethernet','bluetooth','wimax'].includes(connectionA2?.type)?connectionA2.type:null;
 let lastTransportA2=transportA2();
 connectionA2?.addEventListener?.('change',()=>{let next=transportA2(),changed=next&&lastTransportA2&&next!==lastTransportA2;if(next)lastTransportA2=next;if(changed){suspend('transport');if(navigator.onLine===false)suspend('network');resume('transport')}});
 if(document.hidden)pauseReasons.add('hidden');
 if(typeof navigator!=='undefined'&&navigator.onLine===false)pauseReasons.add('network');
 window.addEventListener('pagehide',e=>{try{window.speechSynthesis?.cancel()}catch(e){}if(e.persisted)suspend('pagecache');else stop(false)});
 window.addEventListener('pageshow',e=>{if(e.persisted)resume('pagecache')});
 const narratorButtons109=[$('voiceNarratorH'),$('voiceNarratorModal109'),$('judgeToggleB3'),$('judgeModalToggleB3')].filter(Boolean),narratorVolumes109=[$('narratorVolumeK'),$('narratorVolumeModal109')].filter(Boolean);
 function narratorLabelH(){
  for(let b of narratorButtons109){b.textContent='法官播報 '+(narrationH?'開':'關');b.setAttribute('aria-pressed',String(narrationH));b.disabled=!narrationSupported()}
  for(let v of narratorVolumes109){v.value=String(narratorVolume);v.disabled=!narrationSupported()}
  for(let id of ['narratorVolumeValue109','narratorVolumeModalValue109']){let n=$(id);if(n)n.textContent=Math.round(narratorVolume*100)+'%'}
  paintNarrator109()
 }
 for(let v of narratorVolumes109)v.oninput=()=>{narratorVolume=Math.max(0,Math.min(1,Number(v.value)||0));try{localStorage.setItem('wolfNarratorVolumeK',String(narratorVolume))}catch(_){}if(narratorVolume===0)cancelNarratorK();narratorLabelH()};
 for(let b of narratorButtons109)b.onclick=()=>{narrationH=!narrationH;try{localStorage.setItem('wolfNarrationH',narrationH?'on':'off')}catch(e){}cancelNarratorK();if(narrationH)sayK(latestPlan109?.text||'法官播報已開啟');narratorLabelH()};
 for(let id of ['narratorReplay109','narratorReplayModal109','judgeReplayB3','judgeModalReplayB3']){let n=$(id);if(n)n.onclick=()=>sayK(latestPlan109?.text)}
 narratorLabelH();
 function forget(){stop();updateTurnClock(null,0);game=null;match='';scope=null;canSpeak=false;rev=-1;ack=0;prefs.clear();draw()}
 return {observe,stop,suspend,resume,forget,narrationPlan,updateTurnClock,refreshActivity:paintRings,isTalking:()=>localMic()||speaking.size>0,isNarrating:()=>narratingK}
})();

