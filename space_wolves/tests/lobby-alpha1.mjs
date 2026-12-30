import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {makeHandler} from '../dist/server/index.js';
const db=openDatabase(':memory:',new URL('../drizzle/',import.meta.url).pathname);
const worker=makeHandler({},()=>Date.now());
const A=crypto.randomUUID(),B=crypto.randomUUID(),C=crypto.randomUUID(),D=crypto.randomUUID();
async function api(action,token,data={},status=200){
 const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token},body:JSON.stringify({action,...data})}),{DB:db.DB,PUBLIC_MODE:true});
 const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out
}
try{
 let a=await api('create',A,{name:'測試房主',capacity:8,platform:true,title:'Alpha 1 公開房',private:false});
 const code=a.room.code;
 let list=await api('list',C);assert.equal(list.rooms.length,1);assert.equal(list.rooms[0].code,code);assert.equal(list.rooms[0].count,1);assert.equal(list.rooms[0].private,false);
 const b=await api('join',B,{name:'測試玩家',code,roomId117:list.rooms[0].roomId117});
 assert.equal(b.room.roster.length,2);
 await api('capacity',B,{epoch:0,capacity:4},403);
 await api('capacity',A,{epoch:0,capacity:4}); 
 await api('addBot',A,{epoch:0,requestId:crypto.randomUUID()});
 await api('addBot',A,{epoch:0,requestId:crypto.randomUUID()});
 await api('capacity',A,{epoch:0,capacity:3},409);
 await api('start',A,{epoch:0},409);
 await api('ready',B,{epoch:0,ready:true});
 a=await api('start',A,{epoch:0});assert.equal(a.room.phase,'playing');
 const joined=await api('sync',B,{epoch:1});assert.equal(joined.room.phase,'playing');
 assert(!JSON.stringify((await api('list',C)).rooms).includes('token'));
 const p=await api('create',C,{name:'私人房主',capacity:4,platform:true,title:'私人測試房',private:true,password:'secret-test'});
 list=await api('list',D);const row=list.rooms.find(r=>r.code===p.room.code);assert.equal(row.private,true);assert(!JSON.stringify(row).includes('secret-test'));assert(!JSON.stringify(row).includes('password'));
 await api('join',D,{name:'玩家',code:p.room.code,password:'wrong'},403);
 await api('join',D,{name:'玩家',code:p.room.code,password:'secret-test',roomId117:'different'},409);
 let q=await api('join',D,{name:'玩家',code:p.room.code,password:'secret-test',roomId117:row.roomId117});assert.equal(q.room.roster.length,2);
 const retry=await api('join',D,{name:'玩家',code:p.room.code,password:'wrong'});assert.equal(retry.room.roster.length,2);assert.equal(retry.me.id,q.me.id);
 await api('leave',D,{epoch:0});await api('leave',C,{epoch:0});
 assert(!(await api('list',D)).rooms.some(v=>v.code===p.room.code));
 const E=crypto.randomUUID(),old=await api('create',E,{name:'舊入口房主',capacity:4});
 assert(!(await api('list',D)).rooms.some(v=>v.code===old.room.code));
 console.log('PASS: list, public create/join, capacity permissions, AI, readiness/start, reconnect, private join denial and correct password, idempotent recovery, leave, legacy isolation');
}finally{db.close()}
