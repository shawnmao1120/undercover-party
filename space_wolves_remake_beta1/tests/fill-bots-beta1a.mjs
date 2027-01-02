import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import worker from '../dist/server/index.js';
const db=openDatabase(':memory:',new URL('../drizzle/',import.meta.url).pathname);
async function api(action,token,args={},want=200){
 const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token},body:JSON.stringify({action,mapVersion:'remake-beta1',...args})}),{DB:db.DB,PUBLIC_MODE:false});
 const body=await r.json();assert.equal(r.status,want,action+' '+JSON.stringify(body));return body;
}
try{
 for(const capacity of [4,8,15]){
  const host=crypto.randomUUID(),guest=crypto.randomUUID();
  const h=await api('create',host,{name:'Host',capacity,platform:true,title:'Beta room '+capacity,private:false});
  const code=h.room.code,g=await api('join',guest,{code,name:'Guest'});
  const rooms=await api('list',crypto.randomUUID());
  assert(rooms.rooms.some(x=>x.code===code&&x.game==='spacewolves'));
  await api('fillBots',guest,{epoch:0,requestId:crypto.randomUUID()},403);
  await api('fillBots',host,{epoch:0},400);
  await api('fillBots',host,{epoch:99,requestId:crypto.randomUUID()},409);
  const single=await api('addBot',host,{epoch:0,requestId:crypto.randomUUID()});
  const firstBot=single.room.roster.find(p=>p.bot).id;
  const requestId=crypto.randomUUID(),result=await api('fillBots',host,{epoch:0,requestId});
  assert.equal(result.confirmedRequest,requestId);assert.equal(result.room.roster.length,capacity);
  assert.equal(result.room.roster.filter(p=>p.bot).length,capacity-2);
  assert(result.room.roster.some(p=>p.id===firstBot));assert(result.room.roster.some(p=>p.id===h.me.id)&&result.room.roster.some(p=>p.id===g.me.id));
  assert(result.room.roster.filter(p=>p.bot).every(p=>p.ready&&p.online&&typeof p.look==='string'));assert.equal(new Set(result.room.roster.map(p=>p.id)).size,capacity);
  const full=await api('fillBots',host,{epoch:0,requestId:crypto.randomUUID()});assert.equal(full.room.roster.length,capacity);
  await api('addBot',host,{epoch:0,requestId},409);
  await api('removeBot',host,{epoch:0,target:firstBot});
  const same=await api('fillBots',host,{epoch:0,requestId});assert.equal(same.room.roster.length,capacity-1,'old retry must not refill after removal');
  const a=crypto.randomUUID(),b=crypto.randomUUID();
  const results=await Promise.all([api('fillBots',host,{epoch:0,requestId:a}),api('fillBots',host,{epoch:0,requestId:b})]);
  assert(results.every(x=>x.room.roster.length===capacity));
  const confirm=await api('sync',host,{epoch:0,checkRequestId:a});assert.equal(confirm.confirmedRequest,a);
  await api('ready',guest,{epoch:0,ready:true});const start=await api('start',host,{epoch:0});
  assert.equal(start.room.phase,'playing');assert.equal(start.room.roster.length,capacity);
  await api('fillBots',host,{epoch:start.room.epoch,requestId:crypto.randomUUID()},409);
  await api('leave',guest);await api('leave',host);
  console.log('PASS '+capacity+' seats, platform list, host-only, ready bots, real seats preserved, repeated/delayed/concurrent fill, confirmed receipt, start and playing guard');
 }
}finally{db.close()}
