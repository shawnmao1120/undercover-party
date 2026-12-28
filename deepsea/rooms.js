'use strict';
// Deep Sea only. All public transitions are serialized in this Node process.
const E=require('./engine'), C=require('node:crypto');
const ROOMS=new Map(), ENTRY_RECEIPTS=new Map(), LEAVE_RECEIPTS=new Map(), MAX_LEAVE_RECEIPTS=2048, MAX_ROOMS=40, INACTIVITY=30*60*1000;
const TURN_MS=60000, ONLINE_MS=12000, ROLL_MS=2850, BOT_MS=700, RECEIPT_LIMIT=24;
const receiptOps=new Set(['settings','start','advance','act']);
const validReceiptId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
// Entry receipts use an unguessable client capability; never publish it in room views.
function entryFingerprint(d){return JSON.stringify([d.op,d.op==='create'?d.total:normCode(d.room),name(d.name)]);}
function recordEntry(d,r,m){if(validReceiptId(d.entryId))ENTRY_RECEIPTS.set(d.entryId,{code:r.code,token:m.token,fingerprint:entryFingerprint(d)});}
function pruneEntries(now){
 for(const [id,e] of ENTRY_RECEIPTS){
  const r=ROOMS.get(e.code);
  if(!r||!r.members.some(m=>m.token===e.token&&!m.left)){e.retiredAt??=now;if(now-e.retiredAt>=INACTIVITY)ENTRY_RECEIPTS.delete(id);}
 }
 if(ENTRY_RECEIPTS.size>1024)for(const [id,e] of ENTRY_RECEIPTS){if(e.retiredAt!==undefined)ENTRY_RECEIPTS.delete(id);if(ENTRY_RECEIPTS.size<=1024)break;}
}
const roomCode=()=>C.randomBytes(4).toString('hex').slice(0,6).toUpperCase();
const secret=()=>C.randomBytes(24).toString('hex');
const fail=(error,code='invalid')=>({error,code});
const name=x=>typeof x==='string'?x.trim().slice(0,18)||'探險者':'探險者';
const normCode=x=>typeof x==='string'?x.trim().toUpperCase():'';
const isOnline=(m,now)=>!m.left&&now-m.seen<ONLINE_MS;
function makeMember(n,now){return {token:secret(),name:name(n),seen:now,seat:null,left:false,receipts:new Map()};}
function sweep(now){
 for(const [code,r] of ROOMS){
  if(now-r.last>INACTIVITY){ROOMS.delete(code);continue;}
  if(!r.state){
   const count=r.members.length;r.members=r.members.filter(m=>now-m.seen<120000);if(r.members.length!==count)r.rev++;
   if(!r.members.length){ROOMS.delete(code);continue;}
   if(!r.members.some(m=>m.token===r.host))r.host=r.members[0].token;
  }
 }
 pruneEntries(now);
 for(const [token,entry] of LEAVE_RECEIPTS)if(now-entry.at>=INACTIVITY)LEAVE_RECEIPTS.delete(token);
}
function recordLeave(r,m,now){
 LEAVE_RECEIPTS.set(m.token,{code:r.code,at:now});
 if(LEAVE_RECEIPTS.size>MAX_LEAVE_RECEIPTS)LEAVE_RECEIPTS.delete(LEAVE_RECEIPTS.keys().next().value);
}
function schedule(r,now,roll=false){
 const pace=E.PACES[r.settings.pace];
 r.lockUntil=now+(roll?pace.lockMs:0);
 r.aiAt=r.lockUntil+pace.botMs;
 r.deadline=r.lockUntil+r.settings.turnSeconds*1000;
}
function publicState(state){
 if(!state)return null;
 const {seed,diceState,...rest}=state;
 return structuredClone({...rest,loot:Object.fromEntries(Object.entries(rest.loot).map(([id,t])=>[id,E.hiddenLoot(t)]))});
}
function view(r,m,now){
 const members=r.state?r.state.players.map(p=>{
  const person=r.members.find(x=>x.seat===p.id&&!x.left);
  return {id:p.id,name:p.name,bot:p.bot,online:p.bot||!!(person&&isOnline(person,now)),host:!!(person&&person.token===r.host),you:person===m,ready:true};
 }):Array.from({length:r.total},(_,i)=>{
  const p=r.members[i];return p?{id:i,name:p.name,bot:false,online:isOnline(p,now),host:p.token===r.host,you:p===m,ready:true}:{id:i,name:r.settings.fillBots?'電腦座位':'等待真人',bot:true,online:r.settings.fillBots,host:false,you:false,ready:r.settings.fillBots};
 });
 return {code:r.code,total:r.total,settings:{...r.settings},canAdvance:r.host===m.token||!r.members.some(x=>x.token===r.host&&isOnline(x,now)),host:r.host===m.token,you:r.state?m.seat:r.members.indexOf(m),rev:r.rev,
  phase:r.state?r.state.phase:'lobby',members,state:publicState(r.state),serverAt:now,lastAction:r.lastAction?{...r.lastAction}:null,
  lockMs:Math.max(0,r.lockUntil-now),turnMs:r.state?.phase==='play'?Math.max(0,r.deadline-now):0};
}
function storeReceipt(m,key,entry){
 m.receipts.set(key,entry);
 if(m.receipts.size>RECEIPT_LIMIT)m.receipts.delete(m.receipts.keys().next().value);
}
function result(r,m,now,error,code){return {...(error?fail(error,code):{}),room:view(r,m,now)};}
function apply(r,actor,type,arg,now,source='human'){
 const next=structuredClone(r.state);
 // Each online die is generated from fresh server entropy; never expose its random state.
 if(type==='roll')next.diceState=C.randomBytes(4).readUInt32LE();
 const res=E.act(next,actor,type,arg,next.turnSerial,source==='timeout'?'timeout':'');
 if(!res.ok)return res;
 r.state=next;r.rev++;r.lastAction={player:actor,type,dir:type==='roll'?arg:null,source,sortie:next.sortie,rev:r.rev};schedule(r,now,type==='roll');return res;
}
function tick(r,now){
 if(!r.state||r.state.phase!=='play'||now<r.lockUntil)return;
 const p=E.active(r.state);
 if(p.bot&&now>=r.aiAt){const a=E.ai(r.state);if(a)apply(r,p.id,a.type,a.arg,now,'bot');return;}
 if(!p.bot&&now>=r.deadline)apply(r,p.id,'pass',undefined,now,'timeout');
}
function dispatch(d,now=Date.now()){
 sweep(now);
 if(!d||typeof d.op!=='string')return fail('請求格式錯誤');
 if(['create','join'].includes(d.op)&&d.entryId!==undefined){
  if(!validReceiptId(d.entryId))return fail('入房識別碼無效','invalid_entry');
  const prior=ENTRY_RECEIPTS.get(d.entryId);
  if(prior){
   if(prior.fingerprint!==entryFingerprint(d))return fail('入房識別碼已使用，請重新操作','entry_conflict');
   const rr=ROOMS.get(prior.code),person=rr?.members.find(m=>!m.left&&m.token===prior.token);
   if(person){person.seen=now;rr.last=now;tick(rr,now);return {token:person.token,room:view(rr,person,now),entryReplayed:true};}
   return fail('原房間或座位已失效，請重新建立或加入','entry_gone');
  }
 }
 if(d.op==='create'){
  if(ROOMS.size>=MAX_ROOMS)return fail('房間已滿，請稍後再試');
  if(!Number.isInteger(d.total)||d.total<2||d.total>6)return fail('人數須介於 2–6 人');
  let code;do{code=roomCode()}while(ROOMS.has(code));
  const m=makeMember(d.name,now);
  const r={code,total:d.total,settings:{...E.DEFAULT_SETTINGS},members:[m],host:m.token,rev:0,state:null,last:now,lockUntil:0,aiAt:0,deadline:0,lastAction:null};
  ROOMS.set(code,r);recordEntry(d,r,m);return {token:m.token,room:view(r,m,now)};
 }
 // A lost response must not resurrect a departed seat or report a successful
 // explicit departure as an unexplained disconnection. Only its own token can replay.
 const code=normCode(d.room), left=typeof d.token==='string'?LEAVE_RECEIPTS.get(d.token):null;
 if(left?.code===code){
  if(d.op==='leave')return {left:true,leaveReplayed:true};
  if(d.op==='state')return {...fail('已離開房間。','gone'),left:true};
 }
 const r=ROOMS.get(code);
 if(!r)return fail('房間不存在、已逾時或伺服器重新啟動','gone');
 if(d.op==='join'){
  if(r.state)return fail('遊戲已經開始，請向房主取得下一局房號');
  if(r.members.length>=r.total)return fail('房間已滿');
  const m=makeMember(d.name,now);r.members.push(m);r.rev++;r.last=now;recordEntry(d,r,m);return {token:m.token,room:view(r,m,now)};
 }
 const m=typeof d.token==='string'?r.members.find(x=>!x.left&&x.token===d.token):null;
 if(!m)return fail('此房間的玩家憑證已失效','gone');
 m.seen=now;r.last=now;
 if(d.op==='leave'){
  recordLeave(r,m,now);
  if(!r.state){r.members=r.members.filter(x=>x!==m);}
  else{m.left=true;r.state.players[m.seat].bot=true;r.rev++;}
  const live=r.members.filter(x=>!x.left);
  if(!live.length){ROOMS.delete(r.code);pruneEntries(now);return {left:true};}
  if(r.host===m.token)r.host=live[0].token;
  r.rev++;pruneEntries(now);return {left:true};
 }
 if(d.op==='state'){
  tick(r,now);
  if(validReceiptId(d.pendingId)){
   // A recovering client explicitly closes the uncertain operation. The Node
   // dispatcher serializes this with mutation attempts: whichever arrives first wins.
   // Legacy read-only polls remain read-only.
   if(d.resolvePending===true&&!m.receipts.has(d.pendingId)){
    // Invalidate any in-flight mutation based on the old revision, even
    // after the bounded receipt cache expires.
    r.rev++;
    const receipt={id:d.pendingId,op:null,accepted:false,rev:r.rev,code:'not_received'};
    storeReceipt(m,d.pendingId,{fingerprint:null,receipt,error:'先前操作未送達，請重新操作',code:'not_received'});
   }
   return {...result(r,m,now),receipt:m.receipts.get(d.pendingId)?.receipt||null};
  }
  return result(r,m,now);
 }
 if(!receiptOps.has(d.op))return mutate(r,m,d,now);
 if(d.requestId===undefined)return mutate(r,m,d,now); // Older Alpha clients remain compatible.
 if(!validReceiptId(d.requestId))return result(r,m,now,'操作識別碼無效','invalid_request');
 const key=d.requestId,fingerprint=C.createHash('sha256').update(JSON.stringify([d.op,d.rev,d.serial,d.action,d.arg,d.total,d.settings])).digest('hex');
 const prior=m.receipts.get(key);
 if(prior){
  if(prior.fingerprint!==null&&prior.fingerprint!==fingerprint)return result(r,m,now,'操作識別碼已使用，請重新同步','request_conflict');
  tick(r,now);return {...result(r,m,now,prior.error,prior.code),receipt:{...prior.receipt,replayed:true}};
 }
 const packet=mutate(r,m,d,now);
 const receipt={id:key,op:d.op,accepted:!packet.error,rev:r.rev,code:packet.code||'ok'};
 storeReceipt(m,key,{fingerprint,receipt,error:packet.error,code:packet.code});
 return {...packet,receipt};
}
function mutate(r,m,d,now){
 if(d.op==='settings'){
  if(r.host!==m.token)return result(r,m,now,'只有房主可以修改房間設定');
  if(r.state)return result(r,m,now,'探索開始後不可修改設定');
  if(d.rev!==r.rev)return result(r,m,now,'房間資料已更新，請重新儲存','stale');
  if(!Number.isInteger(d.total)||d.total<Math.max(2,r.members.length)||d.total>6||!E.validSettings(d.settings))return result(r,m,now,'設定無效或人數低於現有玩家');
  r.total=d.total;r.settings={...d.settings};r.rev++;return result(r,m,now);
 }
 if(d.op==='start'){
  if(r.host!==m.token)return result(r,m,now,'只有房主可以開始遊戲');
  if(r.state)return result(r,m,now,'遊戲已開始');
  if(d.rev!==r.rev)return result(r,m,now,'房間資料已更新，請再按開始','stale');
  if(r.members.some(x=>!isOnline(x,now)))return result(r,m,now,'有真人玩家離線，請等待重新連線或離開房間');
  if(!r.settings.fillBots&&r.members.length!==r.total)return result(r,m,now,'請等待所有真人座位加入');
  r.members.forEach((x,i)=>x.seat=i);
  r.state=E.create({total:r.total,humans:r.members.length,names:r.members.map(x=>x.name),seed:C.randomBytes(4).readUInt32LE(),settings:r.settings,treasureDraw:C.randomInt});
  r.lastAction=null;r.rev++;schedule(r,now);return result(r,m,now);
 }
 if(!r.state)return result(r,m,now,'等待房主開始');
 tick(r,now);
 if(d.rev!==r.rev)return result(r,m,now,'對局已更新，請重新操作','stale');
 if(d.op==='advance'){
  if(r.host!==m.token&&r.members.some(x=>x.token===r.host&&isOnline(x,now)))return result(r,m,now,'等待房主開始下一航次');
  if(!E.advance(r.state,C.randomInt))return result(r,m,now,'目前不能開始下一航次');
  r.lastAction=null;r.rev++;schedule(r,now);return result(r,m,now);
 }
 if(d.op!=='act')return result(r,m,now,'未知的操作');
 if(now<r.lockUntil)return result(r,m,now,'等待擲骰動畫完成','locked');
 if(r.state.phase!=='play'||E.active(r.state).id!==m.seat||E.active(r.state).bot)return result(r,m,now,'現在不是你的回合');
 if(d.serial!==r.state.turnSerial)return result(r,m,now,'回合已變更','stale');
 if(!['roll','collect','rest','pass'].includes(d.action))return result(r,m,now,'無效操作');
 const res=apply(r,m.seat,d.action,d.arg,now);
 return res.ok?result(r,m,now):result(r,m,now,res.error);
}
module.exports={dispatch,TURN_MS,ROLL_MS,BOT_MS,ROOMS};
