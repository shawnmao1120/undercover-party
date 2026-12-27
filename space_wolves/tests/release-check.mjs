import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const url='https://release.test';
const db=new DatabaseSync(':memory:');
for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+file,'utf8'));
let reads=0;
const DB={prepare(query){assert.equal(query,'SELECT 1 AS ready');return {bind(...args){return {async first(){reads++;return db.prepare(query).get(...args)}}}}}};
const call=(path,method='GET',env={DB})=>worker.fetch(new Request(url+path,{method}),env);
for(const [path,file,type] of [
  ['/','index.html','text/html'],['/index.html','index.html','text/html'],
  ['/game.js?v=v113finalpublic','game.js','text/javascript'],['/network.js?v=v113finalpublic','network.js','text/javascript'],
  ['/solo-ai.js?v=v113finalpublic','solo-ai.js','text/javascript'],['/style.css?v=v113finalpublic','style.css','text/css']
]){
 const r=await call(path);assert.equal(r.status,200);assert(r.headers.get('content-type').startsWith(type));
 assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.equal(r.headers.get('cache-control'),file==='index.html'?'no-store':'public,max-age=120');
 assert.equal(await r.text(),fs.readFileSync('dist/'+file,'utf8'));
 const head=await call(path,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
 assert.equal((await call(path,'POST')).status,405);
}
const html=fs.readFileSync('dist/index.html','utf8');
assert.match(html,/<span class="version">V1\.0\.13 Final<\/span>/);assert(!/v10rc2|V1\.0 RC2/.test(html));
assert.equal((html.match(/\?v=v113finalpublic/g)||[]).length,4);
assert.equal((await call('/missing')).status,404);
const ready=await call('/api/health');assert.equal(ready.status,200);assert.deepEqual(await ready.json(),{version:'1.0.13',status:'ready'});
assert.equal(ready.headers.get('cache-control'),'no-store');assert.equal(ready.headers.get('x-content-type-options'),'nosniff');
const head=await call('/api/health','HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
assert.equal(reads,2);
const badMethod=await call('/api/health','POST');assert.equal(badMethod.status,405);assert.equal(badMethod.headers.get('allow'),'GET, HEAD');assert.equal(reads,2);
for(const env of [{},{DB:{prepare(){throw new Error('internal failure should not be returned')}}}]){
 const down=await call('/api/health','GET',env);assert.equal(down.status,503);assert.deepEqual(await down.json(),{version:'1.0.13',status:'unavailable'});
 const downHead=await call('/api/health','HEAD',env);assert.equal(downHead.status,503);assert.equal(await downHead.text(),'');
}
for(const headers of [{origin:'https://foreign.test'},{'sec-fetch-site':'cross-site'},{origin:url,'sec-fetch-site':'cross-site'}]){
 const r=await callRoom(headers,'{"action":"create","name":"blocked","capacity":4}',{DB:{prepare(){throw Error('unexpected DB access')}}});
 assert.equal(r.status,403);
}
const invalid=await callRoom({},'[]',{DB});assert.equal(invalid.status,400);
async function callRoom(headers,body,env){
 return worker.fetch(new Request(url+'/api/room',{method:'POST',headers:{'content-type':'application/json',...headers},body}),env);
}
assert.equal(db.prepare('SELECT COUNT(*) n FROM sw_rooms').get().n,0);
assert.equal(db.prepare('SELECT COUNT(*) n FROM sw_players').get().n,0);
db.close();
console.log('PASS V1.0 release: exact deployed assets, version/cache, HTTP GET/HEAD/method behavior, DB connectivity/no writes, failure response');
