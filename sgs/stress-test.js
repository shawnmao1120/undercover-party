'use strict';
// Advance the simulated clock; a tight real-time loop never releases paced AI.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {act,sweep,audit,botDiagnostics,acknowledge}=require('./server');
let now=Date.now(),seed=0x20270102;Date.now=()=>now;crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
let errors=[],matches=0,seats=0,orig=console.error;console.error=(...a)=>errors.push(a.join(' '));
for(let round=0;round<5;round++)for(const difficulty of ['easy','normal','hard'])for(let n=4;n<=8;n++){
 const h=act({action:'create',name:'Tester',capacity:n});
 const go=(action,extra={})=>act({action,code:h.code,secret:h.secret,...extra});
 try{
  go('botDifficulty',{difficulty});assert.equal(go('state').botDifficulty,difficulty);
  go('settings',{settings:{cards14:round%2===0,result:60}});go('fillBots');go('ready');go('start');
  go('autoPlay',{enabled:true});
  let v,steps=0;
  for(;steps<3500;steps++){
   now+=1300;sweep();
   if(steps%5!==0)continue;
   v=go('state');if(v.deckCount!==undefined)audit(h.code);if(v.winner)break;
  }
  v=go('state');assert(v.winner,'Unfinished '+difficulty+' '+n+' '+v.phase);
  assert.deepEqual(botDiagnostics(h.code),{},'Invalid bot move');audit(h.code);
  matches++;seats+=n;acknowledge([v.matchId]);console.log(round,difficulty,n,steps,v.winner);
 }finally{go('leave')}
}
console.error=orig;assert.deepEqual(errors,[]);
const report=act({action:'balanceStats'});
assert.equal(report.completedMatches,matches);
assert.deepEqual(report.gameplay,{human:0,assisted:matches,bot:seats-matches});
console.log('PASS '+matches+' paced mixed-seat stress matches, 4–8 players, all difficulty levels; '+seats+' classified seats');
