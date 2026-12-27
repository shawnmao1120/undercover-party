import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {makeHandler,isFree,lineVisible} from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+f,'utf8'));
let requests=0,planReads=0,claims=0,maintenance=0,failNextPlan=false;
class Stmt{constructor(query,args=[]){this.query=query;this.args=args}bind(...args){return new Stmt(this.query,args)}async first(){return sql.prepare(this.query).get(...this.args)??null}async all(){return this.read()}read(){if(this.query.startsWith('SELECT * FROM sw_bodies WHERE room_code=? AND epoch=? AND reported_at=0'))planReads++;return {results:sql.prepare(this.query).all(...this.args)}}write(){const changes=Number(sql.prepare(this.query).run(...this.args).changes);if(this.query.startsWith('UPDATE sw_rooms SET ai_tick_at=?,ai_nonce=?'))claims+=changes;if(this.query.startsWith('UPDATE sw_rooms SET host_id=COALESCE')||this.query.startsWith('DELETE FROM sw_players WHERE room_code=? AND is_bot=0 AND last_seen'))maintenance++;return {meta:{changes}}}async run(){return this.write()}}
const DB={prepare:s=>new Stmt(s),async batch(stmts){if(failNextPlan&&stmts.some(s=>s.query.startsWith('SELECT * FROM sw_bodies WHERE room_code=? AND epoch=? AND reported_at=0'))){failNextPlan=false;throw Error('simulated planner failure after tick claim')}sql.exec('BEGIN');try{const result=stmts.map(s=>/^SELECT/i.test(s.query.trim())?s.read():s.write());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
let now=1797970000000;const worker=makeHandler({},()=>now);
async function call(action,data={},token=null,status=200){requests++;const res=await worker.fetch(new Request('https://example.test/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})}),{DB});const r=await res.json();assert.equal(res.status,status,JSON.stringify({action,r}).slice(0,600));return r}
const sync=(u,epoch=-1)=>call('sync',{epoch,trail:[]},u.token);
const roster=code=>sql.prepare('SELECT * FROM sw_players WHERE room_code=? ORDER BY slot').all(code);
const room=code=>sql.prepare('SELECT * FROM sw_rooms WHERE code=?').get(code);
const bots=code=>roster(code).filter(p=>p.is_bot);
const place=(id,x,y)=>{assert(isFree(x,y));sql.prepare('UPDATE sw_players SET x=?,y=?,seq=seq+1,ai_goal=\'\',ai_work_at=0,last_seen=? WHERE id=?').run(x,y,now,id)};
const setup=async(n=6,humanCount=2)=>{const host=await call('create',{name:'房主',capacity:n}),code=host.room.code,humans=[host];for(let i=1;i<humanCount;i++){const u=await call('join',{name:'朋友'+i,code});humans.push(u);await call('ready',{ready:true},u.token)}for(let i=humanCount;i<n;i++)await call('addBot',{},host.token);return {host,code,humans}};




// All requests use the built Worker handler + SQLite migration schema, never the live Site.
const rooms=[];for(const humans of [15,10,5]){
 const r=await setup(15,humans);r.current=await call('start',{epoch:0},r.host.token);r.epoch=r.current.room.epoch;r.ids=new Set(roster(r.code).map(t=>t.id));r.last=new Map();r.roles=new Map();r.finished=0;rooms.push(r)
}
const clients=rooms.flatMap(r=>r.humans.map((u,i)=>({r,u,i})));
let completed=0,moves=0,reconnections=0,meetingId=null,chatWaves=0,voted=false,seenMeetingResult=false,rounds=3;
const start=now,wallStart=performance.now();let syncMaintenance=0;
let seed=203;const oldRandom=Math.random;Math.random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
try{
 for(let step=0;step<600;step++){
  now=start+step*2000+2000;
  // 30 seconds of intentional dropout, then stale-epoch reconnect, no seat loss.
  const work=clients.filter(({r,i})=>!(r===rooms[0]&&i===14&&step>=110&&step<125));
  const priorClaims=claims,priorPlans=planReads,priorMaintenance=maintenance;
  const responses=await Promise.all(work.map(async({r,u,i})=>{
   const last=r.last.get(u.me.id),reconnect=r===rooms[0]&&i===14&&step===125;
   let trail=[],seq=last?.me.seq??0;
   if(!reconnect&&last?.room.phase==='playing'&&!last.room.meeting&&step%3!==0&&i%2===0){
    const p=last.me,dx=step%2===0?.18:-.18,x=+(p.x+dx).toFixed(3),y=p.y;
    if(isFree(x,y)&&lineVisible(p.x,p.y,x,y,null,1.35)){trail=[{x,y}];seq++}
   }
   const s=await call('sync',{epoch:reconnect?-1:r.epoch,trail,seq},u.token);
   if(reconnect){reconnections++;assert.equal(s.me.id,u.me.id)}
   if(trail.length&&!s.corrected&&Math.hypot(s.me.x-last.me.x,s.me.y-last.me.y)>.05)moves++;
   return {r,u,s};
  }));
  syncMaintenance+=maintenance-priorMaintenance;assert.equal(planReads-priorPlans,claims-priorClaims,'each won AI tick plans exactly once');
  assert(claims-priorClaims<=2,'no duplicate AI tick across concurrent clients');
  for(const {r,u,s} of responses){
   completed++;assert.equal(s.room.code,r.code);assert.equal(s.room.epoch,r.epoch);assert.equal(s.me.id,u.me.id);
   assert.equal(s.room.roster.length,15);assert(s.room.roster.every(p=>r.ids.has(p.id)&&!('token_hash'in p)&&!('ai_goal'in p)&&!('personalStats'in p)));
   assert(s.players.every(p=>r.ids.has(p.id)&&!('role'in p)&&!('assignment'in p)&&!('personalStats'in p)));
   if(s.room.phase==='playing')assert(s.room.roster.every(p=>!('role'in p)));
   const prior=r.roles.get(u.me.id);if(prior)assert.deepEqual([s.me.role,s.me.assignment],prior);else r.roles.set(u.me.id,[s.me.role,s.me.assignment]);
   if(s.me.alive&&s.me.role==='crew')assert(s.players.every(p=>!p.ally&&!p.ghost));
   assert(isFree(s.me.x,s.me.y));
   if(s.room.taskProgress)assert(s.room.taskProgress.done<=s.room.taskProgress.total);
   r.last.set(u.me.id,s);
  }
  // Full-size, all-human room: 120 messages and 15 concurrent secret ballots in a single meeting.
  const big=rooms[0],latest=big.last.get(big.host.me.id);
  if(step%150===149)console.log('RC2 progress',JSON.stringify({virtualSeconds:(step+1)*2,syncs:completed,claims,planReads,rounds}));
  if(step===10){const m=await call('emergency',{epoch:big.epoch},big.host.token);meetingId=m.room.meeting.id}
  if(meetingId&&latest.room.meeting?.id===meetingId&&latest.room.meeting.stage==='discussion'&&chatWaves<8){
   chatWaves++;await Promise.all(big.humans.map((u,i)=>call('chat',{epoch:big.epoch,meetingId,text:'壓力測試 '+chatWaves+' / '+i},u.token)));
  }
  if(meetingId&&latest.room.meeting?.id===meetingId&&latest.room.meeting.stage==='voting'&&!voted){
   assert.equal(chatWaves,8);assert.equal(latest.room.meeting.chat.length,120);
   await call('chat',{epoch:big.epoch,meetingId,text:'超過上限'},big.host.token,409);
   await Promise.all(big.humans.map(u=>call('vote',{epoch:big.epoch,meetingId,target:'skip'},u.token)));
   await call('vote',{epoch:big.epoch,meetingId,target:'skip'},big.host.token,409);voted=true;
  }
  if(latest.room.meeting?.stage==='result'&&latest.room.meeting.id===meetingId){assert.equal(latest.room.meeting.result.outcome,'skip');assert.equal(latest.room.meeting.result.tally.skip,15);seenMeetingResult=true}
  // Finished mixed rooms replay, preserving credentials; all-human room remains active for 20 virtual minutes.
  for(const r of rooms.slice(1)){
   const current=room(r.code);if(!current.winner&&step!==299)continue;
   if(current.winner)r.finished++;const returned=await call('return',{epoch:r.epoch},r.host.token);
   await Promise.all(r.humans.slice(1).map(u=>call('ready',{ready:true,epoch:returned.room.epoch},u.token)));
   const next=await call('start',{epoch:returned.room.epoch},r.host.token);r.epoch=next.room.epoch;r.roles.clear();r.last.clear();rounds++;
  }
 }
}finally{Math.random=oldRandom}
assert(voted&&seenMeetingResult&&chatWaves===8);assert.equal(reconnections,1);
assert.equal(room(rooms[0].code).phase,'playing');assert.equal(room(rooms[0].code).epoch,rooms[0].epoch);assert.equal(roster(rooms[0].code).length,15);
assert(completed>=17900&&moves>1000&&claims>600&&planReads===claims);assert.equal(syncMaintenance,0,'healthy rooms must not run trim writes during sync');
assert(rounds>=5,'both mixed rooms must exercise rematch under load');
for(const r of rooms)assert(roster(r.code).every(p=>isFree(p.x,p.y)));
const elapsed=Math.round(performance.now()-wallStart);
console.log('PASS RC2 stress',JSON.stringify({rooms:rooms.length,seats:45,simulatedClients:30,virtualSeconds:1200,requests,syncs:completed,moves,AIclaims:claims,AIplans:planReads,finishedMixedRounds:rooms.slice(1).reduce((s,r)=>s+r.finished,0),rounds,chat:120,votes:15,reconnections,healthyTrimWrites:syncMaintenance,localElapsedMs:elapsed}));
// Cleanup all test rooms (no persistent data).
for(const r of rooms)for(const u of r.humans)await call('leave',{},u.token);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM sw_rooms').get().n,0);
console.log('PASS RC2: all test rooms and bot seats cleaned up');

// A failure between claim and commit cannot permanently freeze AI or duplicate the current tick.
const recovery=await setup(4,1),rStart=await call('start',{epoch:0},recovery.host.token),rEpoch=rStart.room.epoch;
const initial=bots(recovery.code).map(p=>p.seq);now+=1000;
const originalError=console.error;try{console.error=()=>{};failNextPlan=true;await call('sync',{epoch:rEpoch,trail:[]},recovery.host.token,503)}finally{console.error=originalError}
assert.equal(room(recovery.code).ai_tick_at,now);assert.deepEqual(bots(recovery.code).map(p=>p.seq),initial);
await sync(recovery.host,rEpoch);assert.deepEqual(bots(recovery.code).map(p=>p.seq),initial);
now+=1000;await sync(recovery.host,rEpoch);assert(bots(recovery.code).some((p,i)=>p.seq>initial[i]));
await call('leave',{},recovery.host.token);assert.equal(sql.prepare('SELECT COUNT(*) n FROM sw_rooms').get().n,0);
console.log('PASS RC2 recover after injected planner failure; no duplicate tick, next tick resumes');
