import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {startServer} from '../server/index.mjs';
import {isFree,lineVisible} from '../dist/server/index.js';
const dir=mkdtempSync(join(tmpdir(),'sw-v102-')),dbPath=join(dir,'game.sqlite');
let app,sql;
const timings=[];
function boundaryPair(distance){
 for(let y=2;y<44;y+=.5)for(let x=2;x<62;x+=.5)for(const [dx,dy] of [[distance,0],[0,distance]]){
  const b=[x+dx,y+dy];if(isFree(x,y)&&isFree(...b)&&lineVisible(x,y,...b,null,6.6))return [[x,y],b];
 }
 throw Error('Missing clear boundary fixture');
}
try{
 app=await startServer({port:0,dbPath});sql=new DatabaseSync(dbPath);sql.exec('PRAGMA busy_timeout=3000');
 async function api(action,data={},token){
  const start=performance.now();
  const r=await fetch(app.url+'/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})});
  const body=await r.json();assert.equal(r.status,200,JSON.stringify({action,body}));assert(body.ok);
  if(action==='sync')timings.push(performance.now()-start);return body;
 }
 const [pair6,pair54]=[boundaryPair(6.25),boundaryPair(5.7)];
 const rooms=[];
 for(const [n,radius] of [[4,6.6],[8,6],[15,5.4]]){
  // All use capacity 15; the actual start roster, not configured capacity, determines the radius.
  const host=await api('create',{name:'測試房主'+n,capacity:15}),code=host.room.code;
  const guests=await Promise.all(Array.from({length:n-1},(_,i)=>api('join',{code,name:'測試'+n+'-'+i})));
  const players=[host,...guests];assert.equal(new Set(players.map(p=>p.me.id)).size,n);
  await Promise.all(guests.map(p=>api('ready',{ready:true},p.token)));
  const started=await api('start',{},host.token),epoch=started.room.epoch;
  const sync=p=>api('sync',{epoch,trail:[]},p.token),views=await Promise.all(players.map(sync));
  assert.equal(started.room.normalSight,radius);
  assert(views.every(v=>v.me.sightRadius===radius&&v.room.normalSight===radius));
  const crew=views.find(v=>v.me.role==='crew'),target=views.find(v=>v.me.id!==crew.me.id);
  const crewPlayer=players.find(p=>p.me.id===crew.me.id);
  const place=(v,xy)=>sql.prepare('UPDATE sw_players SET x=?,y=? WHERE id=?').run(...xy,v.me.id);
  for(const [pair,visible] of [[pair6,n===4],[pair54,n<=8]]){
   place(crew,pair[0]);place(target,pair[1]);
   const snapshot=await sync(crewPlayer);assert.equal(snapshot.players.some(p=>p.id===target.me.id),visible);
   assert(snapshot.room.roster.every(p=>!('role'in p)));
  }
  // A reconnect, background or leaver never changes the stored opening player count.
  const reconnect=await sync(crewPlayer);assert.equal(reconnect.me.id,crew.me.id);assert.equal(reconnect.me.sightRadius,radius);
  rooms.push({players,sync,code,epoch,radius});
  console.log('PASS v102 HTTP room '+n+' seats: capacity-independent sight '+radius+', server filtering, role privacy, reconnect');
 }
 for(let round=0;round<8;round++){
  const snapshots=await Promise.all(rooms.flatMap(r=>r.players.map(r.sync)));
  assert.equal(snapshots.length,27);
  assert(snapshots.every(s=>s.room.phase==='playing'&&s.me.sightRadius===s.room.normalSight));
 }
 const sorted=timings.slice().sort((a,b)=>a-b),p=(n)=>Math.round(sorted[Math.floor((sorted.length-1)*n)]);
 console.log('PASS V1.0.2 local HTTP concurrent load '+JSON.stringify({rooms:3,seats:27,bursts:8,syncs:timings.length,p50ms:p(.5),p95ms:p(.95),maxms:p(1)}));
}finally{if(sql)sql.close();if(app)await app.close();rmSync(dir,{recursive:true,force:true})}
