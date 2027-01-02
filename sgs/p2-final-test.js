'use strict';
// Release acceptance: both client and server announce the same final build,
// preserve aggregate-only statistics, and exercise its public HTTP contract.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {VERSION}=require('./p2-stats'),{server}=require('./server');
const ui=fs.readFileSync(require.resolve('./mobile135.js'),'utf8');
assert.equal(VERSION,'V2.0.3 Final');
assert(ui.includes("el.textContent='"+VERSION+"｜多人連線'"));
assert(ui.includes("bar.textContent.replace('V2.0.2 Final','"+VERSION+"')"));
assert(ui.includes("result.version!=='"+VERSION+"'"));
assert(ui.includes('本伺服器已結束的對局'));assert(ui.includes('統計起算（本機時間）'));
assert(!ui.includes('V2.0.3 P2 RC 2'));assert(!ui.includes('僅統計已結束的測試服對局'));
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 async function stats(path,capacity){const response=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'balanceStats',capacity})});assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/application\/json/);assert.equal(response.headers.get('cache-control'),'no-store');return response.json();}
 const start=await stats('/sgs/api',0);assert.equal(start.version,VERSION);assert(Number.isFinite(start.since)&&start.since<=Date.now());assert.equal(start.completedMatches,0);
 if(process.env.PW_EXPANSION15==='on')assert.equal(start.heroes.length,51);
 assert.equal(new Set(start.heroes.map(h=>h.name)).size,start.heroes.length);
 for(const n of [4,5,6,7,8]){
  const x=await stats('/sgs/api',n);assert.equal(x.capacity,n);assert.equal(x.version,VERSION);assert.equal(x.since,start.since);assert.deepEqual(x.heroes,start.heroes);
  assert.deepEqual(x.composition,{pureHuman:0,assistedHuman:0,mixed:0});assert.deepEqual(x.duration,{under15:0,from15to30:0,from30to60:0,over60:0});
  assert.deepEqual(Object.keys(x).sort(),['baselines','capacity','completedMatches','composition','duration','gameplay','heroes','selected','since','version'].sort());
  for(const hero of x.heroes)for(const mode of ['pureHuman','human','assisted','bot','manual','automatic'])for(const role of ['主公','忠臣','反賊','內奸'])assert.deepEqual(hero[mode][role],{offered:0,picked:0,wins:0});
 }
 assert.deepEqual(await stats('/api',0),start);
 const invalid=await fetch(url+'/sgs/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'balanceStats',capacity:3})});assert.equal(invalid.status,400);
 console.log('PASS Final release identity, 51-hero roster (expansion enabled), 4–8 player filters, uncached aggregate-only stats, legacy /api compatibility');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close()});
