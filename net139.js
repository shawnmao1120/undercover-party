/* V3.7.5: foreground-verified recovery, generation-safe transport. Never replay a mutation. */
(function(){
 if(window.PW112)return;
 class TransportError extends Error{constructor(message){super(message);this.name='TransportError';this.transport=true}}
 async function post(url,data,timeout=8000){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeout);
  try{
   const res=await fetch(url,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:ctl.signal});
   try{for(const [key,header] of [['core','X-Party-Instance'],['sgs','X-Party-Sgs-Instance']]){const id=res.headers.get(header);if(!id)continue;const store='party121.instance.'+key,prior=sessionStorage.getItem(store);sessionStorage.setItem(store,id);if(prior&&prior!==id){(window.pw121Restarts??={})[key]=Date.now();window.pw121InstanceChanged?.(key);try{if(parent!==window&&parent.location.origin===location.origin){(parent.pw121Restarts??={})[key]=Date.now();parent.pw121InstanceChanged?.(key)}}catch{}}}}catch{}
   if(res.status>=500||res.status===429||res.status===408)throw new TransportError('伺服器暫時無法回應');
   let r;try{r=await res.json()}catch{throw new TransportError('伺服器回應不完整')}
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
 function tracker(){
  let last=0,failures=0,next=0,uncertain=false,recoveredUntil=0,recoveredUncertain=false,epoch=0,pendingSync=false,paused=document.hidden;
  return {
   ok(stamp=epoch){if(stamp!==epoch)return false;if(paused||document.hidden){last=Date.now();failures=0;next=0;pendingSync=true;return true}const was=pendingSync||failures>0||uncertain||last>0&&Date.now()-last>5000;if(was){recoveredUncertain=uncertain;recoveredUntil=Date.now()+4500;}last=Date.now();failures=0;next=0;uncertain=false;pendingSync=false;return true},
   stamp(){return epoch},current(stamp){return stamp===epoch},pendingSync(){return pendingSync},
   requireSync(){epoch++;pendingSync=true;next=0},
   suspend(){if(!paused){paused=true;epoch++;}pendingSync=true;next=0},
   resume(){paused=false;epoch++;pendingSync=true;next=0},
   fail(e,mutating=false){if(!e?.transport)return false;failures++;uncertain ||= mutating;next=Date.now()+Math.min(8000,500*Math.pow(2,Math.min(failures,4)));return true},
   offline(){failures=Math.max(failures,1);epoch++;pendingSync=true;next=0},
   wake(){next=0},
   reset(){epoch++;pendingSync=false;last=0;failures=0;next=0;uncertain=false;recoveredUntil=0;recoveredUncertain=false},
   canPoll(){return navigator.onLine!==false&&Date.now()>=next},
   healthy(){return !paused&&!document.hidden&&navigator.onLine!==false&&last>0&&!pendingSync&&!failures&&Date.now()-last<=5000},
   lastTime(){return last},
   info(){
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

