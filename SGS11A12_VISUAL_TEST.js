'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'sgs/index.html'),'utf8');
const start=html.indexOf('let combatQueue26=Promise.resolve(),combatGeneration12=0;');
const end=html.indexOf("document.addEventListener('visibilitychange'",start);
assert(start>=0&&end>start);
let time=0;
const c={console,performance:{now:()=>time},document:{hidden:false},combat26:e=>e()};
vm.createContext(c);vm.runInContext(html.slice(start,end)+';this.test={clearCombatQueue12,queueCombatTask12,queueCombat26,wait:()=>combatQueue26};',c);
(async()=>{
 const {clearCombatQueue12,queueCombatTask12,queueCombat26,wait}=c.test;
 const played=[];queueCombat26(()=>played.push('a'));queueCombat26(()=>played.push('b'));await wait();
 assert.deepEqual(played,['a','b']);
 queueCombatTask12(()=>played.push('expired'));time=7000;await wait();assert(!played.includes('expired'));
 queueCombatTask12(()=>played.push('prior match'));clearCombatQueue12();queueCombatTask12(()=>played.push('new match'));await wait();assert(!played.includes('prior match'));assert(played.includes('new match'));
 c.document.hidden=true;queueCombatTask12(()=>played.push('hidden'));await wait();assert(!played.includes('hidden'));
 assert(html.includes('noticeQueue.shift().line'));assert(html.includes('const maxNotices=6;'));assert(html.includes('now-item.at<=6500'));assert(html.includes('old.matchId!==v.matchId'));assert(html.includes("if(gen12!==combatGeneration12||document.hidden)return;"));assert(html.includes('queueCombatTask12(()=>deathFx'));
 console.log('PASS chronological playback, stale effect expiration, match isolation, hidden-tab suppression, bounded notice backlog');
})().catch(e=>{console.error(e);process.exitCode=1});
