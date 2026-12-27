import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {makeHandler,isFree,SPAWN_POINTS} from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;');
for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+f,'utf8'));
class Statement{constructor(query,args=[]){this.query=query;this.args=args}bind(...args){return new Statement(this.query,args)}async first(){return sql.prepare(this.query).get(...this.args)??null}async all(){return {results:sql.prepare(this.query).all(...this.args)}}async run(){const result=sql.prepare(this.query).run(...this.args);return {meta:{changes:Number(result.changes)}}}}
const DB={prepare:q=>new Statement(q),async batch(stmts){sql.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await (/^SELECT/i.test(s.query.trim())?s.all():s.run()));sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
let now=1797959900000;const worker=makeHandler({},()=>now);
async function call(action,data={},token=null,status=200){const response=await worker.fetch(new Request('https://example.test/api/room',{method:'POST',headers:{'content-type':'application/json',...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})}),{DB});let r=await response.json();assert.equal(response.status,status,JSON.stringify({action,r}));assert.equal(r.ok,status===200,JSON.stringify(r));return r}
const tick=(ms=300)=>now+=ms;
async function get(s,epoch=-1){return call('sync',{epoch,trail:[]},s.token)}
async function roomWith(n){const owner=await call('create',{name:'房主'+n,capacity:n});const room=owner.room.code,all=[owner];for(let i=1;i<n;i++){const g=await call('join',{name:'船員'+i,code:room});all.push(g);await call('ready',{ready:true},g.token)}return {owner,room,all}}
async function refresh(all,epoch){return Promise.all(all.map(s=>get(s,epoch)))}
// The D1 mock batch executes serial atomic transactions; avoid parallel calls to a single local SQLite adapter.
async function getStates(all,epoch){let states=[];for(const u of all)states.push(await get(u,epoch));return states}
function place(u,x,y){assert(isFree(x,y));sql.prepare('UPDATE sw_players SET x=?,y=?,last_seen=?,moved_at=? WHERE id=?').run(x,y,now,now,u.me.id)}
const TASK_FIXTURES=[['nav',7.5,6],['power',17.5,21],['reactor',17.5,39],['comms',17.5,5.5],['med',38.5,7.5],['oxygen',48.5,7.5],['cargo',49.5,38.5],['coolant',28.5,37.5],['engine',7.5,38.5],['storage',58.5,22.5]];
const assignmentTasks=mask=>TASK_FIXTURES.map(([type,x,y],i)=>({type,x,y,bit:1<<i})).filter(t=>mask&t.bit);
assert(SPAWN_POINTS.every(p=>isFree(...p)));
const {owner:a,room:code,all}=await roomWith(4);const [_,b,c,d]=all;
assert.equal((await get(a)).room.roster.length,4);
await call('join',{name:'第五人',code},null,409);
await call('start',{},b.token,403);
await call('ready',{ready:false},b.token);await call('start',{},a.token,409);await call('ready',{ready:true},b.token);
const begun=await call('start',{},a.token);const epoch=begun.room.epoch;
assert.equal(begun.room.phase,'playing');const ss=await getStates(all,epoch);
const wolves=ss.filter(s=>s.me.role==='wolf'),crew=ss.filter(s=>s.me.role==='crew');assert.equal(wolves.length,1);assert.equal(crew.length,3);
for(const s of crew){assert.equal(s.allies.length,0);assert(s.room.roster.every(r=>!('role' in r)));assert(s.players.every(p=>!('role' in p)&&!('ally' in p)))}
const byId=id=>all.find(u=>u.me.id===id),wolf=byId(wolves[0].me.id),victim=byId(crew[0].me.id),reporter=byId(crew[1].me.id),witness=byId(crew[2].me.id);
// Two-player position sync and anti-teleport using actual movement endpoints.
const aa=ss.find(s=>s.me.id===a.me.id);tick(300);
const moved=await call('sync',{epoch,seq:aa.me.seq+1,trail:[{x:29,y:22.8},{x:29,y:23.3}],face:1},a.token);
assert.equal(moved.me.y,23.3);assert(!moved.corrected);
const observed=await get(b,epoch);assert.equal(observed.players.find(p=>p.id===a.me.id).y,23.3);
tick(250);const hacked=await call('sync',{epoch,seq:moved.me.seq+1,trail:[{x:50,y:40}],face:1},a.token);assert(hacked.corrected);assert.equal(hacked.me.y,23.3);
await call('sync',{epoch,trail:[]},'00000000-0000-0000-0000-000000000000',401);
// Identity and initial cooldown: put test crew at valid floor cells, consistent with movement rules.
place(wolf,29,22.5);place(victim,29,23.5);place(reporter,28.5,23.5);place(witness,36.5,20.5);
await call('kill',{epoch,target:wolf.me.id},victim.token,403);
await call('kill',{epoch,target:victim.me.id},wolf.token,409);
tick(16000);await getStates(all,epoch);
await call('kill',{epoch,target:witness.me.id},wolf.token,409);
const killed=await call('kill',{epoch,target:victim.me.id},wolf.token);
assert.equal(killed.bodies.length,1);const body=killed.bodies[0];assert(body.name===victim.me.name);assert.equal(killed.me.killReadyAt-now,25000);
assert.equal(killed.players.some(p=>p.id===victim.me.id),false);
const ghost=await get(victim,epoch);assert(!ghost.me.alive);assert.equal(ghost.me.role,'crew');assert.equal((await get(witness,epoch)).bodies.length,0);
assert.equal((await get(reporter,epoch)).room.roster.find(p=>p.id===victim.me.id).reported,false);
await call('kill',{epoch,target:reporter.me.id},wolf.token,409);
await call('report',{epoch,bodyId:body.id},victim.token,403);
await call('hatch',{epoch,id:1,room:'駕駛艙'},reporter.token,403);
const report=await call('report',{epoch,bodyId:body.id},reporter.token);
assert.equal(report.room.meeting.victim,victim.me.name);assert.equal(report.room.meeting.reporter,reporter.me.name);assert.equal(report.room.meeting.until-now,55000);
assert.equal(report.bodies.length,0);assert(report.room.roster.find(p=>p.id===victim.me.id).reported);
const wMeeting=await get(wolf,epoch);assert.equal(wMeeting.room.meeting.id,report.room.meeting.id);
const stopped=await call('sync',{epoch,seq:wMeeting.me.seq+1,trail:[{x:29,y:22.8}]},wolf.token);assert(stopped.corrected);assert.equal(stopped.me.y,22.5);
await call('kill',{epoch,target:reporter.me.id},wolf.token,409);
await call('report',{epoch,bodyId:body.id},reporter.token,409);
await call('hatch',{epoch,id:1,room:'駕駛艙'},wolf.token,409);
tick(56000);await getStates(all,epoch);assert.equal((await get(wolf,epoch)).room.meeting,null);
await call('report',{epoch,bodyId:body.id},reporter.token,409);
await call('kill',{epoch,target:victim.me.id},wolf.token,409); // duplicate victim
place(wolf,7.5,9.1);const hatch=await call('hatch',{epoch,id:1,room:'駕駛艙'},wolf.token);assert.deepEqual([hatch.me.x,hatch.me.y],[17.5,42.5]);
place(reporter,7.5,9.1);await call('hatch',{epoch,id:1,room:'駕駛艙'},reporter.token,403);
place(victim,17.5,42.5);await call('hatch',{epoch,id:1,room:'反應爐'},victim.token,403);
const vt=assignmentTasks((await get(victim,epoch)).me.assignment)[0];place(victim,vt.x,vt.y);const done=await call('task',{epoch,type:vt.type},victim.token);assert.equal(done.me.tasks,vt.bit);assert(!done.me.alive);
const wt=assignmentTasks((await get(wolf,epoch)).me.assignment)[0];place(wolf,wt.x,wt.y);const fake=await call('task',{epoch,type:wt.type},wolf.token);assert.equal(fake.me.tasks,wt.bit);assert.equal(fake.room.taskProgress.done,done.room.taskProgress.done);
const reconnect=await get(victim,epoch);assert.equal(reconnect.me.role,'crew');assert.equal(reconnect.me.tasks,vt.bit);assert(!reconnect.me.alive);
const back=await call('return',{},a.token);assert.equal(back.room.phase,'lobby');assert.equal(back.me.role,'none');assert.equal(back.me.tasks,0);assert.equal(sql.prepare('SELECT count(*) count FROM sw_bodies WHERE room_code=?').get(code).count,0);
for(const u of all)assert((await get(u)).me.alive);
await call('leave',{},a.token);assert((await get(b)).me.host);
// Capacity & role scaling for 2, 7, and 15-player sessions. Allies only known to wolves.
for(const [n,count] of [[2,1],[7,2],[15,3]]){
 const r=await roomWith(n);await call('join',{name:'超額',code:r.room},null,409);const started=await call('start',{},r.owner.token);
 const allStates=await getStates(r.all,started.room.epoch);assert.equal(allStates.filter(s=>s.me.role==='wolf').length,count);
 assert.equal(new Set(allStates[0].room.roster.map(p=>p.color)).size,n);
 for(const s of allStates)assert.equal(s.allies.length,s.me.role==='wolf'?count-1:0);
 if(count>1){const w=allStates.filter(s=>s.me.role==='wolf');const w1=r.all.find(p=>p.me.id===w[0].me.id),w2=r.all.find(p=>p.me.id===w[1].me.id);tick(16000);await getStates(r.all,started.room.epoch);place(w1,29,22.5);place(w2,29,23.5);await call('kill',{epoch:started.room.epoch,target:w2.me.id},w1.token,409)}
}
// Legacy alpha03 playing room migration: safe return to lobby, no fabricated identities.
const legacy=await roomWith(2);sql.prepare("UPDATE sw_rooms SET phase='playing',epoch=5,round_nonce=NULL WHERE code=?").run(legacy.room);
const migrated=await get(legacy.owner,5);assert.equal(migrated.room.phase,'lobby');assert.equal(migrated.me.role,'none');
console.log('PASS: 2/4/7/15 seats, scaled random roles, private identities, movement, cooldown, out-of-range/ally/crew/duplicate kill rejection, visible bodies, ghost permissions, report meeting freeze & resume, hatch restriction, task/reconnect, round reset and legacy upgrade');
// Alpha 0.5: real worker actions, two wolves share cooldown, all three systems, pause/resume and expiry.
const testSab=await roomWith(7),startedSab=await call('start',{},testSab.owner.token),se=startedSab.room.epoch;
const sabStates=await getStates(testSab.all,se),lookup=s=>testSab.all.find(u=>u.me.id===s.me.id);
const [w1,w2]=sabStates.filter(s=>s.me.role==='wolf').map(lookup),[c1,c2,c3,c4,c5]=sabStates.filter(s=>s.me.role==='crew').map(lookup);
await call('sabotage',{epoch:se,type:'blackout'},c1.token,403);
await call('sabotage',{epoch:se,type:'blackout'},w1.token,409);
tick(25001);await getStates(testSab.all,se);
place(c1,29,20.5);place(w1,29,24.5);place(w2,29,22.5);
assert((await get(c1,se)).players.some(p=>p.id===w1.me.id));
await call('sabotage',{epoch:se,type:'constructor'},w1.token,400);
await call('sabotage',{epoch:se+1,type:'blackout'},w1.token,409);
const blackout=await call('sabotage',{epoch:se,type:'blackout'},w1.token);
const bid=blackout.room.sabotage.id;assert.equal(blackout.room.sabotage.deadline-now,60000);assert.equal(blackout.me.sightRadius,6);
await call('sabotage',{epoch:se,type:'oxygen'},w2.token,409);
const blackoutCrew=await get(c1,se);assert.equal(blackoutCrew.me.sightRadius,2.7);assert.equal(blackoutCrew.me.sabotageReadyAt,0);assert.equal(blackoutCrew.room.sabotage.id,bid);assert(!blackoutCrew.players.some(p=>p.id===w1.me.id));assert(!('actor' in blackoutCrew.room.sabotage));assert(!('saboteur' in blackoutCrew.room.sabotage));
await call('repair',{epoch:se,sabotageId:bid,node:'breaker'},c1.token,409);
place(w1,17.5,23.5);await call('repair',{epoch:se,sabotageId:bid,node:'breaker'},w1.token,403);
place(c1,17.5,23.5);await call('repair',{epoch:se,sabotageId:'old',node:'breaker'},c1.token,409);
const fix1=await call('repair',{epoch:se,sabotageId:bid,node:'breaker'},c1.token);assert.equal(fix1.room.sabotage.state,'repaired');assert.equal(fix1.me.sightRadius,6);
await call('repair',{epoch:se,sabotageId:bid,node:'breaker'},c1.token,409);
await call('sabotage',{epoch:se,type:'oxygen'},w2.token,409);
tick(35001);await getStates(testSab.all,se);
const oxygen=await call('sabotage',{epoch:se,type:'oxygen'},w2.token);const oid=oxygen.room.sabotage.id;
place(c1,48.5,5.5);const fixedOxygen=await call('repair',{epoch:se,sabotageId:oid,node:'pump'},c1.token);assert.equal(fixedOxygen.room.sabotage.state,'repaired');
tick(35001);await getStates(testSab.all,se);
const reactor=await call('sabotage',{epoch:se,type:'reactor'},w1.token);const rid=reactor.room.sabotage.id, deadline=reactor.room.sabotage.deadline;assert.equal(deadline-now,75000);
place(c1,17.5,37.5);const partial=await call('repair',{epoch:se,sabotageId:rid,node:'core'},c1.token);assert.equal(partial.room.sabotage.state,'active');assert.equal(partial.room.sabotage.mask,1);
await call('repair',{epoch:se,sabotageId:rid,node:'core'},c1.token,409);await call('repair',{epoch:se,sabotageId:rid,node:'coolant'},c1.token,409);
place(w1,29,22.5);place(c4,29,23.5);place(c3,28.5,23.5);
const corpse=(await call('kill',{epoch:se,target:c4.me.id},w1.token)).bodies[0];place(c4,28.5,39.5);await call('repair',{epoch:se,sabotageId:rid,node:'coolant'},c4.token,403);
const paused=await call('report',{epoch:se,bodyId:corpse.id},c3.token);assert.equal(paused.room.sabotage.deadline,deadline+55000);place(c2,28.5,39.5);
await call('repair',{epoch:se,sabotageId:rid,node:'coolant'},c2.token,409);
tick(55001);await getStates(testSab.all,se);const fixedReactor=await call('repair',{epoch:se,sabotageId:rid,node:'coolant'},c2.token);assert.equal(fixedReactor.room.sabotage.mask,3);assert.equal(fixedReactor.room.sabotage.state,'repaired');assert.equal((await get(c5,se)).room.sabotage.state,'repaired');
tick(35001);await getStates(testSab.all,se);const ending=await call('sabotage',{epoch:se,type:'oxygen'},w2.token);tick(60001);const timedOut=await get(c2,se);assert.equal(timedOut.room.phase,'finished');assert.equal(timedOut.room.result.winner,'wolf');assert.equal(timedOut.room.result.reason,'critical');assert.equal(timedOut.me.alive,true);
await call('repair',{epoch:se,sabotageId:ending.room.sabotage.id,node:'pump'},c2.token,409);
assert.equal((await get(w1,se)).room.result.winner,"wolf");
const resetSab=await call('return',{},testSab.owner.token);assert.equal(resetSab.room.sabotage,null);assert.equal(sql.prepare('SELECT sabotage_state FROM sw_rooms WHERE code=?').get(testSab.room).sabotage_state,'idle');
console.log('PASS Alpha 0.5: shared cooldown, crew/ghost/wolf guards, private initiator, blackout server LOS, oxygen repair, dual reactor repair, duplicate/stale/out-of-range, meeting timer extension, expiry/reconnect and reset');
// Alpha 0.6: vote/meeting state machine and all victory paths.
async function match(n){
 const r=await roomWith(n),start=await call('start',{},r.owner.token),epoch=start.room.epoch;
 const roles=await getStates(r.all,epoch),find=s=>r.all.find(u=>u.me.id===s.me.id);
 return {...r,epoch,wolves:roles.filter(s=>s.me.role==='wolf').map(find),crew:roles.filter(s=>s.me.role==='crew').map(find)};
}
const m=await match(4),e=m.epoch,w=m.wolves[0],[p1,p2,p3]=m.crew;
assert.equal((await get(p1,e)).room.taskProgress.total,12);
place(p1,7.5,6);await call('emergency',{epoch:e},p1.token,409);
place(p1,29,22.5);const dm=await call('emergency',{epoch:e},p1.token),mid=dm.room.meeting.id;
assert.equal(dm.room.meeting.stage,'discussion');assert.equal(dm.room.meeting.stageUntil-now,25000);
assert.equal(dm.me.emergencyUsed,true);assert.equal(dm.room.meeting.victim,null);
assert.equal(dm.room.roster.filter(x=>x.alive).length,4);assert(dm.room.roster.every(x=>!('role' in x)));
await call('vote',{epoch:e,meetingId:mid,target:w.me.id},p1.token,409);
await call('chat',{epoch:e,meetingId:'old',text:'bad'},p1.token,409);
const say=await call('chat',{epoch:e,meetingId:mid,text:'我剛到中央大廳'},p1.token);assert.equal(say.room.meeting.chat[0].text,'我剛到中央大廳');assert.equal((await get(p2,e)).room.meeting.chat[0].senderId,p1.me.id);
await call('chat',{epoch:e,meetingId:mid,text:'spam'},p1.token,409);
await call('emergency',{epoch:e},p2.token,409);
tick(25001);await getStates(m.all,e);
await call('vote',{epoch:e,meetingId:mid,target:p1.me.id},p1.token,400);
await call('vote',{epoch:e,meetingId:mid,target:'not-player'},p1.token,409);
const vv1=await call('vote',{epoch:e,meetingId:mid,target:w.me.id},p1.token);assert.equal(vv1.room.meeting.myVote,w.me.id);
await call('vote',{epoch:e,meetingId:mid,target:'skip'},p1.token,409);
const privateView=await get(p2,e);assert.equal(privateView.room.meeting.voted,1);assert.equal(privateView.room.meeting.myVote,null);assert.equal(privateView.room.meeting.result,null);assert(privateView.room.meeting.voters.every(v=>!('target' in v)&&!('target_id' in v)));
await call('vote',{epoch:e,meetingId:mid,target:p1.me.id},w.token);await call('vote',{epoch:e,meetingId:mid,target:w.me.id},p2.token);await call('vote',{epoch:e,meetingId:mid,target:p1.me.id},p3.token);
tick(25000);const tied=await get(p3,e);assert.equal(tied.room.meeting.stage,'result');assert.equal(tied.room.meeting.result.outcome,'tie');assert.equal(tied.room.meeting.result.ejectedId,null);assert(tied.room.roster.every(p=>p.alive));assert.equal(tied.room.meeting.result.tally[w.me.id],2);
await call('vote',{epoch:e,meetingId:mid,target:'skip'},p3.token,409);
tick(5001);await getStates(m.all,e);place(p1,29,22.5);await call('emergency',{epoch:e},p1.token,403);
place(p2,29,22.5);const skip=await call('emergency',{epoch:e},p2.token),sid=skip.room.meeting.id;tick(25001);await call('vote',{epoch:e,meetingId:sid,target:'skip'},p1.token);await call('vote',{epoch:e,meetingId:sid,target:'skip'},p2.token);await call('vote',{epoch:e,meetingId:sid,target:w.me.id},p3.token);
tick(25000);assert.equal((await get(p1,e)).room.meeting.result.outcome,'skip');tick(5001);await getStates(m.all,e);
place(p3,29,22.5);const endm=await call('emergency',{epoch:e},p3.token);tick(25000);
for(const u of [p1,p2,p3])await call('vote',{epoch:e,meetingId:endm.room.meeting.id,target:w.me.id},u.token);
tick(25001);const won=await get(p1,e);assert.equal(won.room.phase,'finished');assert.equal(won.room.result.winner,'crew');assert.equal(won.room.result.reason,'wolves_out');assert.equal(won.room.roster.find(p=>p.id===w.me.id).role,'wolf');assert.equal(won.room.roster.find(p=>p.id===w.me.id).alive,false);
await call('sabotage',{epoch:e,type:'oxygen'},w.token,409);
assert.equal((await get(w,e)).room.result.winner,'crew');await call('return',{},m.owner.token);assert.equal(sql.prepare('SELECT COUNT(*) n FROM sw_votes WHERE room_code=?').get(m.room).n,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM sw_chat WHERE room_code=?').get(m.room).n,0);
const restarted=await get(m.owner);assert.equal(restarted.room.phase,'lobby');assert.equal(restarted.me.emergencyUsed,false);assert.equal(restarted.room.result,null);
console.log('PASS Alpha 0.6: central terminal, public chat/rate limit, vote time/target/duplicate/privacy, tie, skip, last wolf ejection, reveal & reset');
// Ejection without victory, ghosts read-only, completed tasks include dead crew.
const gm=await match(5),ge=gm.epoch,gw=gm.wolves[0],[g1,g2,g3,g4]=gm.crew;
place(g1,29,22.5);const em=await call('emergency',{epoch:ge},g1.token);tick(25000);
for(const u of [gw,g2,g3])await call('vote',{epoch:ge,meetingId:em.room.meeting.id,target:g1.me.id},u.token);
tick(25001);const ejected=await get(g1,ge);assert.equal(ejected.room.phase,'playing');assert.equal(ejected.me.alive,false);assert.equal(ejected.room.meeting.result.outcome,'ejected');assert.equal(ejected.room.meeting.result.ejectedId,g1.me.id);assert.equal(ejected.room.roster.find(p=>p.id===gw.me.id).role,undefined);
tick(5001);await getStates(gm.all,ge);place(g2,29,22.5);const em2=await call('emergency',{epoch:ge},g2.token);
await call('chat',{epoch:ge,meetingId:em2.room.meeting.id,text:'ghost'},g1.token,403);
tick(25001);await call('vote',{epoch:ge,meetingId:em2.room.meeting.id,target:gw.me.id},g1.token,403);
await call('vote',{epoch:ge,meetingId:em2.room.meeting.id,target:g1.me.id},g2.token,409);
tick(30001);await getStates(gm.all,ge);
for(const u of gm.crew){for(const {type,x,y} of assignmentTasks((await get(u,ge)).me.assignment)){place(u,x,y);await call('task',{epoch:ge,type},u.token)}}
const tasksWin=await get(gw,ge);assert.equal(tasksWin.room.result.reason,'tasks');assert.equal(tasksWin.room.result.winner,'crew');assert.equal(tasksWin.room.taskProgress.done,16);
const pm=await match(3),pe=pm.epoch;tick(16000);await getStates(pm.all,pe);place(pm.wolves[0],29,22.5);place(pm.crew[0],29,23.5);
const parityWin=await call('kill',{epoch:pe,target:pm.crew[0].me.id},pm.wolves[0].token);assert.equal(parityWin.room.result.winner,'wolf');assert.equal(parityWin.room.result.reason,'parity');
const tm=await match(2),te=tm.epoch;assert.equal((await get(tm.wolves[0],te)).room.phase,'playing');tick(16000);await getStates(tm.all,te);place(tm.wolves[0],29,22.5);place(tm.crew[0],29,23.5);
const allCrewWin=await call('kill',{epoch:te,target:tm.crew[0].me.id},tm.wolves[0].token);assert.equal(allCrewWin.room.result.reason,'crew_out');
const bm=await match(4),be=bm.epoch;tick(25001);await getStates(bm.all,be);await call('sabotage',{epoch:be,type:'blackout'},bm.wolves[0].token);tick(60001);const powerExpired=await get(bm.crew[0],be);assert.equal(powerExpired.room.phase,'playing');assert.equal(powerExpired.room.sabotage.state,'failed');assert.equal(powerExpired.me.sightRadius,6.6);
const rm=await match(4),re=rm.epoch;tick(25001);await getStates(rm.all,re);await call('sabotage',{epoch:re,type:'reactor'},rm.wolves[0].token);tick(75001);assert.equal((await get(rm.crew[0],re)).room.result.reason,'critical');
console.log('PASS Alpha 0.6: nonfinal ejection, ghost chat/vote guards, task victory including ghost, parity, 2-seat practice, blackout nonlethal timeout, reactor critical defeat');
// Alpha 0.7: four geographically distributed private tasks, fake completion isolation, monitor authorization.
const tm7=await match(7),ep7=tm7.epoch,[wolf7,wolf72]=tm7.wolves,[crew7,crew72,crew73,crew74,crew75]=tm7.crew;
const taskStates=await getStates(tm7.all,ep7);
for(const st of taskStates){assert.equal(assignmentTasks(st.me.assignment).length,4);for(const group of [[0,3],[1,4],[2,7,8],[5,6,9]])assert.equal(group.filter(i=>st.me.assignment&(1<<i)).length,1);assert(st.room.roster.every(p=>!('assignment' in p)));assert(st.players.every(p=>!('assignment' in p)&&!('tasks' in p)))}
assert.equal(taskStates[0].room.taskProgress.total,20);
const own7=(await get(crew7,ep7)).me.assignment,ownW=(await get(wolf7,ep7)).me.assignment;
const good7=assignmentTasks(own7)[0],bad7=TASK_FIXTURES.map(([type,x,y],i)=>({type,x,y,bit:1<<i})).find(t=>!(own7&t.bit));
place(crew7,29,22.5);await call('task',{epoch:ep7,type:good7.type},crew7.token,409);
place(crew7,bad7.x,bad7.y);await call('task',{epoch:ep7,type:bad7.type},crew7.token,403);
place(crew7,good7.x,good7.y);const complete7=await call('task',{epoch:ep7,type:good7.type},crew7.token);assert.equal(complete7.room.taskProgress.done,1);
await call('task',{epoch:ep7,type:good7.type},crew7.token,409);
for(const t of assignmentTasks(ownW)){place(wolf7,t.x,t.y);const f=await call('task',{epoch:ep7,type:t.type},wolf7.token);assert.equal(f.room.taskProgress.done,1);assert.equal(f.room.phase,'playing')}
assert.equal((await get(wolf7,ep7)).me.tasks,ownW);assert.equal((await get(wolf7,ep7)).me.assignment,ownW);assert.equal((await get(crew7,ep7)).me.assignment,own7);assert.equal((await get(crew72,ep7)).room.taskProgress.done,1);
// Monitoring: only on request at terminal, limited four zones and no role/id/dead/hidden data.
const watch=u=>call('sync',{epoch:ep7,trail:[],monitor:true},u.token);
place(crew7,29,22.5);assert.equal((await watch(crew7)).monitor,null);
place(crew7,39.5,22.5);place(crew72,29,22.5);place(wolf7,17.5,21);place(crew73,48.5,5.5);place(crew74,49.5,38.5);place(crew75,7.5,6);place(wolf72,58.5,22.5);
assert.equal((await get(crew7,ep7)).monitor,null);const observed7=await watch(crew7);assert.equal(observed7.monitor.length,4);
assert(observed7.monitor[0].signals.some(p=>p.name===crew72.me.name));assert(observed7.monitor[1].signals.some(p=>p.name===wolf7.me.name));assert(observed7.monitor[2].signals.some(p=>p.name===crew73.me.name));assert(observed7.monitor[3].signals.some(p=>p.name===crew74.me.name));assert(!observed7.monitor.flatMap(z=>z.signals).some(p=>p.name===crew75.me.name||p.name===wolf72.me.name));assert(observed7.monitor.flatMap(z=>z.signals).every(p=>!('role' in p)&&!('id' in p)&&!('alive' in p)));
assert.equal((await call('sync',{epoch:ep7-1,trail:[],monitor:true},crew7.token)).monitor,null);
tick(25001);await getStates(tm7.all,ep7);await call('sabotage',{epoch:ep7,type:'blackout'},wolf7.token);assert.equal((await watch(crew7)).monitor,null);
place(crew72,17.5,23.5);const repair7=(await get(crew72,ep7)).room.sabotage;await call('repair',{epoch:ep7,sabotageId:repair7.id,node:'breaker'},crew72.token);
assert((await watch(crew7)).monitor);
place(wolf7,39.5,22.5);place(crew7,39.5,22.5);await call('kill',{epoch:ep7,target:crew7.me.id},wolf7.token);assert.equal((await watch(crew7)).monitor,null);assert((await watch(wolf7)).monitor);
place(crew72,29,22.5);const call7=await call('emergency',{epoch:ep7},crew72.token);assert.equal((await watch(wolf7)).monitor,null);assert.equal((await get(wolf7,ep7)).me.killReadyAt,call7.room.meeting.until+10000);
tick(55001);await getStates(tm7.all,ep7);place(wolf7,39.5,22.5);place(crew73,39.5,23.5);await call('kill',{epoch:ep7,target:crew73.me.id},wolf7.token,409);
assert.equal((await get(wolf7,ep7)).me.killReadyAt-now,9999);
await call('return',{},tm7.owner.token);assert.equal((await get(wolf7)).me.assignment,0);
console.log('PASS Alpha 0.7: randomized split assignments, private lists, unassigned & duplicate rejection, fake task scoring isolation, monitor range/request/blackout/ghost/meeting guards, post-meeting protection, reset');
