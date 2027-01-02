'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {create,VERSION}=require('./p2-stats'),{act,sweep,acknowledge,botDiagnostics}=require('./server');
const source=fs.readFileSync(require.resolve('./mobile135.js'),'utf8');
const guests=(n,botIndex=-1)=>Array.from({length:n},(_,i)=>({role:['主公','忠臣','反賊','內奸','反賊','忠臣','反賊','忠臣'][i],offers:['甲','乙'],bot:i===botIndex,name:'private-user-'+i,secret:'private-secret-'+i}));
function game(b,id,n,bot=-1,assisted=-1,leave=-1,autoSelect=-1){
 const players=guests(n,bot),r={matchId:id,capacity:n,players};b.begin(r);
 for(let i=0;i<n;i++)b.select(r,players[i],i%2?'乙':'甲',i!==bot&&i!==autoSelect);
 if(assisted>=0)b.assist(r,players[assisted]);if(leave>=0){b.assist(r,players[leave]);players[leave].bot=true;}
 return r;
}
function finish(b,r){r.winner='主公與忠臣';assert(b.finish(r));assert(!b.finish(r));}
const b=create(()=>1000);
const a=game(b,'pure-hidden',4);assert.equal(b.snapshot(['甲','乙']).completedMatches,0);finish(b,a);
const d=game(b,'mixed-hidden',5,2);finish(b,d);
const f=game(b,'assisted-hidden',4,-1,1);finish(b,f);
const g=game(b,'left-hidden',8,-1,-1,3);finish(b,g);
const h=game(b,'auto-hidden',6,-1,-1,-1,4);finish(b,h);
game(b,'abandoned-hidden',7);
let s=b.snapshot(['甲','乙']);assert.equal(s.completedMatches,5);assert.deepEqual(s.composition,{pureHuman:1,assistedHuman:3,mixed:1});
assert.equal(Object.values(s.baselines.pureHuman).reduce((n,x)=>n+x.picked,0),4);assert.equal(s.heroes[0].pureHuman.主公.wins,1);assert.equal(s.heroes[1].pureHuman.忠臣.wins,1);assert.equal(s.heroes[0].pureHuman.反賊.picked,1);
assert.deepEqual(b.snapshot(['甲','乙'],4).composition,{pureHuman:1,assistedHuman:1,mixed:0});assert.equal(b.snapshot(['甲','乙'],4).completedMatches,2);assert.equal(b.snapshot(['甲','乙'],5).completedMatches,1);assert.equal(b.snapshot(['甲','乙'],7).completedMatches,0);assert.equal(b.snapshot(['甲','乙'],8).completedMatches,1);
assert(!JSON.stringify(s).includes('hidden'));assert(!JSON.stringify(s).includes('private-user'));assert(!JSON.stringify(s).includes('private-secret'));
assert.equal(act({action:'balanceStats',capacity:6}).capacity,6);assert.throws(()=>act({action:'balanceStats',capacity:9}),/無效統計人數/);assert.throws(()=>act({action:'balanceStats',capacity:'4'}),/無效統計人數/);assert.equal(act({action:'balanceStats'}).version,VERSION);
console.log('PASS pure human classification, assisted/left/mixed exclusion, capacity isolation, no live/private/duplicate records, input validation');

// The browser wrapper preserves regular commands and attaches the visible match
// and per-seat control generation only to auto-play. No hidden data needed.
const adapter=source.split('// RC 2: bind the existing auto-play command')[1].split('// P2 RC 2: read-only')[0];
const sent=[],ctx={call:(...args)=>{sent.push(args);return 42},roomFlowState123:{matchId:'match-new',autoControlRevision:7}};
vm.createContext(ctx);vm.runInContext('// RC 2: bind the existing auto-play command'+adapter,ctx);
assert.equal(ctx.call('autoPlay',{enabled:true}),42);assert.equal(JSON.stringify(sent[0]),JSON.stringify(['autoPlay',{enabled:true,matchId:'match-new',autoControlRevision:7}]));ctx.call('play',{cardId:3});assert.equal(JSON.stringify(sent[1]),JSON.stringify(['play',{cardId:3}]));
console.log('PASS browser auto-play command adapter');

let now=Date.now(),real=Date.now;Date.now=()=>now;
const oldRand=crypto.randomInt;let seed=0x20270102;crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
try{
 const host=act({action:'create',name:'RC2 host',capacity:4});const h=(action,extra={})=>act({code:host.code,secret:host.secret,action,...extra});
 const second=act({action:'join',code:host.code,name:'RC2 second'});const q=(action,extra={})=>act({code:host.code,secret:second.secret,action,...extra});
 h('fillBots');h('settings',{settings:{result:60}});h('ready');q('ready');let v=h('start'),oldMatch=v.matchId;
 assert.equal(v.autoControlRevision,0);const stale={matchId:oldMatch,autoControlRevision:0,enabled:true};
 // Another seat may change its own setting and room revision without invalidating ours.
 q('autoPlay',{enabled:true});const on=h('autoPlay',{...stale,requestId:'enable01'});assert.equal(on.autoControlRevision,1);assert(on.players.find(p=>p.id===on.me).autoPlay);
 const off=h('autoPlay',{matchId:oldMatch,autoControlRevision:1,enabled:false,requestId:'disable01'});assert.equal(off.autoControlRevision,2);assert(!off.players.find(p=>p.id===off.me).autoPlay);
 assert.throws(()=>h('autoPlay',{...stale,requestId:'delayed01'}),/代打狀態已更新/);
 // An exact retransmission is idempotent, even when already switched back.
 assert.equal(h('autoPlay',{...stale,requestId:'enable01'}).autoControlRevision,2);assert(!h('state').players.find(p=>p.id===v.me).autoPlay);
 h('autoPlay',{matchId:oldMatch,autoControlRevision:2,enabled:true});
 for(let i=0;i<12000;i++){now+=1300;sweep();if(i%4===0){v=h('state');q('state');if(v.winner)break}}
 assert(v.winner);assert.deepEqual(botDiagnostics(host.code),{});const oldRevision=v.revision;
 h('reset');q('reset');assert.equal(h('state').started,false);h('ready');q('ready');const n=h('start');assert.notEqual(n.matchId,oldMatch);assert.equal(n.autoControlRevision,0);
 assert.throws(()=>h('autoPlay',{matchId:oldMatch,autoControlRevision:0,enabled:true,requestId:'stale000'}),/代打狀態已更新/);
 assert.throws(()=>h('autoPlay',{enabled:true,revision:oldRevision}),/代打狀態已更新/);
 assert(!h('state').players.find(p=>p.id===n.me).autoPlay);
 const ok=h('autoPlay',{matchId:n.matchId,autoControlRevision:0,enabled:true});assert.equal(ok.autoControlRevision,1);h('leave');q('leave');acknowledge([oldMatch]);
 console.log('PASS independent-seat takeover generations, retransmission, old-match and legacy stale-revision rejection, same-room rematch');
}finally{Date.now=real;crypto.randomInt=oldRand}
