'use strict';
// Local independent HTTP clients; game time advances without live server traffic.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {server,sweep,audit,settlements,acknowledge,botDiagnostics}=require('./server');
let now=Date.now(),real=Date.now;Date.now=()=>now;
const rand=crypto.randomInt;let seed=0x20cc1001;crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const uid=()=>crypto.randomBytes(16).toString('hex');
async function main(){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port+'/sgs/api';
 async function http(a,error){const r=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});const v=await r.json();if(error){assert.equal(r.status,400,JSON.stringify(v));assert.match(v.error,error)}else assert.equal(r.status,200,JSON.stringify(v));return v}
 const go=(p,action,extra={},err)=>http({code:p.code,secret:p.secret,action,...extra},err);
 const state=p=>go(p,'state');
 for(const capacity of [4,5,6,7,8]){
  const create={action:'create',name:'RC host '+capacity,capacity,private:true,password:'rc-local',visitor:crypto.randomUUID(),entryId:uid()};
  const h=await http(create),ps=[h];
  const repeat=await http(create);assert.equal(repeat.secret,h.secret);assert.equal(repeat.code,h.code);
  await http({action:'join',code:h.code,name:'wrong',password:'bad'},/密碼/);
  for(let i=1;i<capacity;i++){const req={action:'join',code:h.code,roomId117:h.roomId117,name:'RC '+i,password:'rc-local',visitor:crypto.randomUUID(),entryId:uid()};const p=await http(req);ps.push(p);const replay=await http({...req,action:'resume_entry'});assert.equal(replay.me,p.me);assert.equal(replay.secret,p.secret)}
  await go(ps[1],'settings',{settings:{cards14:true}},/房主/);
  await go(h,'settings',{settings:{cards14:capacity%2===0,shuffle:false,result:60}});
  const s=await state(h),ready={revision:s.revision,requestId:uid()};
  const pair=await Promise.all([go(h,'ready',ready),go(h,'ready',ready)]);
  assert.equal(pair[0].revision,pair[1].revision);assert.equal(pair[0].players.find(q=>q.id===h.me).ready,true);
  await go(h,'capacity',{...ready,capacity:8},/重複請求內容不同/);
  await go(h,'start',{},/全員準備/);
  for(const p of ps.slice(1))await go(p,'ready');
  await go(h,'start');
  let views=await Promise.all(ps.map(state));const lord=views.findIndex(v=>v.role==='主公');
  await go(ps[lord],'select',{hero:views[lord].offers[0].name,revision:views[lord].revision,requestId:uid()});
  views=await Promise.all(ps.map(state));
  await Promise.all(ps.map((p,i)=>i===lord?Promise.resolve():go(p,'select',{hero:views[i].offers[0].name,revision:views[i].revision,requestId:uid()})));
  let before=await state(h);assert(before.players.every(q=>q.hero));assert(before.matchId);audit(h.code);
  // Stop the host's network traffic. Other independent seats keep polling.
  for(let i=0;i<14;i++){now+=5000;sweep();await Promise.all(ps.slice(1).map(state))}
  let offline=await state(ps[1]);assert.notEqual(offline.host,h.me);assert.equal(offline.players.find(q=>q.id===h.me).online,false);
  const rejoined=await state(h);assert.equal(rejoined.me,h.me);assert.equal(rejoined.role,before.role);assert.equal(rejoined.matchId,before.matchId);assert.equal(rejoined.players.find(q=>q.id===h.me).online,true);
  await go({...h,secret:'wrong'},'state',{},/憑證/);
  // If the game already ended during an outage, go straight to settlement.
  for(const p of ps){const v=await state(p);if(!v.winner&&v.players.find(q=>q.id===v.me).alive)await go(p,'autoPlay',{enabled:true})}
  let v,steps=0,last=-1,publicEvents=new Map();
  for(;steps<4000;steps++){
   if(steps%5===0){views=await Promise.all(ps.map(state));v=views[0];assert(v.revision>=last);last=v.revision;
    for(const w of views){assert.equal(w.matchId,before.matchId);assert.equal(w.revision,v.revision);for(const key of ['combatFx','skillFx164','cards14Fx','groupCastFx','chainFx175','logOrder175']){assert.deepEqual(w[key],v[key]);for(const e of w[key]||[]){if(!e||typeof e!=='object'||e.seq===undefined)continue;const id=key+':'+e.seq;const old=publicEvents.get(id);if(old)assert.deepEqual(e,old);else publicEvents.set(id,e)}}
     for(const q of w.players){assert(!('hand' in q)&&!('secret' in q));if(q.id!==w.me&&q.id!==w.lord&&q.alive&&!w.winner)assert.equal(q.role,undefined)}
     if(w.pending?.actor!==w.me){assert.equal(w.pending?.expOptions12,undefined);assert.equal(w.pending?.guanxingCards,undefined);assert.equal(w.pending?.yijiCards,undefined)}
    }audit(h.code);if(v.winner)break
   }
   now+=1300;sweep()
  }
  assert(v?.winner,'match did not complete');assert.deepEqual(botDiagnostics(h.code),{});const rec=settlements().filter(x=>x.match===before.matchId);assert.equal(rec.length,1);assert.equal(rec[0].players.length,capacity);
  const host=ps.find(p=>p.me===v.host);assert(host);
  for(const p of ps){const x=await state(p);await go(p,'reset',{requestId:uid(),actionContext123:x.actionContext123})}
  const lobby=await state(host);assert.equal(lobby.started,false);assert.equal(lobby.phase,'lobby');assert.equal(lobby.players.length,capacity);assert(lobby.players.every(q=>!q.ready));assert.equal(lobby.matchId,undefined);
  // Old ready receipt survives the reset: retry must not toggle the new lobby.
  await go(h,'ready',ready);assert.equal((await state(h)).players.find(q=>q.id===h.me).ready,false);
  for(const p of ps)await go(p,'ready');
  const second=await go(host,'start');assert.notEqual(second.matchId,before.matchId);assert(second.revision>v.revision);
  await go(h,'reset',{actionContext123:v.actionContext123,requestId:uid()},/房間狀態已變更/);
  for(const p of ps)await go(p,'leave');
  assert.equal((await http({action:'list'})).rooms.some(q=>q.code===h.code),false);acknowledge([before.matchId]);
  console.log('PASS',capacity,'independent clients: duplicate entry/action, private room, concurrent selection, host outage/rejoin, public event consistency, complete match, same-room rematch',steps,'steps',publicEvents.size,'events');
 }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{Date.now=real;crypto.randomInt=rand;server.closeAllConnections();server.close()});
