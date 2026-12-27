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


const classic=await setup(4,4);const old=await call('start',{},classic.host.token);assert.equal(old.room.mobility,false);await call('boost',{epoch:old.room.epoch},classic.host.token,403);
const {host,code,humans}=await setup(4,4),[runner,other,wolf,ghost]=humans;
await call('rules',{advanced:false,events:false,mobility:true},other.token,403);
await call('rules',{advanced:false,events:false,mobility:'true'},host.token,409);
const config=await call('rules',{advanced:false,events:false,mobility:true},host.token);assert.equal(config.room.mobility,true);
await call('rules',{advanced:false,events:false},host.token);assert.equal((await sync(other)).room.mobility,true);
const state=await call('start',{},host.token),epoch=state.room.epoch;
sql.prepare("UPDATE sw_players SET role='crew' WHERE room_code=?").run(code);sql.prepare("UPDATE sw_players SET role='wolf' WHERE id=?").run(wolf.me.id);
sql.prepare("UPDATE sw_players SET alive=0 WHERE id=?").run(ghost.me.id);
await call('boost',{epoch:epoch-1},runner.token,403);await call('boost',{epoch},ghost.token,403);
await call('rules',{advanced:false,events:false,mobility:false},host.token,409);
// Find a clear path of length 4.8, independent of map details.
let lane;for(let y=1.5;y<45&&!lane;y++)for(let x=1.5;x<58&&!lane;x++){const pts=Array.from({length:6},(_,i)=>({x:x+.8*(i+1),y}));if(isFree(x,y)&&pts.every(t=>lineVisible(x,y,t.x,t.y,null,5)))lane={x,y,pts}}
assert(lane);
const resetPos=u=>{place(u.me.id,lane.x,lane.y);sql.prepare('UPDATE sw_players SET moved_at=? WHERE id=?').run(now,u.me.id)};
resetPos(runner);let base=await sync(runner,epoch);now+=1000;
let reject=await call('sync',{epoch,seq:base.me.seq+1,trail:lane.pts},runner.token);assert.equal(reject.corrected,true);assert.equal(reject.me.x,lane.x);
resetPos(runner);const boost=await call('boost',{epoch},runner.token);assert.equal(boost.me.boostUntil,now+2200);assert.equal(boost.me.boostReadyAt,now+18000);assert(boost.players.every(t=>!('boostUntil' in t)));
await call('boost',{epoch},runner.token,409);now+=1000;
let ok=await call('sync',{epoch,seq:boost.me.seq+1,trail:lane.pts},runner.token);assert.equal(ok.corrected,false);assert(Math.abs(ok.me.x-lane.pts.at(-1).x)<.001);
const reconnected=await sync(runner,epoch);assert.equal(reconnected.me.boostReadyAt,boost.me.boostReadyAt);
const w=await call('boost',{epoch},wolf.token);assert.equal(w.me.boostUntil,now+2200); // same skill for both factions
now+=3000;resetPos(runner);base=await sync(runner,epoch);now+=1000;
reject=await call('sync',{epoch,seq:base.me.seq+1,trail:lane.pts},runner.token);assert.equal(reject.corrected,true);
now+=18000;resetPos(runner);const next=await call('boost',{epoch},runner.token);assert(next.me.boostUntil>now);
const invalid=await call('sync',{epoch,seq:next.me.seq+1,trail:[{x:-1,y:-1}]},runner.token);assert(invalid.corrected);
await call('return',{},host.token);assert.equal((await sync(host)).room.mobility,true);assert(roster(code).every(p=>p.boost_until===0&&p.boost_ready_at===0));
console.log('PASS Beta 1.2: opt-in host setting, classic compatibility, crew/wolf equality, ghost/stale/cooldown guard, authorized accelerated trail, normal/expired boost rejection, collision, reconnect, reset');
// Mixed server AI opts into the same cooldown when chasing a visible target.
const mixed=await setup(6,2);await call('rules',{advanced:false,events:false,mobility:true},mixed.host.token);
const ms=await call('start',{},mixed.host.token),me=ms.room.epoch,mb=bots(mixed.code),hunter=mb[0];
sql.prepare("UPDATE sw_players SET role='crew' WHERE room_code=?").run(mixed.code);sql.prepare("UPDATE sw_players SET role='wolf',kill_ready_at=? WHERE id=?").run(now-1,hunter.id);
place(hunter.id,lane.x,lane.y);place(mixed.host.me.id,lane.pts.at(-1).x,lane.y);
for(const t of roster(mixed.code).filter(t=>t.id!==hunter.id&&t.id!==mixed.host.me.id))place(t.id,29,22.5);
now+=1000;await sync(mixed.host,me);const moved=roster(mixed.code).find(p=>p.id===hunter.id);
assert.equal(moved.boost_ready_at,now+18000);assert(moved.ai_goal.startsWith('chase:'));assert(isFree(moved.x,moved.y));
console.log('PASS mixed AI: visible isolated target, real boost cooldown, valid route');
