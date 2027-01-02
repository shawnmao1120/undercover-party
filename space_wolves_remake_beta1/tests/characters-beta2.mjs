import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import worker from '../dist/server/index.js';
import {mkdtempSync,copyFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const migrations=new URL('../drizzle/',import.meta.url).pathname;
const db=openDatabase(':memory:',migrations);
async function api(action,token,args={},want=200,instance=db){
 const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token},body:JSON.stringify({action,mapVersion:'remake-beta1',...args})}),{DB:instance.DB,PUBLIC_MODE:false});
 const body=await r.json();assert.equal(r.status,want,action+' '+JSON.stringify(body).slice(0,500));return body;
}
const uuid=()=>crypto.randomUUID(),check=(state,count)=>{
 assert(state.room.characterMode);
 assert.equal(state.room.roster.length,count);
 const seen=new Set();
 for(const p of state.room.roster){
  const catalog=state.room.characters.find(c=>c.id===p.characterId);
  assert(catalog,'character exists');assert(!seen.has(p.characterId));seen.add(p.characterId);
  for(const key of ['color','look','outfit'])assert.equal(p[key],catalog[key],key+' fixed');
 }
};
try{
 for(const capacity of [4,8,15]){
  const host=uuid(),guest=uuid(),other=uuid();
  const h=await api('create',host,{name:'Host',capacity,platform:true,title:'Character test',private:false,outfit:'bear',look:'77773333'});
  assert.equal(h.me.characterId,0);assert.equal(h.me.color,'#54c8df');assert.equal(h.me.outfit,'classic');assert.equal(h.room.characters.length,15);check(h,1);
  const choose=async(t,old,target,want=200)=>api('selectCharacter',t,{epoch:0,expectedCharacterId:old,characterId:target},want);
  await choose(host,0,14); // can choose a color far outside the current capacity.
  const j=await api('join',guest,{code:h.room.code,name:'Guest',outfit:'crown'});assert.equal(j.me.characterId,0);check(j,2);
  assert.equal((await choose(guest,0,14,409)).key,'character_taken');
  assert.equal((await api('appearance',guest,{epoch:0,outfit:'bunny',look:'00000000'},409)).key,'fixed_character');
  await api('selectCharacter',guest,{epoch:0,expectedCharacterId:0,characterId:15},400);
  await api('selectCharacter',guest,{expectedCharacterId:0,characterId:3},409);
  await api('selectCharacter',guest,{epoch:1,expectedCharacterId:0,characterId:3},409);
  const j2=await api('join',other,{code:h.room.code,name:'Other'});assert.equal(j2.me.characterId,1);
  // Both humans request same free role. Exactly one succeeds.
  const request=async(t,old)=>{const r=await worker.fetch(new Request('http://localhost/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':t},body:JSON.stringify({action:'selectCharacter',mapVersion:'remake-beta1',epoch:0,expectedCharacterId:old,characterId:13})}),{DB:db.DB,PUBLIC_MODE:false});return [r.status,await r.json()]};
  const race=await Promise.all([request(guest,0),request(other,1)]);assert.deepEqual(race.map(x=>x[0]).sort(),[200,409]);
  let now=await api('sync',host);check(now,3);
  await api('addBot',host,{epoch:0,requestId:uuid()});
  now=await api('fillBots',host,{epoch:0,requestId:uuid()});check(now,capacity);
  const bot=now.room.roster.find(p=>p.bot),botChar=bot.characterId;
  let swapped=await choose(host,14,botChar);
  assert.equal(swapped.me.characterId,botChar);assert.equal(swapped.room.roster.find(p=>p.id===bot.id).characterId,14);check(swapped,capacity);
  await choose(host,14,7,409); // stale earlier selection cannot overwrite the new choice.
  await api('removeBot',host,{epoch:0,target:bot.id});
  const refill=await api('fillBots',host,{epoch:0,requestId:uuid()});check(refill,capacity);
  assert.equal(refill.me.characterId,botChar);
  await api('ready',guest,{epoch:0,ready:true});await api('ready',other,{epoch:0,ready:true});
  const start=await api('start',host,{epoch:0});assert.equal(start.room.phase,'playing');assert.equal(start.me.characterId,botChar);
  assert.equal(new Set(start.room.roster.map(p=>p.characterId)).size,capacity);
  await api('selectCharacter',host,{epoch:start.room.epoch,expectedCharacterId:botChar,characterId:14},409);
  await api('appearance',host,{epoch:start.room.epoch,outfit:'classic'},409);
  const ret=await api('return',host,{epoch:start.room.epoch});assert.equal(ret.room.phase,'lobby');check(ret,capacity);assert.equal(ret.me.characterId,botChar);
  await api('leave',guest);await api('leave',other);await api('leave',host);
  console.log('PASS '+capacity+' seats | fixed color/look, concurrent people, AI swap, refill, start lock, returning retains choices');
 }
 // Existing player data and room behavior survive migration; no rewriting old cosmetics.
 const dir=mkdtempSync(join(tmpdir(),'sw-legacy-'));
 try{
  const oldDir=join(dir,'migrations');
  const {mkdirSync}=await import('node:fs');mkdirSync(oldDir);
  for(const f of readdirSync(migrations).filter(f=>f.startsWith('00')&&f<'0016'))copyFileSync(join(migrations,f),join(oldDir,f));
  const old=openDatabase(join(dir,'db.sqlite'),oldDir);const token=uuid();
  // Use existing schema to create a legacy room with a custom appearance.
  const {DatabaseSync}=await import('node:sqlite');const raw=new DatabaseSync(join(dir,'db.sqlite'));
  const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex'),t=Date.now();
  raw.prepare("INSERT INTO sw_rooms(code,host_id,capacity,phase,epoch,created_at) VALUES (?,?,8,'lobby',0,?)").run('ABCDEF','legacy',t);
  raw.prepare("INSERT INTO sw_players(id,room_code,token_hash,slot,name,color,ready,x,y,spawn_x,spawn_y,last_seen,moved_at,joined_at,outfit,appearance_style) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('legacy','ABCDEF',digest,0,'Legacy','#9fd3f5',1,10,10,10,10,t,t,t,'bear','12301212');
  raw.close();old.close();
  const upgraded=openDatabase(join(dir,'db.sqlite'),migrations);
  const current=await api('sync',token,{},200,upgraded);
  assert.equal(current.room.characterMode,false);assert.equal(current.me.characterId,null);assert.equal(current.me.color,'#9fd3f5');assert.equal(current.me.look,'12301212');assert.equal(current.me.outfit,'bear');
  await api('appearance',token,{epoch:0,outfit:'cat',look:'00000000'},200,upgraded);upgraded.close();
  console.log('PASS additive database migration preserves legacy cosmetics and old-room editor');
 }finally{rmSync(dir,{recursive:true,force:true})}
}finally{db.close()}
