import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {makeHandler,isFree,lineVisible} from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+f,'utf8'));
class Stmt{constructor(query,args=[]){this.query=query;this.args=args}bind(...args){return new Stmt(this.query,args)}async first(){return sql.prepare(this.query).get(...this.args)??null}async all(){return this.read()}read(){return {results:sql.prepare(this.query).all(...this.args)}}write(){return {meta:{changes:Number(sql.prepare(this.query).run(...this.args).changes)}}}async run(){return this.write()}}
const DB={prepare:s=>new Stmt(s),async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>/^SELECT/i.test(s.query.trim())?s.read():s.write());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
let now=1797970000000;const worker=makeHandler({},()=>now);
async function call(action,data={},token=null,status=200){const res=await worker.fetch(new Request('https://example.test/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})}),{DB});const r=await res.json();assert.equal(res.status,status,JSON.stringify({action,r}).slice(0,600));return r}
const sync=(u,epoch=-1)=>call('sync',{epoch,trail:[]},u.token);
const roster=code=>sql.prepare('SELECT * FROM sw_players WHERE room_code=? ORDER BY slot').all(code);
const room=code=>sql.prepare('SELECT * FROM sw_rooms WHERE code=?').get(code);
const bots=code=>roster(code).filter(p=>p.is_bot);
const place=(id,x,y)=>{assert(isFree(x,y));sql.prepare('UPDATE sw_players SET x=?,y=?,seq=seq+1,ai_goal=\'\',ai_work_at=0,last_seen=? WHERE id=?').run(x,y,now,id)};
const setup=async(n=6,humanCount=2)=>{const host=await call('create',{name:'房主',capacity:n}),code=host.room.code,humans=[host];for(let i=1;i<humanCount;i++){const u=await call('join',{name:'朋友'+i,code});humans.push(u);await call('ready',{ready:true},u.token)}for(let i=humanCount;i<n;i++)await call('addBot',{},host.token);return {host,code,humans}};
for(const [n,wolves,discuss,vote,kill] of [[4,1,35,25,40],[7,2,35,25,40],[10,2,35,25,30],[12,3,45,35,40],[15,3,45,35,30]]){
 const {host,code,humans}=await setup(n,n);
 const settings={wolves,discuss,vote,kill,difficulty:'normal'};
 await call('settings',{epoch:0,...settings},humans[1].token,403);
 await call('settings',{epoch:0,...settings},host.token);
 const started=await call('start',{epoch:0},host.token);const epoch=started.room.epoch;
 assert.equal(room(code).round_started_at,now);
 assert.equal(roster(code).filter(p=>p.role==='wolf').length,wolves);
 assert(roster(code).every(p=>p.kill_ready_at===now+15000));
 for(const u of humans){const snapshot=await sync(u,epoch);assert.equal(snapshot.room.result,null);assert.deepEqual(snapshot.room.settings,settings);assert(!('balance' in snapshot.room));}
 if(n===7){
  const wolf=roster(code).find(p=>p.role==='wolf'),crew=roster(code).filter(p=>p.role==='crew'),wolfUser=humans.find(p=>p.me.id===wolf.id);
  now+=16000;
  sql.prepare('UPDATE sw_players SET last_seen=? WHERE room_code=?').run(now,code);
  place(wolf.id,29,22.5);place(crew[0].id,29,23.5);
  await call('kill',{epoch,target:crew[0].id},wolfUser.token);
  assert.equal(roster(code).find(p=>p.id===wolf.id).kill_ready_at,now+40000);
  now+=5000;
  // Deterministic completion fixture; the kill and snapshot use real API paths.
  sql.prepare("UPDATE sw_players SET task_mask=task_assignment,last_seen=? WHERE room_code=? AND role='crew'").run(now,code);
  const last=crew[1],idx=Math.log2(last.task_assignment&-last.task_assignment),[type,x,y]=[['nav',7.5,6],['power',17.5,21],['reactor',17.5,39],['comms',17.5,5.5],['med',38.5,7.5],['oxygen',48.5,7.5],['cargo',49.5,38.5],['coolant',28.5,37.5],['engine',7.5,38.5],['storage',58.5,22.5]][idx];
  sql.prepare('UPDATE sw_players SET task_mask=task_assignment & ~? WHERE id=?').run(1<<idx,last.id);place(last.id,x,y);
  const done=await call('task',{epoch,type},humans.find(p=>p.me.id===last.id).token);
  assert.equal(done.room.result.winner,'crew');
  assert.deepEqual(done.room.result.balance,{durationSeconds:21,kills:1,firstKillSeconds:16});
  const again=await sync(humans[1],epoch);assert.deepEqual(again.room.result.balance,done.room.result.balance);
  // Legacy missing round-start must be unknown, never estimated from room creation.
  sql.prepare('UPDATE sw_rooms SET round_started_at=0 WHERE code=?').run(code);
  assert.deepEqual((await sync(host,epoch)).room.result.balance,{durationSeconds:null,kills:1,firstKillSeconds:null});
  await call('return',{epoch},host.token);assert.equal(room(code).round_started_at,0);
 }
 console.log('PASS V1.0.10 authoritative trial preset',n,'seats',wolves,'wolves');
}
