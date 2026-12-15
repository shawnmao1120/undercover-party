const assert=require('node:assert/strict');
const {act,audit}=require('./server');
const realNow=Date.now;let now=realNow();Date.now=()=>now;
try{
for(let n=4;n<=8;n++){
 const host=act({action:'create',name:'Host',capacity:n});const ps=[host,...Array.from({length:n-1},(_,i)=>act({action:'join',code:host.code,name:'P'+i}))];
 const go=(p,action,extra={})=>act({action,code:p.code,secret:p.secret,...extra});
 const state=()=>go(host,'state');
 for(const p of ps)go(p,'ready');go(host,'start');let v=state();
 while(['lord','select'].includes(v.phase)){now=v.deadline+1;v=state()}
 let steps=0,attacks=0,checks=0;const roles=new Map(ps.map(p=>[p.me,go(p,'state').role]));
 while(!v.winner&&steps++<3000){
  if(['play','discard'].includes(v.phase)){audit(host.code);checks++}
  let p=ps.find(p=>p.me===v.turn),s=go(p,'state');let done=false;
  if(s.phase==='play'){
   const targets=s.players.filter(q=>q.alive&&q.id!==p.me).sort((a,b)=> (roles.get(p.me)==='反賊'?Number(b.id===s.lord)-Number(a.id===s.lord):Number(roles.get(b.id)==='反賊')-Number(roles.get(a.id)==='反賊'))||a.hp-b.hp);
   for(const c of s.hand.filter(c=>c.name==='殺')){for(const t of targets){try{go(p,'play',{cardId:c.id,target:t.id,revision:s.revision});attacks++;done=true;break}catch(e){if(!/無效攻擊目標|本回合已使用殺/.test(e.message))throw e}}if(done)break}
  }
  if(!done){now=v.deadline+1;v=state()}else v=state();
 }
 assert.ok(v.winner,`${n} players stalled at ${v.phase}`);audit(host.code);assert.ok(attacks>0);assert.equal(v.result.length,n);let owner=ps.find(p=>p.me===v.host);assert.throws(()=>go(ps.find(p=>p!==owner),'reset'));let reset=go(owner,'reset',{revision:v.revision});assert.equal(reset.phase,'lobby');assert.equal(reset.started,false);assert.ok(reset.players.every(q=>!q.ready&&!q.hero&&!q.handCount));for(const p of ps){assert.equal(go(p,'state').me,p.me);go(p,'ready')}assert.equal(go(owner,'start').phase,'lord');console.log(`${n} players: ${steps} steps, ${attacks} attacks, ${checks} audits, ${v.winner}, reset and restart passed`);
}
}finally{Date.now=realNow}
