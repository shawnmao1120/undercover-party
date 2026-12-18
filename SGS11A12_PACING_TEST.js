'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {act,sweep,audit}=require('./sgs/server');
const source=fs.readFileSync(path.join(__dirname,'sgs/server.js'),'utf8');
const logic=source.slice(source.indexOf('const BOT_PACE12='),source.indexOf('// Server-authoritative deadlines;'));
const sandbox={};vm.createContext(sandbox);vm.runInContext(logic+';this.check={paceSnapshot12,paceDelay12,paceAfter12,paceReady12,BOT_PACE12};',sandbox);
const {paceSnapshot12,paceDelay12,paceAfter12,paceReady12,BOT_PACE12}=sandbox.check;
function sample(){return {started:true,matchId:'test',phase:'play',turn:'a',players:[{alive:true},{alive:true}],logs:['上次行動'],combatSeq:0}}
{
 const r=sample(),b=paceSnapshot12(r);
 assert.equal(paceDelay12(b,r,'respond'),BOT_PACE12.quiet);
 assert.equal(paceDelay12(b,r,'play'),BOT_PACE12.card);
 r.logs.unshift('玩家 使用 五穀豐登');assert.equal(paceDelay12(b,r,'play'),BOT_PACE12.combat);
 r.logs.unshift('玩家受到1點傷害');r.combatSeq++;assert(paceDelay12(b,r,'respond')>=BOT_PACE12.combat);
 r.players[1].alive=false;r.logs.unshift('玩家 陣亡');assert.equal(paceDelay12(b,r,'respond'),BOT_PACE12.max);
 paceAfter12(r,b,'respond',10000);assert(!paceReady12(r,13599));assert(paceReady12(r,13600));
 r.matchId='new';assert(!paceReady12(r,13600));assert(paceReady12(r,14500));
}
let now=1600000000000;const realNow=Date.now;Date.now=()=>now;
const go=(h,action,extra={})=>act({action,code:h.code,secret:h.secret,...extra});
function make(capacity){
 const h=act({action:'create',capacity,name:'測試玩家'});go(h,'fillBots');go(h,'ready');go(h,'start');
 const v=go(h,'state');if(v.offers.length)go(h,'select',{hero:v.offers[0].name});return h;
}
function selecting(h){const v=go(h,'state');if(v.offers.length){const next=go(h,'select',{hero:v.offers[0].name});assert(next.revision>v.revision);return next}return v}
try{
 const a=make(4),va=go(a,'state');now+=400;
 const b=make(8),vb=go(b,'state');now+=100;sweep();
 assert.equal(go(a,'state').revision,va.revision);assert.equal(go(b,'state').revision,vb.revision);
 now+=400; // room a is due, room b still waits
 for(let i=0;i<20;i++)assert.equal(go(a,'state').revision,va.revision);
 sweep();const va2=go(a,'state');assert.equal(va2.revision,va.revision+1);assert.equal(go(b,'state').revision,vb.revision);
 for(let i=0;i<5;i++)sweep();assert.equal(go(a,'state').revision,va2.revision);
 now+=400;sweep();assert.equal(go(b,'state').revision,vb.revision+1);
 console.log('PASS room-local selection pacing, no poll acceleration, no double action on same tick');
 // Human selection is immediate, even if a different bot is waiting.
 for(const h of [a,b]){
  let v=selecting(h);
  for(let i=0;i<120&&['lord','select'].includes(v.phase);i++){now+=250;sweep();v=selecting(h)}
  assert(!['lord','select'].includes(v.phase),'selection progresses');
  const on=go(h,'autoPlay',{enabled:true});assert(on.players.find(p=>p.id===h.me).autoPlay);
  const off=go(h,'autoPlay',{enabled:false});assert(!off.players.find(p=>p.id===h.me).autoPlay);
  go(h,'autoPlay',{enabled:true});
 }
 console.log('PASS human selection immediate and autoplay toggle without waiting');
 let changes=[0,0],combat=[0,0],games=[false,false],recent=[null,null],handles=[a,b];
 for(let i=0;i<3200&&!games.every(Boolean);i++){
  now+=250;
  const prior=handles.map(h=>go(h,'state'));
  sweep();
  for(let j=0;j<2;j++){
   if(games[j])continue;
   const v=go(handles[j],'state');
   if(v.winner){games[j]=true;continue}
   if(v.revision!==prior[j].revision){
    assert.equal(v.revision,prior[j].revision+1);
    if(recent[j]!==null)assert(now-recent[j]>=BOT_PACE12.quiet,'automatic actions must be separated in ordinary play');
    recent[j]=now;changes[j]++;
    if((v.combatFx?.at(-1)?.seq||0)>(prior[j].combatFx?.at(-1)?.seq||0))combat[j]++;
   }
   if(v.winner)games[j]=true;
  }
 }
 assert(changes.every(n=>n>=20),JSON.stringify(changes));assert(combat.some(n=>n>0),'combat should occur');
 console.log('PASS paced 4 & 8 seat matches; automatic operations:',changes,'combat updates:',combat,'completed:',games);
}finally{Date.now=realNow}
