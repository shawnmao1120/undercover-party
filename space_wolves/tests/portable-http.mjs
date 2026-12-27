import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {startServer} from '../server/index.mjs';
import {openDatabase} from '../server/sqlite.mjs';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'space-wolves-http-'));
const dbPath=path.join(tmp,'test.sqlite'),secret='locally-generated-test-key-only';
const auth='Basic '+Buffer.from('tester:'+secret).toString('base64');
let app;
try{
 await assert.rejects(startServer({host:'0.0.0.0',port:0,dbPath}),/private PLAYTEST_ACCESS_KEY/);
 await assert.rejects(startServer({host:'0.0.0.0',port:0,accessKey:secret,dbPath}),/PUBLIC_ORIGIN/);
 assert.equal(fs.existsSync(dbPath),false);
 app=await startServer({host:'127.0.0.1',port:0,dbPath,accessKey:secret});
 let base=app.url;
 const request=(path,opts={})=>fetch(base+path,{...opts,headers:{authorization:auth,...opts.headers}});
 const deny=await fetch(base+'/');assert.equal(deny.status,401);assert.match(deny.headers.get('www-authenticate'),/Basic/);
 assert.equal((await fetch(base+'/api/health')).status,401);
 const html=await request('/');assert.equal(html.status,200);assert.match(await html.text(),/V1\.0\.13 Final/);
 const js=await request('/game.js?v=v102');assert.equal(js.status,200);assert.equal(js.headers.get('cache-control'),'private,max-age=120');
 assert.equal(await js.text(),fs.readFileSync('dist/game.js','utf8'));
 assert.deepEqual(await (await request('/api/health')).json(),{version:'1.0.13',status:'ready'});
 assert.equal((await request('/api/health',{method:'HEAD'})).status,200);
 assert.equal((await request('/.env')).status,404);
 assert.equal((await request('/api/room',{method:'POST',headers:{origin:'https://not-the-game.example','content-type':'application/json'},body:'{}'})).status,403);
 assert.equal((await request('/api/room',{method:'POST',body:'x'.repeat(17000)})).status,413);
 assert.equal((await request('/api/room',{method:'POST',body:'{'})).status,400);
 const api=async(action,data={},token=null,want=200)=>{
  const r=await request('/api/room',{method:'POST',headers:{'content-type':'application/json',origin:base,...(token?{'x-player-token':token}:{})},body:JSON.stringify({action,...data})});
  const body=await r.json();assert.equal(r.status,want,JSON.stringify({action,body}));assert.equal(body.ok,want===200);return body;
 };
 const host=await api('create',{name:'HTTP 房主',capacity:4}),code=host.room.code;
 const results=await Promise.all([1,2,3].map(n=>api('join',{code,name:'HTTP '+n})));
 const all=[host,...results];
 assert.equal(new Set(all.map(p=>p.me.id)).size,4);
 await api('sync',{},null,401);
 await api('start',{},results[0].token,403);
 await Promise.all(results.map(p=>api('ready',{ready:true},p.token)));
 const start=await api('start',{},host.token),epoch=start.room.epoch;
 assert.equal(start.room.phase,'playing');
 const views=await Promise.all(all.map(p=>api('sync',{epoch,trail:[]},p.token)));
 assert.equal(views.filter(p=>p.me.role==='wolf').length,1);
 for(const p of views.filter(v=>v.me.role==='crew')){assert.equal(p.allies.length,0);assert(p.room.roster.every(x=>!('role' in x)))}
 // Stop/reopen the actual listening server with persistent SQLite; tokens remain valid.
 await app.close();app=null;
 app=await startServer({port:0,dbPath,accessKey:secret});base=app.url;
 const restored=await api('sync',{epoch,trail:[]},host.token);assert.equal(restored.room.code,code);assert.equal(restored.room.phase,'playing');
 assert.equal(restored.me.id,host.me.id);
 for(const p of all.slice(1))await api('leave',{},p.token);
 await api('leave',{},host.token);
 assert.equal((await api('sync',{},host.token,401)).ok,false);
 console.log('PASS portable HTTP: protected page and APIs, health, assets, body limits, cross-origin rejection, four concurrent HTTP clients, private roles, real room, database restart and credential recovery');
 // Atomic batch must rollback a partially executed write.
 const test=openDatabase(':memory:',path.resolve('drizzle'));
 await test.DB.prepare('CREATE TABLE probe (n INTEGER PRIMARY KEY)').run();
 await assert.rejects(test.DB.batch([test.DB.prepare('INSERT INTO probe VALUES (1)'),test.DB.prepare('INSERT INTO probe VALUES (1)')]));
 assert.equal((await test.DB.prepare('SELECT COUNT(*) AS n FROM probe').first()).n,0);test.close();
 console.log('PASS portable SQLite: migration boot/restart, synchronous atomic batch rollback');
 await app.close();app=null;
 app=await startServer({port:0,dbPath:':memory:'});base=app.url;
 assert.equal((await fetch(base+'/')).status,200);
 assert.equal((await fetch(base+'/api/health')).status,200);
 console.log('PASS portable local-only unauthenticated mode; remote mode requires explicit key and HTTPS origin');
}finally{
 if(app)await app.close();
 fs.rmSync(tmp,{force:true,recursive:true});
}
