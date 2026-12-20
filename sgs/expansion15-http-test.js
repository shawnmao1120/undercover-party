'use strict';
// True loopback HTTP transport; two distinct authenticated clients, controlled
// clock and deterministic deck seeds. No external deployment or human claim.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {server,sweep,audit,botDiagnostics}=require('./server');
const names=new Set(['徐晃','馬騰','姜維','左慈','張郃']);
const prompts=require('./expansion15').prompts;
const originalInt=crypto.randomInt,realNow=Date.now;
let seed=1,now=realNow();Date.now=()=>now;
crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/sgs/api';
 async function req(a,expected=200){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)}),v=await res.json();assert.equal(res.status,expected,JSON.stringify({a:{action:a.action,skill:a.skill},v}));return v
 }
 const worked={active:false,prompt:false,reconnect:false};let counter=0;
 for(let run=0;run<90&&!Object.values(worked).every(Boolean);run++){
  seed=(0x124580+Math.imul(run+1,2654435761))>>>0;
  const visitor=crypto.randomUUID(),entryId=crypto.randomBytes(16).toString('hex'),h=await req({action:'create',name:'HTTP host '+run,capacity:4,visitor,entryId}),j=await req({action:'join',code:h.code,name:'HTTP guest '+run,visitor:crypto.randomUUID(),entryId:crypto.randomBytes(16).toString('hex')});
  const action=(who,a,extra={},status=200)=>req({action:a,code:h.code,secret:who.secret,...extra},status);
  await action(h,'fillBots');await action(h,'settings',{settings:{response:30,cards14:run%2===0}});await action(h,'ready');await action(j,'ready');await action(h,'start');
  let hc=false,jc=false;
  for(let step=0;step<650;step++){
   let [v,w]=await Promise.all([action(h,'state'),action(j,'state')]);assert.equal(v.revision,w.revision);assert.equal(v.matchId,w.matchId);assert.equal(v.code,w.code);assert.deepEqual(v.skillFx164,w.skillFx164);
   if(v.deckCount!==undefined)audit(h.code);if(v.winner)break;
   if(v.deckCount!==undefined&&v.players.every(q=>q.hero)){
    for(const q of v.players.filter(q=>q.alive)){const peer=w.players.find(a=>a.id===q.id);
     assert(Number.isInteger(q.attackRange)&&q.attackRange>=1);assert.equal(q.attackRange,peer.attackRange);assert.deepEqual(q.wind,peer.wind);
     assert(Array.isArray(q.wind)&&q.wind.every(t=>['supply','order','orderActive','strategy:range','strategy:limit','form:weapon','form:wisdom','form:guard','awakened'].includes(t)));
     if(q.id!==v.me&&v.players.find(a=>a.id===v.me)?.alive)assert(q.distanceFromMe>=1);
    }
   }
   assert(v.players.every(q=>!Object.hasOwn(q,'hand')&&!Object.hasOwn(q,'secret')));assert(w.players.every(q=>!Object.hasOwn(q,'hand')&&!Object.hasOwn(q,'secret')));
   if(v.pending&&v.pending.actor!==v.me)assert.equal(v.pending.expOptions12,undefined);
   if(w.pending&&w.pending.actor!==w.me)assert.equal(w.pending.expOptions12,undefined);
   if(w.offers?.length&&!jc){await action(j,'select',{hero:w.offers[0].name});await action(j,'autoPlay',{enabled:true});jc=true;continue}
   if(v.offers?.length&&!hc){let o=v.offers.find(q=>names.has(q.name));if(!o)break;await action(h,'select',{hero:o.name});hc=true;continue}
   const prompt=v.phase==='exp12'&&v.pending?.actor===v.me&&prompts.has(v.pending.skillName)&&v.pending.expOptions12?.length,active=v.exp15?.active?.length;
   if((prompt&&!worked.prompt)||(active&&!worked.active)){
    const a=prompt?'respond':'skill',extra=prompt?v.pending.expOptions12[0]:{skill:v.exp15.active[0],...v.exp15.options[0]};
    assert.deepEqual(w.exp15.options,[]);assert(!Object.hasOwn(v.pending||{},'ai15Damage'));
    const stale=await action(h,a,{...extra,revision:v.revision-1,requestId:'httpstale_'+run+'_'+step},400);assert.match(stale.error,/過期/);
    const invalid=prompt?{...extra,target:'unknown_target'}:{...extra,target:'unknown_target'};
    await action(h,a,{...invalid,revision:v.revision,requestId:'httpinvalid_'+run+'_'+step},400);
    const still=await action(h,'state');assert.equal(still.revision,v.revision);audit(h.code);
    const payload={...extra,revision:v.revision,requestId:'httpvalid_'+run+'_'+step};
    const replies=await Promise.all([action(h,a,payload),action(h,a,payload)]);assert.equal(replies[0].revision,replies[1].revision);assert.equal(replies[0].revision,v.revision+1);audit(h.code);
    await action(h,a,{...payload,cardId:99999},400);
    const guest=await action(j,'state');assert.equal(guest.revision,replies[0].revision);assert.deepEqual(guest.skillFx164,replies[0].skillFx164);
    worked[prompt?'prompt':'active']=true;console.log('PASS HTTP concurrent duplicate, invalid option, privacy, revision',prompt?v.pending.skillName:extra.skill);
    if(!worked.reconnect){
     let prev=await action(h,'state');await action(j,'state');
     // Disconnect host >15s while guest stays online, then run paced server.
     now+=16000;sweep();for(let k=0;k<20;k++){now+=1300;sweep();await action(j,'state')}
     const after=await req({action:'resume_entry',visitor,entryId});assert.equal(after.me,h.me);assert.equal(after.secret,h.secret);assert.equal(after.matchId,h.matchId||prev.matchId);assert(after.revision>prev.revision);audit(h.code);
     const staleAgain=await action(h,a,{...extra,revision:prev.revision,requestId:'httpoffline_'+run+'_'+step},400);assert.match(staleAgain.error,/過期|時|最新狀態|不可操作/);
     worked.reconnect=true;console.log('PASS HTTP offline AI takeover, entry receipt resume, stale operation rejected',after.revision-prev.revision,'revisions');
    }
    break;
   }
   if(v.phase==='play'&&v.turn===v.me&&!v.pending){await action(h,'end');continue}
   if(v.phase==='discard'&&v.turn===v.me){await action(h,'discard',{cardIds:v.hand.slice(0,Math.max(0,v.hand.length-v.exp12.handLimit)).map(c=>c.id)});continue}
   if(v.pending?.actor===v.me){let resp=await fetch(url,{method:'POST',body:JSON.stringify({action:'respond',code:h.code,secret:h.secret,cardId:null,revision:v.revision,requestId:'httpdecline_'+run+'_'+step})});if(resp.status!==200)break;continue}
   now+=1300;sweep();
  }
  try{await action(h,'leave');await action(j,'leave')}catch{}
 }
 assert.deepEqual(worked,{active:true,prompt:true,reconnect:true});console.log('PASS full HTTP suite')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();Date.now=realNow;crypto.randomInt=originalInt});
