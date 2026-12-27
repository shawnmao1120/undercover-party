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
const settings={difficulty:'normal',wolves:2,discuss:15,vote:35,kill:40};
const g=await setup(),{host,code,humans}=g,guest=humans[1];
await call('addBot',{},guest.token,403);await call('settings',settings,guest.token,403);await call('removeBot',{target:guest.me.id},host.token,409);await call('addBot',{},host.token,409);await call('join',{name:'滿房',code},null,409);
let b=bots(code);assert.equal(b.length,4);assert(b.every(p=>p.ready===1&&p.token_hash.startsWith('bot:')));
await call('removeBot',{target:b[0].id},host.token);assert.equal(bots(code).length,3);await call('addBot',{},host.token);
await call('settings',{...settings,wolves:3},host.token,400);await call('settings',{...settings,wolves:4},host.token,400);await call('settings',{...settings,difficulty:'unknown'},host.token,400);await call('settings',{...settings,vote:999},host.token,400);
let outfit=await call('appearance',{outfit:'bunny',target:guest.me.id},host.token);assert.equal(outfit.me.outfit,'bunny');assert.equal(outfit.room.roster.find(p=>p.id===guest.me.id).outfit,'classic');
outfit=await call('appearance',{outfit:'crown'},guest.token);assert.equal(outfit.me.outfit,'crown');assert.equal((await sync(host)).room.roster.find(p=>p.id===guest.me.id).outfit,'crown');
await call('appearance',{outfit:'<script>'},guest.token,400);assert(bots(code).some(p=>p.outfit!=='classic'));
const config=await call('settings',settings,host.token);assert.deepEqual(config.room.settings,settings);assert.deepEqual((await sync(guest)).room.settings,settings);
await call('ready',{ready:false},guest.token);await call('start',{},host.token,409);await call('ready',{ready:true},guest.token);
let state=await call('start',{},host.token),epoch=state.room.epoch;
assert.equal(state.room.phase,'playing');assert.equal(roster(code).filter(p=>p.role==='wolf').length,2);assert(state.room.roster.every(p=>!('role' in p)));assert(state.room.roster.filter(p=>p.bot).every(p=>p.ready&&p.online));assert(!state.room.roster.some(p=>p.token_hash||p.ai_goal||p.ai_suspect));
await call('addBot',{},host.token,409);await call('settings',settings,host.token,409);await call('appearance',{outfit:'sprout'},host.token,409);assert.equal(state.me.outfit,'bunny');
await call('sync',{epoch,trail:[]},bots(code)[0].id,401);
console.log('PASS lobby: bot capacity/add/remove, host-only, validation, custom role count, ready, roles private, bot credentials inaccessible');
const initial=bots(code);now+=1000;
const [a1,a2]=await Promise.all([sync(host,epoch),sync(guest,epoch)]);assert.equal(a1.room.epoch,a2.room.epoch);
const after=bots(code);assert(after.some((p,i)=>p.x!==initial[i].x||p.y!==initial[i].y));for(const p of after){const prev=initial.find(t=>t.id===p.id);assert.equal(p.seq,prev.seq+1);assert(isFree(p.x,p.y));assert(Math.hypot(p.x-prev.x,p.y-prev.y)<=2.36)}
await Promise.all([sync(host,epoch),sync(guest,epoch)]);assert.deepEqual(bots(code).map(b=>[b.x,b.y,b.seq]),after.map(b=>[b.x,b.y,b.seq]));assert.equal(room(code).ai_tick_at,now);
const reconnect=await sync(guest,-1);assert.equal(reconnect.me.outfit,'crown');assert.equal(reconnect.me.role,a2.me.role);assert.equal(reconnect.me.assignment,a2.me.assignment);
console.log('PASS mixed sync: concurrent two clients, one tick only, valid bounded movement, same connected roster, reconnect restores private state');
// Force test roles and positions (not exposed as actions) to exercise exact decisions.
b=bots(code);const [wolf,crew,crew2,crew3]=b;
sql.prepare("UPDATE sw_players SET role='crew',kill_ready_at=? WHERE room_code=?").run(now+999999,code);
sql.prepare("UPDATE sw_players SET role='wolf',kill_ready_at=? WHERE id=?").run(now,wolf.id);
place(wolf.id,29,22.5);place(host.me.id,29,23.5);place(guest.me.id,39.5,22.5);place(crew.id,7.5,6);place(crew2.id,17.5,39);place(crew3.id,48.5,7.5);
now+=1000;await sync(host,epoch);
assert.equal(roster(code).find(p=>p.id===host.me.id).alive,0);assert.equal(sql.prepare('SELECT count(*) n FROM sw_bodies WHERE room_code=?').get(code).n,1);assert.equal(roster(code).find(p=>p.id===wolf.id).kill_ready_at,now+43000);
assert.equal((await sync(guest,epoch)).room.roster.find(p=>p.id===host.me.id).reported,false);
const escaping=roster(code).find(p=>p.id===wolf.id);assert.match(escaping.ai_goal,/^evade:/);assert(escaping.ai_work_at>now);
now+=1000;await sync(guest,epoch);const departed=roster(code).find(p=>p.id===wolf.id);assert(Math.hypot(departed.x-escaping.x,departed.y-escaping.y)>1);assert(isFree(departed.x,departed.y));assert(departed.ai_goal.startsWith('evade:'));
console.log('PASS V1.0.5 authoritative bot disengagement persists and walks on valid ground');

