import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {makeHandler} from '../dist/server/index.js';
import {openDatabase} from '../server/sqlite.mjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'sw-v108-receipts-'));
const old=path.join(root,'legacy');fs.mkdirSync(old);
for(const f of fs.readdirSync('drizzle').filter(f=>/^00\d{2}_.+\.sql$/.test(f)&&!f.startsWith('0011_')&&!f.startsWith('0012_')))fs.copyFileSync(path.join('drizzle',f),path.join(old,f));
let db=openDatabase(path.join(root,'room.sqlite'),old),now=1798000000000,worker=makeHandler({},()=>now);
async function call(action,data={},token=null,want=200){
 const res=await worker.fetch(new Request('https://example.test/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})}),{DB:db.DB});
 const body=await res.json();assert.equal(res.status,want,JSON.stringify({action,body}).slice(0,500));return body
}
const q=(s,...a)=>db.DB.prepare(s).bind(...a);
try{
 // Migrate an existing V1.0.7 database with real saved room credentials.
 const host=await call('create',{name:'回執房主',capacity:4}),code=host.room.code;
 const guest=await call('join',{name:'回執朋友',code});await call('ready',{ready:true,epoch:0},guest.token);
 db.close();db=openDatabase(path.join(root,'room.sqlite'),path.resolve('drizzle'));
 const restored=await call('sync',{epoch:0,trail:[]},host.token);assert.equal(restored.me.id,host.me.id);
 const req=crypto.randomUUID(),repeat=()=>call('addBot',{epoch:0,requestId:req},host.token);
 const attempts=await Promise.all(Array.from({length:10},repeat));
 assert(attempts.every(v=>v.confirmedRequest===req));assert.equal((await q('SELECT count(*) n FROM sw_players WHERE room_code=? AND is_bot=1',code).first()).n,1);
 assert.equal((await call('sync',{epoch:0,trail:[],checkRequestId:req},host.token)).confirmedRequest,req);
 assert.equal((await call('sync',{epoch:0,trail:[],checkRequestId:req},guest.token)).confirmedRequest,undefined);
 assert.equal((await q('SELECT count(*) n FROM sw_action_receipts WHERE room_code=?',code).first()).n,1);
 const bot=attempts.at(-1).room.roster.find(p=>p.bot);
 // Restart after committed mutation and then remove its AI: late duplicates never recreate it.
 db.close();db=openDatabase(path.join(root,'room.sqlite'),path.resolve('drizzle'));await repeat();
 await call('removeBot',{epoch:0,target:bot.id},host.token);await repeat();
 assert.equal((await q('SELECT count(*) n FROM sw_players WHERE room_code=? AND is_bot=1',code).first()).n,0);
 await call('addBot',{epoch:0,requestId:'invalid'},host.token,409);
 const forbidden=crypto.randomUUID();await call('addBot',{epoch:0,requestId:forbidden},guest.token,403);
 assert.equal((await call('sync',{epoch:0,trail:[],checkRequestId:forbidden},guest.token)).confirmedRequest,undefined);
 // A stale request timestamp cannot mark a newer heartbeat as offline.
 await q('UPDATE sw_players SET last_seen=? WHERE id=?',now+5000,host.me.id).run();
 await call('appearance',{epoch:0,outfit:'cat'},host.token);
 assert.equal((await q('SELECT last_seen FROM sw_players WHERE id=?',host.me.id).first()).last_seen,now+5000);
 const fresh=crypto.randomUUID();await call('addBot',{epoch:0,requestId:fresh},host.token);await call('addBot',{epoch:0,requestId:crypto.randomUUID()},host.token);
 const full=crypto.randomUUID();await call('addBot',{epoch:0,requestId:full},host.token,409);
 assert.equal((await call('sync',{epoch:0,trail:[],checkRequestId:full},host.token)).confirmedRequest,undefined);
 const active=await call('start',{epoch:0},host.token),epoch=active.room.epoch;
 assert.equal((await q('SELECT count(*) n FROM sw_action_receipts WHERE room_code=?',code).first()).n,0);
 await call('addBot',{epoch:0,requestId:req},host.token,409);
 const meeting=(await call('emergency',{epoch},host.token)).room.meeting.id;
 const chatId=crypto.randomUUID(),data={epoch,meetingId:meeting,text:'不重送的線索',requestId:chatId};
 const chats=await Promise.all(Array.from({length:12},()=>call('chat',data,host.token)));
 assert(chats.every(s=>s.confirmedRequest===chatId));
 assert.equal((await q('SELECT count(*) n FROM sw_chat WHERE room_code=? AND sender_id=?',code,host.me.id).first()).n,1);
 await call('chat',{...data,text:'不同內容不能重用識別'},host.token,409);
 // Do not expose another caller's action receipt, even if they know the ID.
 const unrelated=await call('sync',{epoch,trail:[],checkRequestId:chatId},guest.token);
 assert.equal(unrelated.confirmedRequest,undefined);assert(unrelated.room.meeting.chat.every(c=>!('requestId'in c)&&!('fingerprint'in c)));
 const sameIdOtherActor=await call('chat',{...data,text:'另一個玩家使用獨立識別'},guest.token);
 assert.equal(sameIdOtherActor.confirmedRequest,chatId);
 assert.equal((await q('SELECT count(*) n FROM sw_chat WHERE room_code=?',code).first()).n,2);
 const rejected=crypto.randomUUID();await call('chat',{...data,requestId:rejected},host.token,409);
 assert.equal((await call('sync',{epoch,trail:[],checkRequestId:rejected},host.token)).confirmedRequest,undefined);
 now+=100000;await call('sync',{epoch,trail:[]},host.token);
 const late=await call('chat',data,host.token);assert.equal(late.confirmedRequest,chatId);
 assert.equal((await q('SELECT count(*) n FROM sw_chat WHERE room_code=?',code).first()).n,2);
 await call('return',{epoch},host.token);assert.equal((await q('SELECT count(*) n FROM sw_action_receipts WHERE room_code=?',code).first()).n,0);
 await call('chat',data,host.token,409);
 for(const u of [guest,host])await call('leave',{},u.token);
 assert.equal((await q('SELECT count(*) n FROM sw_rooms').first()).n,0);
 console.log('PASS V1.0.8 existing-database migration, 10 concurrent addBot and 12 chat retries, durable receipt after restart, removed AI not resurrected, scoped confirmation, payload conflict, no receipt on rejected mutation, monotonic heartbeat, epoch cleanup');
}finally{db.close();fs.rmSync(root,{recursive:true,force:true})}
