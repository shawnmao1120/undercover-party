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


const {host,code,humans}=await setup(8,8),[killer,ghost,wolfGhost,reporter,otherWolf]=humans;
const start=await call('start',{},host.token),epoch=start.room.epoch;
sql.prepare("UPDATE sw_players SET role='crew',specialty='none' WHERE room_code=?").run(code);
for(const p of [killer,wolfGhost,otherWolf])sql.prepare("UPDATE sw_players SET role='wolf' WHERE id=?").run(p.me.id);
sql.prepare("UPDATE sw_players SET alive=0 WHERE id=?").run(wolfGhost.me.id);
const points=[['north',7.5,9.1],['east',48.5,9.1],['south',49.5,41.5]];
place(ghost.me.id,7.5,9.1);place(killer.me.id,7.5,9.1);
await call('ghost',{epoch,node:'north'},ghost.token,403);
sql.prepare('UPDATE sw_players SET kill_ready_at=0 WHERE id=?').run(killer.me.id);
sql.prepare('UPDATE sw_players SET shield_until=? WHERE id=?').run(now+1000,ghost.me.id);
const blocked=await call('kill',{epoch,target:ghost.me.id},killer.token);assert(blocked.blocked);assert.equal(blocked.me.personalStats.kills,0);
now+=26000;sql.prepare('UPDATE sw_players SET last_seen=?,kill_ready_at=0 WHERE room_code=?').run(now,code);
const killed=await call('kill',{epoch,target:ghost.me.id},killer.token);assert.equal(killed.me.personalStats.kills,1);assert.equal(killed.bodies.length,1);
const before=await sync(ghost,epoch);assert.equal(before.me.alive,false);assert.equal(before.me.ghostMask,0);
await call('ghost',{epoch:epoch-1,node:'north'},ghost.token,403);await call('ghost',{epoch,node:'south'},ghost.token,409);
const first=await call('ghost',{epoch,node:'north'},ghost.token);assert.equal(first.me.ghostMask,1);assert.equal(first.me.personalStats.ghosts,1);assert.deepEqual(first.room.taskProgress,before.room.taskProgress);
await call('ghost',{epoch,node:'north'},ghost.token,409);
const live=await sync(killer,epoch);assert.equal(live.me.ghostMask,0);assert.equal(live.me.personalStats.ghosts,0);assert(live.room.roster.every(p=>!('ghostMask'in p)&&!('personalStats'in p)));assert(live.players.every(p=>!('ghostMask'in p)&&!('personalStats'in p)));
for(const [id,x,y] of points.slice(1)){place(ghost.me.id,x,y);await call('ghost',{epoch,node:id},ghost.token)}
assert.equal((await sync(ghost,epoch)).me.personalStats.ghosts,3);
place(wolfGhost.me.id,7.5,9.1);assert.equal((await call('ghost',{epoch,node:'north'},wolfGhost.token)).me.ghostMask,1);
place(reporter.me.id,7.5,9.1);const report=await call('report',{epoch,bodyId:killed.bodies[0].id},reporter.token);assert.equal(report.me.personalStats.reports,1);
await call('report',{epoch,bodyId:killed.bodies[0].id},reporter.token,409);
place(wolfGhost.me.id,48.5,9.1);await call('ghost',{epoch,node:'east'},wolfGhost.token,403);
sql.prepare("UPDATE sw_rooms SET winner='crew',win_reason='wolves_out',ended_at=?,meeting_until=0 WHERE code=?").run(now,code);
const ended=await sync(ghost,epoch);assert.equal(ended.room.phase,'finished');assert.equal(ended.me.personalStats.ghosts,3);assert.equal((await sync(killer,epoch)).me.personalStats.kills,1);assert.equal((await sync(reporter,epoch)).me.personalStats.reports,1);
await call('ghost',{epoch,node:'east'},wolfGhost.token,409);
await call('return',{},host.token);assert(roster(code).every(p=>p.ghost_mask===0&&p.kills_done===0&&p.reports_done===0));
console.log('PASS Beta 1.4: real/blocked kill stats, private ghost collection both factions, range/duplicate/stale/meeting/finished guards, report, reset, unchanged team progress');
