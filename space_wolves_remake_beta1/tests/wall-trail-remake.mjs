import assert from 'node:assert/strict';
import worker,{isFree,SWNavigation as N,validateTrail} from '../dist/server/index.js';
import {openDatabase} from '../server/sqlite.mjs';
const walk=3.7,boost=5;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const safeLeg=(a,b)=>N.clearSegment(a.x,a.y,b.x,b.y);
const nearWall={x:63.81953781761237,y:10.508627266926267};
assert(isFree(nearWall.x,nearWall.y));
assert(!isFree(+nearWall.x.toFixed(3),+nearWall.y.toFixed(3)),'old 3-decimal packet entered the wall');
const nearBefore={x:63.708,y:10.562,moved_at:1000};
assert(safeLeg(nearBefore,nearWall));
assert.deepEqual(validateTrail(nearBefore,[nearWall],1150),nearWall);
assert.equal(validateTrail(nearBefore,[{x:+nearWall.x.toFixed(3),y:+nearWall.y.toFixed(3)}],1150),null);
console.log('PASS real reproduced wall-edge case: exact coordinate accepted; old rounded packet rejected');
let seed=12837;
const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
let samples=0,batches=0,turns=0,merged=0;
function simulation(start,dt,frames,step,speed=walk){
 const p={...start,face:1};let last={x:p.x,y:p.y,moved_at:0,mobility:speed===boost,alive:1,boost_until:speed===boost?1e8:0,boost_from:0},trail=[],now=0,batchStart=0;
 const trace=leg=>{
  const from=trail.at(-1)||last,len=trail.length;
  assert(safeLeg(from,leg),'captured leg crosses blocked space');
  assert(N.appendTrail(trail,last,leg.x,leg.y));
  assert.deepEqual(trail.at(-1),{x:leg.x,y:leg.y});
  if(trail.length===len)merged++;
  samples++;
 };
 const flush=()=>{
  if(!trail.length)return;
  const packet=JSON.parse(JSON.stringify(trail)); // exact transport, no coordinates rounded
  assert(packet.length<=40);
  const dest=validateTrail(last,packet,now);
  assert(dest,JSON.stringify({last,packet,now,dt}));
  assert.equal(dest.x,p.x);assert.equal(dest.y,p.y);
  last={...last,...dest,moved_at:now};trail=[];batches++;batchStart=now;
 };
 for(let i=0;i<frames;i++){
  now+=dt*1000;
  let legs=0,length=0,prior={x:p.x,y:p.y};
  step(p,dt*speed,(v)=>{length+=dist(prior,v);prior={x:v.x,y:v.y};legs++;trace(v)},i);
  if(legs>1)turns++;
  assert(length<=dt*speed+1e-8,'slide/route exceeded frame movement budget');
  assert(isFree(p.x,p.y),'movement entered blocked space');
  // Vary batching from 150 to 800 ms. Respect the actual protocol queue cap.
  if(now-batchStart>=150+i%8*90||trail.length>=36)flush();
 }
 flush();
 return p;
}
for(let i=0;i<2000;i++){
 const p={x:rand()*84,y:rand()*53};if(!isFree(p.x,p.y))continue;
 const dt=[1/60,1/30,.08,1/120][i%4];let angle=rand()*Math.PI*2;
 simulation(p,dt,260,(p,d,t,j)=>{if(j%50===0)angle=rand()*Math.PI*2;N.manual(p,Math.cos(angle)*d,Math.sin(angle)*d,t)},i%9===0?boost:walk);
}
assert(samples>100000&&turns>0&&merged>0);
console.log('PASS manual/joystick wall slides and corners: '+samples+' exact legs, '+batches+' accepted batches, '+turns+' multi-leg frames, '+merged+' safe merges');
const destinations=[{x:80.5,y:24.5},{x:9.5,y:12.5},{x:33.5,y:44.5},{x:69.5,y:32.5},{x:48.5,y:7.5}];
let routeCount=0;
for(const goal of destinations){
 const start={x:41.5,y:27.5},route=N.plan(start.x,start.y,goal.x,goal.y);assert(route?.length);
 const end=simulation(start,1/30,2000,(p,d,t)=>N.follow(p,route,d,t));
 assert(dist(end,goal)<1e-6);routeCount++;
}
console.log('PASS '+routeCount+' complete cross-ship auto-navigation routes with exact turn waypoints');
const anchor={x:41.5,y:27.5,moved_at:1000},blocked={x:-1,y:-1};
assert.equal(validateTrail(anchor,[blocked],1500),null);
assert.equal(validateTrail(anchor,[{x:41.5,y:29.5}],3000),null,'jump >1.5 remains rejected');
const runaway=[{x:41.5,y:28.5},{x:41.5,y:29.5},{x:41.5,y:30.5}];
assert(runaway.every((v,i)=>safeLeg(i?runaway[i-1]:anchor,v)));
assert.equal(validateTrail(anchor,runaway,1120),null,'speed limit remains enforced');
assert.equal(validateTrail(anchor,Array(41).fill({x:anchor.x,y:anchor.y}),1500),null);
assert.equal(validateTrail(anchor,[{x:NaN,y:27.5}],1500),null);
console.log('PASS blocked positions, excessive step/speed, malformed and oversized packets still rejected');
// Exercise actual Worker sync with a synthetic private room and a valid wall-edge position.
const db=openDatabase(':memory:',new URL('../drizzle/',import.meta.url).pathname);
const token=crypto.randomUUID();
async function api(action,data={}){
 const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token},body:JSON.stringify({action,mapVersion:'remake-beta1',...data})}),{DB:db.DB,PUBLIC_MODE:false});
 const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));return b;
}
try{
 let state=await api('create',{name:'wall smoke',capacity:4});
 state=await api('fillBots',{epoch:0,requestId:crypto.randomUUID()});
 state=await api('start',{epoch:0});
 const put=async()=>{await db.DB.prepare('UPDATE sw_players SET x=?,y=?,moved_at=? WHERE id=?').bind(nearBefore.x,nearBefore.y,Date.now()-300,state.me.id).run()};
 await put();
 let next=await api('sync',{epoch:state.room.epoch,seq:state.me.seq+1,trail:[nearWall],face:1});
 assert.equal(next.corrected,false);assert.equal(next.me.x,nearWall.x);assert.equal(next.me.y,nearWall.y);
 next=await api('sync',{epoch:state.room.epoch,seq:next.me.seq+1,trail:[blocked],face:1});
 assert.equal(next.corrected,true);assert.equal(next.me.x,nearWall.x);assert.equal(next.me.y,nearWall.y);
 await api('leave');
 console.log('PASS actual authenticated Worker: legal wall coordinate accepted; invalid position corrected');
}finally{db.close()}