const ghost=await sync(host,epoch);assert(!ghost.me.alive);assert(ghost.bodies.some(b=>b.name===host.me.name));
place(crew.id,29,23.5);now+=1000;state=await sync(guest,epoch);assert.equal(state.room.meeting.stage,'discussion');assert.equal(state.room.meeting.reporter,crew.name);assert.equal(state.room.meeting.until-now,55000);const mid=state.room.meeting.id,freeze=bots(code).map(p=>[p.x,p.y]);
now+=7000;state=await sync(guest,epoch);assert(state.room.meeting.chat.some(c=>c.senderId===crew.id));assert.deepEqual(bots(code).map(p=>[p.x,p.y]),freeze);
now+=13000;state=await sync(guest,epoch);assert.equal(state.room.meeting.stage,'voting');assert(state.room.meeting.voted>=3);assert.equal(state.room.meeting.myVote,null);assert(state.room.meeting.voters.every(v=>!('target' in v)));
await call('vote',{epoch,meetingId:mid,target:wolf.id},guest.token);const ballots=sql.prepare('SELECT * FROM sw_votes WHERE room_code=? AND meeting_id=?').all(code,mid);assert(ballots.filter(v=>b.some(p=>p.id===v.voter_id)).length>=3);assert.equal(new Set(ballots.map(v=>v.voter_id)).size,ballots.length);
now=room(code).meeting_vote_until+1;state=await sync(guest,epoch);assert(state.room.meeting?.result||state.room.result);
console.log('PASS bot kill, reporting, freeze, discussion, secret AI ballots and shared meeting result');
// Replay preserves seats, host controls, clears bot evidence & work.
state=await call('return',{},host.token);assert.equal(state.room.phase,'lobby');assert.equal(state.room.roster.filter(p=>p.bot&&p.ready).length,4);assert(bots(code).every(p=>p.ai_suspect===null&&p.ai_work_at===0));assert.deepEqual(state.room.settings,settings);
await sync(host);await sync(guest);await call('ready',{ready:true},guest.token);state=await call('start',{},host.token);epoch=state.room.epoch;assert(state.room.roster.every(p=>!p.reported));
// Human kills with two real players and bot witnesses, fake tasks do not count.
sql.prepare("UPDATE sw_players SET role='crew',kill_ready_at=? WHERE room_code=?").run(now+999999,code);
sql.prepare("UPDATE sw_players SET role='wolf',kill_ready_at=? WHERE id=?").run(now,host.me.id);
place(host.me.id,29,22.5);place(guest.me.id,29,23.5);place(crew.id,28.5,23.5);place(crew2.id,17.5,39);place(crew3.id,48.5,7.5);place(wolf.id,7.5,6);
state=await call('kill',{epoch,target:guest.me.id},host.token);assert.equal(state.me.killReadyAt-now,40000);assert.equal(roster(code).find(p=>p.id===crew.id).ai_suspect,host.me.id);
now+=1000;state=await sync(host,epoch);assert.equal(state.room.meeting.reporter,crew.name);now+=7000;state=await sync(host,epoch);assert(state.room.meeting.chat.some(c=>c.senderId===crew.id&&c.text.includes(host.me.name)));
now=room(code).meeting_discuss_until+8000;state=await sync(host,epoch);assert(sql.prepare('SELECT target_id FROM sw_votes WHERE room_code=? AND voter_id=?').get(code,crew.id));assert.equal(state.room.meeting.myVote,null);
console.log('PASS human kill witnesses, shared discussion evidence, custom human cooldown');
await call('return',{},host.token);await sync(host);await sync(guest);await call('ready',{ready:true},guest.token);state=await call('start',{},host.token);epoch=state.room.epoch;
// Force crew repair positions and ghost task progress. Task mask fixture is valid private assignment.
sql.prepare("UPDATE sw_players SET role='crew',kill_ready_at=? WHERE room_code=?").run(now+999999,code);sql.prepare("UPDATE sw_players SET role='wolf',kill_ready_at=? WHERE id=?").run(now+999999,host.me.id);
sql.prepare("UPDATE sw_players SET role='wolf' WHERE id=?").run(wolf.id);
sql.prepare("UPDATE sw_rooms SET sabotage_ready_at=? WHERE code=?").run(now,code);
place(crew.id,17.5,37.5);place(crew2.id,28.5,39.5);place(crew3.id,7.5,6);sql.prepare("UPDATE sw_players SET task_assignment=1,alive=0 WHERE id=?").run(crew3.id);
state=await call('sabotage',{epoch,type:'reactor'},host.token);assert.equal(state.room.sabotage.state,'active');
for(let i=0;i<6;i++){now+=1000;state=await sync(guest,epoch)}
assert.equal(state.room.sabotage.state,'repaired');assert.equal(state.room.sabotage.mask,3);assert.equal(roster(code).find(p=>p.id===crew3.id).task_mask,1);
assert.equal(state.room.taskProgress.done,1);
console.log('PASS bot dual repair and ghost task progression');
await call('return',{},host.token);await call('leave',{},host.token);assert((await sync(guest)).me.host);await call('leave',{},guest.token);assert.equal(room(code),undefined);assert.equal(roster(code).length,0);
console.log('PASS host migration to human only, last human cleanup');
// Real autonomous simulations with idle observers (one human), CPU-only SQLite.
// Seed deterministic random for reproducible routing and role actions; SQL role shuffle is overridden in test.
for(const [count,difficulty] of [[4,'easy'],[8,'normal'],[15,'hard']]){
 const scenario=await setup(count,1),u=scenario.host,rc=scenario.code;await call('settings',{difficulty,wolves:0,discuss:15,vote:15,kill:25},u.token);let st=await call('start',{},u.token),ep=st.room.epoch;
 const members=roster(rc),wolfCount=count>=11?3:count>=7?2:1;
 sql.prepare("UPDATE sw_players SET role='crew' WHERE room_code=?").run(rc);for(const p of members.filter(p=>p.is_bot).slice(0,wolfCount))sql.prepare("UPDATE sw_players SET role='wolf' WHERE id=?").run(p.id);
 sql.prepare("UPDATE sw_players SET task_mask=task_assignment WHERE id=?").run(u.me.id);
 let seed=400+count;const orig=Math.random;Math.random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
 let movement=0,progress=0,sab=false,meeting=false,seconds=0;
 try{for(;seconds<600&&st.room.phase!=='finished';seconds++){now+=1000;const before=bots(rc);st=await sync(u,ep);const curr=bots(rc);for(const p of curr){assert(isFree(p.x,p.y));const old=before.find(t=>t.id===p.id);if(Math.hypot(p.x-old.x,p.y-old.y)>.01)movement++}progress=Math.max(progress,st.room.taskProgress?.done||0);sab ||= !!st.room.sabotage;meeting ||= !!st.room.meeting;}}finally{Math.random=orig}
 assert(movement>10);assert(progress>4||st.room.phase==='finished');assert(st.room.phase==='finished',JSON.stringify({count,difficulty,seconds,movement,progress,sab,meeting,room:room(rc),bots:bots(rc).map(p=>({goal:p.ai_goal,x:p.x,y:p.y,mask:p.task_mask,assignment:p.task_assignment,alive:p.alive,role:p.role}))}).slice(0,2500));console.log('PASS autonomous',JSON.stringify({count,difficulty,seconds,movement,progress,sab,meeting,winner:st.room.result?.winner,reason:st.room.result?.reason}));
 await call('leave',{},u.token);
}
