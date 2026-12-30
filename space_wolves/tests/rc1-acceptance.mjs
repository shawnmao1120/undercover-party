
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {makeHandler} from '../dist/server/index.js';
const db=openDatabase(':memory:',new URL('../drizzle/',import.meta.url).pathname);
let now=Date.now();const worker=makeHandler({},()=>now);
const advance=ms=>{now+=ms};
const id=()=>crypto.randomUUID();
async function api(action,token,data={},status=200){
 const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token},body:JSON.stringify({action,...data})}),{DB:db.DB,PUBLIC_MODE:true});
 const a=await r.json();assert.equal(r.status,status,action+': '+JSON.stringify(a));return a
}
function pass(t){console.log('PASS '+t)}
const mk=(t,cap,priv=false)=>api('create',t,{name:'RC1 Host',capacity:cap,platform:true,title:'RC1 Test',private:priv,password:priv?'test-password':''});
const join=(t,c,priv=false)=>api('join',t,{code:c,name:'RC1 Guest',password:priv?'test-password':''});
const sync=(t,e)=>api('sync',t,{epoch:e});
const leave=(t,e)=>api('leave',t,{epoch:e});
try{
 let a=id(),b=id(),A=await mk(a,2),c=A.room.code,B=await join(b,c);
 await api('start',a,{epoch:0},409);await api('ready',b,{epoch:0,ready:true});A=await api('start',a,{epoch:0});let ep=A.room.epoch;B=await sync(b,ep);assert.equal(A.room.phase,'playing');assert.notEqual(A.me.role,B.me.role);
 advance(1000);B=await api('sync',b,{epoch:ep,seq:B.me.seq+1,trail:[{x:29,y:21.6}],face:1});assert.equal(B.corrected,false);A=await sync(a,ep);assert.ok(A.players.some(p=>p.id===B.me.id&&Math.abs(p.y-21.6)<.01));
 const [wt,ct,w,crew]=A.me.role==='wolf'?[a,b,A,B]:[b,a,B,A];await api('kill',wt,{epoch:ep,target:crew.me.id},409);advance(8000);await sync(a,ep);await sync(b,ep);advance(8000);await sync(a,ep);await sync(b,ep);
 const W=await api('kill',wt,{epoch:ep,target:crew.me.id});const C=await sync(ct,ep);assert.equal(W.room.phase,'finished');assert.equal(C.room.phase,'finished');assert.equal(W.room.result.winner,'wolf');assert.equal(C.me.alive,false);pass('full two-client round: readiness, movement, visibility, cooldown, kill, both clients receive winner');
 A=await api('return',a,{epoch:ep});ep=A.room.epoch;assert.equal(A.room.phase,'lobby');assert.equal((await sync(b,ep)).room.phase,'lobby');await leave(b,ep);await leave(a,ep);assert.ok(!(await api('list',id())).rooms.some(r=>r.code===c));pass('return, epoch reset and room cleanup');
 a=id();b=id();A=await mk(a,8,true);c=A.room.code;B=await join(b,c,true);await api('capacity',b,{epoch:0,capacity:4},403);await api('capacity',a,{epoch:0,capacity:4});const rid=id();A=await api('addBot',a,{epoch:0,requestId:rid});const dup=await api('addBot',a,{epoch:0,requestId:rid});assert.equal(dup.room.roster.length,3);A=await api('addBot',a,{epoch:0,requestId:id()});assert.equal(A.room.roster.length,4);await api('capacity',a,{epoch:0,capacity:3},409);await api('ready',b,{epoch:0,ready:true});A=await api('start',a,{epoch:0});ep=A.room.epoch;B=await sync(b,ep);
 const botPositions=async()=>new Map((await db.DB.prepare('SELECT id,x,y FROM sw_players WHERE room_code=? AND is_bot=1').bind(c).all()).results.map(p=>[p.id,p.x+','+p.y]));
 let positions=await botPositions(),moved=false;
 for(let i=0;i<14;i++){advance(1000);A=await sync(a,ep);const current=await botPositions();for(const [bot,pos] of current)if(positions.has(bot)&&positions.get(bot)!==pos)moved=true;positions=current}
 assert.ok(moved);assert.equal(A.room.roster.find(p=>p.id===B.me.id).online,false);let re=await sync(b,ep);assert.equal(re.me.id,B.me.id);assert.equal(re.room.epoch,ep);A=await sync(a,ep);assert.equal(A.room.roster.find(p=>p.id===B.me.id).online,true);pass('AI motion, duplicate AI request, capacity permissions, offline/reconnect preserves player and epoch');
 A=await api('return',a,{epoch:ep});ep=A.room.epoch;await leave(a,ep);B=await sync(b,ep);assert.equal(B.me.host,true);await leave(b,ep);assert.ok(!(await api('list',id())).rooms.some(r=>r.code===c));pass('host transfer and cleanup');
 console.log('ALL EXTENDED RC1 TESTS PASS');
}finally{db.close()}
