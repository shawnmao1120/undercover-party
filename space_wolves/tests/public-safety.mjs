import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {makeHandler} from '../dist/server/index.js';
import {openDatabase} from '../server/sqlite.mjs';

const dir=mkdtempSync(join(tmpdir(),'space-wolves-public-cap-'));
const dbfile=join(dir,'room.sqlite');
let db=openDatabase(dbfile,resolve('drizzle')),now=Date.now();
const app=makeHandler({},()=>now);
async function call(action,body={},token=crypto.randomUUID(),pub=true){
 const r=await app.fetch(new Request('https://local.test/api/room',{method:'POST',headers:{'content-type':'application/json',origin:'https://local.test',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...body})}),{DB:db.DB,PUBLIC_MODE:pub});
 return {status:r.status,state:await r.json(),token};
}
const count=async(table)=>(await db.DB.prepare('SELECT COUNT(*) AS n FROM '+table).first()).n;
try{
 assert.equal((await call('create',{name:'Missing',capacity:4},null)).status,400);
 const tries=await Promise.all(Array.from({length:15},(_,i)=>call('create',{name:'Room'+i,capacity:4,PUBLIC_MODE:false})));
 const good=tries.filter(x=>x.status===200),bad=tries.filter(x=>x.status===429);
 assert.equal(good.length,8);assert.equal(bad.length,7);assert(bad.every(x=>x.state.key==='room_limit'));
 assert.equal(await count('sw_rooms'),8);assert.equal(await count('sw_players'),8);
 const host=good[0],code=host.state.room.code;
 const replay=await call('create',{name:'Retry',capacity:4},host.token);
 assert.equal(replay.state.room.code,code);assert.equal(replay.state.me.id,host.state.me.id);
 const joined=await call('join',{name:'Guest',code});assert.equal(joined.status,200);
 const foreign=await call('join',{name:'Guest',code:good[1].state.room.code},joined.token);
 assert.equal(foreign.status,409);assert.equal(await count('sw_players'),9);
 console.log('PASS public cap: 15 concurrent create attempts, 8 persistent rooms, 7 bounded rejections, no orphan seats, idempotent recovery and join at cap');
 db.close();db=openDatabase(dbfile,resolve('drizzle'));
 assert.equal((await call('create',{name:'After restart',capacity:4})).status,429);
 assert.equal(await count('sw_rooms'),8);
 now+=4*60*1000;
 const liveLobby=await call('sync',{epoch:0,trail:[]},host.token);assert.equal(liveLobby.status,200);
 const reclaimed=await call('create',{name:'Reclaimed',capacity:4});assert.equal(reclaimed.status,200);
 assert.equal(await count('sw_rooms'),2);
 assert.equal((await call('sync',{epoch:0,trail:[]},good[1].token)).status,401);
 const reclaimGuest=await call('join',{name:'GuestTwo',code:reclaimed.state.room.code});assert.equal(reclaimGuest.status,200);
 console.log('PASS abandoned single-human waiting rooms release capacity after 3 idle minutes; two-human room preserved');
 now+=21*60*1000;
 const live=await call('sync',{epoch:0,trail:[]},host.token);assert.equal(live.status,200);
 const next=await call('create',{name:'New',capacity:4});assert.equal(next.status,200);
 assert.equal(await count('sw_rooms'),2);
 assert.equal((await call('sync',{epoch:0,trail:[]},host.token)).status,200);
 assert.equal((await call('sync',{epoch:0,trail:[]},good[1].token)).status,401);
 console.log('PASS persistent cap across engine restart; idle rooms reclaimed while refreshed active room preserved');
 const priv=await Promise.all(Array.from({length:8},(_,i)=>call('create',{name:'Private'+i,capacity:4},crypto.randomUUID(),false)));
 assert(priv.every(x=>x.status===200));assert.equal(await count('sw_rooms'),10);
 console.log('PASS private mode preserves previous room capacity behavior; no new public policy applied');
}finally{db.close();rmSync(dir,{recursive:true,force:true})}
