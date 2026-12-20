'use strict';
// Beta 1: run independent HTTP sessions against the real game server.
// Fake game time accelerates bot actions; no production endpoints are used.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {server,sweep,audit,botDiagnostics}=require('./server');
const realNow=Date.now;let now=realNow();Date.now=()=>now;
const publicKeys=['logs','logOrder175','combatFx','skillFx164','cards14Fx','chainFx175','groupCastFx'];
let seed=0x20be7a1;const rand=crypto.randomInt;
crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const uniq=()=>crypto.randomBytes(16).toString('hex');
async function main(){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port+'/sgs/api';
 async function http(a,expectError=false){const response=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});const v=await response.json();assert.equal(response.ok,!expectError,JSON.stringify(v));return v}
 const go=(p,action,extra={},expected=false)=>http({code:p.code,secret:p.secret,action,...extra},expected);
 const events=new Set(),heroes=new Set();
 for(const capacity of [4,6,8]){
  const h=await http({action:'create',name:'Beta validation '+capacity,capacity,visitor:crypto.randomUUID(),entryId:uniq()});
  const ps=[h];for(let j=1;j<capacity;j++)ps.push(await http({action:'join',code:h.code,name:'Client '+j,visitor:crypto.randomUUID(),entryId:uniq()}));
  await go(h,'settings',{settings:{cards14:true}});
  for(const p of ps)await go(p,'ready');await go(h,'start');
  let views=await Promise.all(ps.map(p=>go(p,'state')));const lord=views.findIndex(v=>v.role==='主公');
  for(const j of [lord,...ps.map((_,i)=>i).filter(i=>i!==lord)]){const v=await go(ps[j],'state');assert(v.offers.length);await go(ps[j],'select',{hero:v.offers[0].name})}
  for(const p of ps)await go(p,'autoPlay',{enabled:true});
  let steps=0,checks=0,priorRevision=-1,matchId,prior=new Map();
  for(;steps<3500;steps++){
   if(steps%4===0){
    views=await Promise.all(ps.map(p=>go(p,'state')));const first=views[0];
    assert(first.revision>=priorRevision);priorRevision=first.revision;
    if(!matchId)matchId=first.matchId;assert.equal(first.matchId,matchId);
    for(const v of views){assert.equal(v.revision,first.revision);assert.equal(v.matchId,matchId);
     for(const key of publicKeys)assert.deepEqual(v[key],first[key], 'divergence '+key);
     for(const player of v.players){assert.equal(player.hand,undefined);assert.equal(player.secret,undefined);if(player.alive&&player.id!==v.me&&player.id!==v.lord&&!v.winner)assert.equal(player.role,undefined);if(player.hero)heroes.add(player.hero)}
    }
    for(const key of ['combatFx','skillFx164','cards14Fx','chainFx175','groupCastFx']){
     for(const e of first[key]||[]){const id=key+':'+e.seq;const old=prior.get(id);if(old)assert.deepEqual(e,old,'mutable event '+id);else prior.set(id,e);
      assert(!('secret' in e)&&!('hand' in e));if(e.name||e.weapon)events.add(e.name||e.weapon)}
    }
    audit(h.code);checks++;
    if(steps===0){await go({...h,secret:'invalid'},'state',{},true);const reconnect=await go(h,'state');assert.equal(reconnect.revision,first.revision);assert.deepEqual(reconnect.hand,first.hand)}
    if(first.winner){assert(views.every(v=>v.winner===first.winner));assert.deepEqual(botDiagnostics(h.code),{});console.log('PASS HTTP',capacity,'clients',steps,'steps',checks,'snapshot checks',first.winner,'events',prior.size,'botDiagnostics',JSON.stringify(botDiagnostics(h.code)));break}
   }
   now+=1500;sweep()
  }
  assert(steps<3500,'unfinished '+capacity);
  for(const p of ps)await go(p,'leave');
 }
 console.log('PASS distinct heroes '+heroes.size+'; presented event types '+events.size);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{Date.now=realNow;crypto.randomInt=rand;server.closeAllConnections();server.close()});
