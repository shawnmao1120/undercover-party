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



// Simultaneous retries use exactly one token-backed seat, not a name-based lookup.
const token=crypto.randomUUID();const created=await Promise.all(Array.from({length:6},()=>call('create',{name:'重試房主',capacity:4},token)));
assert.equal(new Set(created.map(s=>s.room.code)).size,1);assert.equal(new Set(created.map(s=>s.me.id)).size,1);
const host=created[0],code=host.room.code;
const guestToken=crypto.randomUUID();const joined=await Promise.all(Array.from({length:5},()=>call('join',{name:'重試好友',code},guestToken)));
assert.equal(new Set(joined.map(s=>s.me.id)).size,1);assert.equal(roster(code).length,2);
const guest=joined[0],other=await call('create',{name:'別間房',capacity:4});
await call('join',{name:'重試好友',code:other.room.code},guestToken,409);
assert.equal(roster(other.room.code).length,1);
await call('create',{name:'無效',capacity:4},'not-a-valid-uuid',400);
const third=await call('join',{name:'船員三',code}),fourth=await call('join',{name:'船員四',code});
for(const p of [guest,third,fourth])await call('ready',{ready:true,epoch:0},p.token);
let active=await call('start',{epoch:0},host.token),e1=active.room.epoch;
assert.equal((await call('join',{name:'重試好友',code},guestToken)).me.role,(await sync(guest,e1)).me.role);
assert.equal((await call('create',{name:'重試房主',capacity:4},token)).room.epoch,e1);
const back=await call('return',{epoch:e1},host.token),e2=back.room.epoch;
assert.equal(back.room.phase,'lobby');
for(const [action,body] of [['ready',{ready:true}],['appearance',{outfit:'cat'}],['addBot',{}],['removeBot',{target:'fake'}],['settings',{difficulty:'hard',wolves:1,discuss:35,vote:25,kill:30}],['rules',{advanced:false,events:false}],['start',{}],['return',{}]])await call(action,{...body,epoch:e1},host.token,409);
assert.equal(room(code).epoch,e2);
for(const p of [guest,third,fourth])await call('ready',{ready:true,epoch:e2},p.token);
active=await call('start',{epoch:e2},host.token);const e3=active.room.epoch;assert(e3>e2);
await call('return',{epoch:e1},host.token,409);assert.equal(room(code).epoch,e3);
// A disconnected host's seat and role survive migration during a live round.
const oldRole=active.me.role;
now+=95000;
sql.prepare('UPDATE sw_players SET last_seen=? WHERE id=?').run(now-2000,third.me.id);
const migrated=await sync(third,e3);assert.equal(migrated.me.host,true);assert.equal(migrated.room.epoch,e3);assert.equal(roster(code).length,4);
const recovered=await sync(host,e3);assert.equal(recovered.me.id,host.me.id);assert.equal(recovered.me.role,oldRole);assert.equal(recovered.me.host,false);
await call('return',{epoch:e3},host.token,403);
await call('return',{epoch:e3},third.token);assert.equal(room(code).phase,'lobby');
console.log('PASS RC1: concurrent entry dedupe, private seat recovery after start, cross-room rejection, stale epochs, offline host migration and unchanged role');
// Explicit host departure prefers the connected human to an earlier offline one.
const r=await setup(4,3);const [a,b,c]=r.humans;now+=20000;
await sync(c,0);await call('leave',{},a.token);
assert.equal(room(r.code).host_id,c.me.id);
console.log('PASS RC1: departure transfers host to connected human rather than offline seat');
