/* V3.7.5: foreground-verified recovery, generation-safe transport. Never replay a mutation. */
(function(){
 if(window.PW112)return;
 class TransportError extends Error{constructor(message){super(message);this.name='TransportError';this.transport=true}}
 // RC2: share generation observations between the lobby and same-origin
 // embedded games. A late response from a retired process must never undo
 // a newer observation, nor turn a stale room error into a confirmed exit.
 let scope=window;
 try{while(scope.parent&&scope.parent!==scope&&scope.parent.location.origin===location.origin)scope=scope.parent}catch{}
 // A browser VM without Window.parent still supports the immediate parent.
 try{if(scope===window&&parent!==window&&parent.location.origin===location.origin)scope=parent}catch{}
 const instance=scope.pw380InstanceState??={sequence:0,keys:Object.create(null),epochs:{core:0,sgs:0}};
 const headers=[['core','X-Party-Instance'],['sgs','X-Party-Sgs-Instance']];
 function record(key){
  let r=instance.keys[key];
  if(!r){
   let id;try{id=sessionStorage.getItem('party121.instance.'+key)}catch{}
   r=instance.keys[key]={id:id||'',latest:0,retired:new Set()};
  }
  return r;
 }
 function obsolete(){return new TransportError('舊伺服器回應已略過，正在同步最新狀態')}
 function announce(key){
  const now=Date.now();
  for(const w of new Set([window,scope])){
   (w.pw121Restarts??={})[key]=now;
   try{w.pw121InstanceChanged?.(key)}catch{}
  }
 }
 function observeInstance(res,stamp){
  const seen=headers.map(([key,header])=>[key,res.headers.get(header)]).filter(([,id])=>!!id);
  // Validate all headers first. Stale responses must not update either
  // engine or trigger a restart notice before the other header is checked.
  for(const [key,id] of seen){
   const r=record(key);
   if(id!==r.id&&(r.retired.has(id)||stamp<r.latest))throw obsolete();
  }
  const changed=[];
  for(const [key,id] of seen){
   const r=record(key),prior=r.id;
   if(prior&&prior!==id){
    r.retired.add(prior);
    // Bound history in unusually long-lived pages. Earlier in-flight
    // requests are still rejected by the monotonic request sequence.
    while(r.retired.size>16)r.retired.delete(r.retired.values().next().value);
    instance.epochs[key]++;changed.push(key);
   }
   r.id=id;r.latest=Math.max(r.latest,stamp);
   try{sessionStorage.setItem('party121.instance.'+key,id)}catch{}
  }
  for(const key of changed)announce(key);
  return seen;
 }
 function verifyInstance(seen){
  // The headers may have been accepted before a slow response body arrived.
  // Recheck before handing a success or application-level error to callers.
  for(const [key,id] of seen)if(record(key).id!==id)throw obsolete();
 }
 async function post(url,data,timeout=8000){
  const stamp=++instance.sequence,ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeout);
  try{
   const res=await fetch(url,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:ctl.signal});
   const seen=observeInstance(res,stamp);
   if(res.status>=500||res.status===429||res.status===408)throw new TransportError('伺服器暫時無法回應');
   let r;try{r=await res.json()}catch{throw new TransportError('伺服器回應不完整')}
   verifyInstance(seen);
   if(!r||typeof r!=='object'||Array.isArray(r))throw new TransportError('伺服器回應格式異常');
   if(typeof r.error==='string'&&r.error){const error=Error(r.error);error.roomStatus121=r.roomStatus121;throw error;}
   if(!res.ok)throw new TransportError('伺服器暫時無法回應');
   return r;
  }catch(e){
   if(e instanceof TransportError)throw e;
   if(ctl.signal.aborted||e.name==='AbortError'||e.name==='TimeoutError')throw new TransportError('連線逾時');
   if(e instanceof TypeError)throw new TransportError('網路連線中斷');
   throw e;
  }finally{clearTimeout(timer)}
 }
 function tracker(kind='core'){
  let last=0,failures=0,next=0,uncertain=false,recoveredUntil=0,recoveredUncertain=false,epoch=0,pendingSync=false,paused=document.hidden;
  let coreEpoch=instance.epochs.core,sgsEpoch=instance.epochs.sgs;
  // A restart noticed in the lobby or another embedded game also fences
  // room controls here. Use lazy checks rather than retaining iframe refs.
  function syncGeneration(){
   if(coreEpoch!==instance.epochs.core||kind==='sgs'&&sgsEpoch!==instance.epochs.sgs){
    coreEpoch=instance.epochs.core;sgsEpoch=instance.epochs.sgs;
    epoch++;pendingSync=true;next=0;
   }
  }
  return {
   ok(stamp){syncGeneration();if(stamp===undefined)stamp=epoch;if(stamp!==epoch)return false;if(paused||document.hidden){last=Date.now();failures=0;next=0;pendingSync=true;return true}const was=pendingSync||failures>0||uncertain||last>0&&Date.now()-last>5000;if(was){recoveredUncertain=uncertain;recoveredUntil=Date.now()+4500;}last=Date.now();failures=0;next=0;uncertain=false;pendingSync=false;return true},
   stamp(){syncGeneration();return epoch},current(stamp){syncGeneration();return stamp===epoch},pendingSync(){syncGeneration();return pendingSync},
   requireSync(){syncGeneration();epoch++;pendingSync=true;next=0},
   suspend(){syncGeneration();if(!paused){paused=true;epoch++;}pendingSync=true;next=0},
   resume(){syncGeneration();paused=false;epoch++;pendingSync=true;next=0},
   fail(e,mutating=false){syncGeneration();if(!e?.transport)return false;failures++;uncertain ||= mutating;next=Date.now()+Math.min(8000,500*Math.pow(2,Math.min(failures,4)));return true},
   offline(){syncGeneration();failures=Math.max(failures,1);epoch++;pendingSync=true;next=0},
   wake(){next=0},
   reset(){syncGeneration();epoch++;pendingSync=false;last=0;failures=0;next=0;uncertain=false;recoveredUntil=0;recoveredUncertain=false},
   canPoll(){syncGeneration();return navigator.onLine!==false&&Date.now()>=next},
   healthy(){syncGeneration();return !paused&&!document.hidden&&navigator.onLine!==false&&last>0&&!pendingSync&&!failures&&Date.now()-last<=5000},
   lastTime(){return last},
   info(){
    syncGeneration();
    if(navigator.onLine===false)return {kind:'offline',label:'網路已離線',detail:uncertain?'操作結果未確認；恢復後請先檢查房間狀態。':'網路恢復後將自動同步，保留目前房間。'};
    if(uncertain)return {kind:'retry',label:'操作結果未確認',detail:'正在同步房間，請勿重複操作。'};
    if(paused||document.hidden||pendingSync)return {kind:'sync',label:'正在確認最新狀態',detail:'連線恢復或切回前景，完成同步後才能繼續操作。'};
    if(failures||last&&Date.now()-last>5000)return {kind:'retry',label:'正在重新連線',detail:'保留原房間與座位，等待伺服器回應。'};
    if(!last)return {kind:'sync',label:'正在同步',detail:'正在取得最新房間資料。'};
    if(Date.now()<recoveredUntil)return {kind:'restored',label:'已重新連線',detail:recoveredUncertain?'已同步最新狀態，請確認上一個操作的結果。':'已恢復連線及房間同步。'};
    return {kind:'online',label:'已連線',detail:''};
   }
  };
 }
 function readSession(storage,key,credential){
  try{const raw=storage.getItem(key);if(!raw)return null;const v=JSON.parse(raw);
   if(v&&typeof v.code==='string'&&v.code&&typeof v[credential]==='string'&&v[credential])return {code:v.code,[credential]:v[credential]};
   storage.removeItem(key);
  }catch{try{storage.removeItem(key)}catch{}}
  return null;
 }
 function watch(tr,resume){
  let lastWake=-Infinity;
  const refresh=(force=false)=>{
   const now=Date.now();
   if(document.hidden||!force&&now-lastWake<150)return;
   lastWake=now;tr.resume();resume();
  };
  const suspend=()=>{lastWake=-Infinity;tr.suspend()};
  // Hidden heartbeats still preserve seats, but only a fresh visible read
  // may unlock controls. Force actual online/foreground/BFCache transitions.
  window.addEventListener('offline',()=>{lastWake=-Infinity;tr.offline()});
  window.addEventListener('online',()=>refresh(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true);else suspend()});
  window.addEventListener('pagehide',suspend);
  document.addEventListener('freeze',suspend);
  // Ordinary focus (including modal/iframe focus) while healthy is not a reconnect.
  window.addEventListener('focus',()=>{if(tr.healthy())return;refresh()});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh(true)});
  document.addEventListener('resume',()=>refresh(true));
  navigator.connection?.addEventListener?.('change',()=>refresh());
 }
 // A request that began before wake-up must not unlock the view. Once it
 // finishes, immediately schedule a fresh READ instead of waiting a full tick.
 function afterStale(tr,stamp,resume){
  if(!tr.current(stamp)&&tr.pendingSync()&&tr.canPoll())queueMicrotask(()=>{if(tr.pendingSync()&&tr.canPoll())resume()});
 }
 function backgroundPoll(fn,foregroundMs,backgroundMs){
  let last=Date.now();
  return setInterval(()=>{const now=Date.now();if(document.hidden&&now-last<backgroundMs)return;last=now;fn()},foregroundMs);
 }
 window.PW112={post,tracker,readSession,watch,TransportError,backgroundPoll,afterStale};
})();

