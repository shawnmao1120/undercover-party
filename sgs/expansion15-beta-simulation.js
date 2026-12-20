'use strict';
const assert=require('node:assert/strict'), crypto=require('node:crypto'),{act,sweep,audit,botDiagnostics}=require('./server');
let seed=123456;const originalInt=crypto.randomInt;crypto.randomInt=(n)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const count=Number(process.env.PW_RC2_TRIALS||120);assert(Number.isInteger(count)&&count>=120&&count%30===0);let variantsSeen=new Set();
const names=new Set(Object.keys(require('./expansion15').heroes));
const stats=Object.fromEntries([...names].map(n=>[n,{matches:0,wins:0,alive:0,roles:{},skills:{}}]));
const real=Date.now,orig=console.error;let now=real(),errs=[];Date.now=()=>now;console.error=(...x)=>errs.push(x.join(' '));
try{
 const byDifficulty={easy:0,normal:0,hard:0},byDeck={basic:0,expanded:0},decisions={},lengths=[];for(let run=0;run<count;run++){seed=(0x12345678+Math.imul(run+1,2654435761))>>>0;
  const n=4+run%5,h=act({action:'create',name:'Alpha15 audit',capacity:n});const go=(action,extra={})=>act({action,code:h.code,secret:h.secret,...extra});go('fillBots');const expanded=Math.floor(run/15)%2===1;go('settings',{settings:{cards14:expanded}});byDeck[expanded?'expanded':'basic']++;const difficulty=['easy','normal','hard'][Math.floor(run/5)%3];go('botDifficulty',{difficulty});go('ready');go('start');
  let seen=new Set(),steps=0,v,auto=false;
  for(;steps<3000;steps++){
   v=go('state');if(v.deckCount!==undefined)audit(h.code);
   for(const e of v.skillFx164||[]){if(seen.has(e.seq))continue;seen.add(e.seq);if(e.name==='幻形'||e.name==='兵略'){assert((e.name==='幻形'?['weapon','wisdom','guard']:['range','limit']).includes(e.variant));variantsSeen.add(e.name+':'+e.variant)}const p=v.players.find(q=>q.id===e.source);assert(p&&e.targets.every(t=>v.players.some(q=>q.id===t)));if(names.has(p.hero)){let skills=stats[p.hero].skills;skills[e.name]=(skills[e.name]||0)+1}}
   if(v.winner)break;
   const me=v.players.find(p=>p.id===v.me);
   if(!auto&&v.offers?.length){go('select',{hero:(v.offers.find(o=>names.has(o.name))||v.offers[0]).name});go('autoPlay',{enabled:true});auto=true}
   else if(!auto&&me.hero){go('autoPlay',{enabled:true});auto=true}
   now+=1300;sweep()
  }
  assert(v.winner,'match not finished '+run+' '+v.phase);lengths.push(steps);for(const [k,num] of Object.entries(botDiagnostics(h.code)))decisions[k]=(decisions[k]||0)+num;
  for(const p of v.players){if(!names.has(p.hero))continue;let st=stats[p.hero];st.matches++;st.wins+=Number(v.result.find(x=>x.id===p.id).won);st.alive+=Number(p.alive);let role=p.role||'unknown';st.roles[role]=(st.roles[role]||0)+1}
  byDifficulty[difficulty]++;console.log('PASS',run+1,difficulty,'seats',n,'steps',steps,'winner',v.winner);go('leave')
 }
 assert.deepEqual(errs,[]);console.log('DIFFICULTY '+JSON.stringify(byDifficulty));console.log('DECK '+JSON.stringify(byDeck));console.log('BOT_FALLBACKS '+JSON.stringify(decisions));console.log('STEPS median '+lengths.sort((a,b)=>a-b)[Math.floor(lengths.length/2)]+' max '+Math.max(...lengths));console.log('STATS '+JSON.stringify(stats));assert.equal(variantsSeen.size,5);assert.deepEqual(decisions,{});console.log('PUBLIC VARIANTS '+JSON.stringify([...variantsSeen]))
}finally{Date.now=real;console.error=orig;crypto.randomInt=originalInt}
