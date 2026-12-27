import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dummy={getContext(){return{}},classList:{add(){},remove(){}},style:{}};
const sandbox={document:{getElementById:()=>dummy,querySelectorAll:()=>[]},innerWidth:1280,innerHeight:800,console,setTimeout:()=>0,clearTimeout(){}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('dist/game.js','utf8').split("window.addEventListener('keydown'")[0],sandbox);
vm.runInContext(fs.readFileSync('dist/solo-ai.js','utf8').split('\n(() => {')[0],sandbox);
const run=s=>vm.runInContext(s,sandbox);
run(`const check=(yes,msg)=>{if(!yes)throw Error(msg||'assert')};
const person=(id,name,slot,role='crew',human=false)=>({id,name,slot,role,human,alive:true,x:29,y:22.5});`);
run(`(()=>{
 const a=person('a','甲',0),b=person('b','乙',1),c=person('c','丙',2),d=person('d','丁',3),h=person('h','玩家',4,'crew',true);
 const live=[a,b,c,d,h],msg=(p,t)=>({sender_id:p.id,text:aiWitnessText(t.name)});
 let claims=botPublicClaims(live,[msg(b,d),msg(b,d),msg(h,c),msg(c,d)]);
 check(claims.get(d.id)?.size===2&&!claims.has(c.id),'dedup and no fabricated human statement');
 check(botBallot(a,live,null,claims,.94,()=>0)?.id===d.id,'corroborated public evidence');
 check(botBallot(a,live,b,claims,.94,()=>0)?.id===b.id,'direct evidence priority');
 d.role='wolf';check(botBallot(a,live,null,claims,.94,()=>0)?.id===d.id,'crew decision independent from hidden roles');
 d.role='crew';claims=botPublicClaims(live,[msg(b,d),msg(c,b)]);
 check(botBallot(a,live,null,claims,.94,()=>0)===null,'conflicting claims skip');
 check(botBallot(a,live,null,new Map(),.94,()=>.5)===null,'no evidence skip');
 c.name=d.name;check(!botPublicClaims(live,[msg(b,d)]).size,'ambiguous duplicate names');
 a.role='wolf';b.role='wolf';check(botBallot(a,live,null,new Map(),.75,()=>0).role==='crew','wolves do not vote teammates');
 const profiles=[a,b,c].map(botProfile);check(new Set(profiles.map(p=>p.task)).size===3,'stable profiles');
 const p={...a,x:29,y:22.5},inc={x:29,y:23.5},exit=botDisengage(p,inc,[],(a,b)=>lineVisible(a.x,a.y,b.x,b.y,null,5.2));
 check(exit&&isFree(exit.x,exit.y)&&Math.hypot(exit.x-inc.x,exit.y-inc.y)>2,'reachable departure');
 check(botDisengage(p,inc,[],()=>false)===null,'no wall crossing');
})()`);
console.log('PASS V1.0.5 public evidence provenance, duplicate/ambiguous names, direct evidence priority, conflict and skip, faction privacy, temperament, collision-safe exit');
run(`(()=>{
 const m=new PracticeMatch({count:8,faction:'crew',difficulty:'normal',random:()=>.5});m.start();m.time=20;
 const w=m.bots.find(p=>p.role==='wolf'),v=m.players.find(p=>p.role==='crew'),others=m.players.filter(p=>p!==w&&p!==v);
 for(const p of others){p.x=7.5;p.y=6.5}
 w.x=29;w.y=22.5;v.x=29;v.y=23.5;w.killAt=0;
 m.botTick(w,.1);check(!v.alive&&w.goal?.kind==='evade'&&w.killsDone===1,'real AI kill triggers exit');
 const start={x:w.x,y:w.y};for(let i=0;i<20;i++){m.time+=.1;m.botTick(w,.1);check(isFree(w.x,w.y),'walkable movement')}
 check(Math.hypot(w.x-start.x,w.y-start.y)>2,'real AI walks away');
 const crew=others.filter(p=>p.role==='crew'),[first,second,third]=crew;first.evidence.set(w.id,{time:m.time,score:5});second.evidence.set(w.id,{time:m.time-181,score:5});
 check(m.suspect(second)===null,'stale clue expires');
 m.meet(third,null);check(m.botChat(first),'public statement');check(m.meeting.chat.some(c=>c.sender_id===first.id&&c.text===aiWitnessText(w.name)));
 m.phase='voting';m.random=()=>0;m.botVote(second);check(m.meeting.votes.get(second.id)===w.id,'other AI uses actual public statement');
})()`);
console.log('PASS V1.0.5 actual practice kill, disengagement walk, stale evidence and shared meeting statement');

run(`(()=>{
 const m=new PracticeMatch({count:8,faction:'crew',difficulty:'normal',random:()=>.5});m.start();m.time=20;
 const w=m.bots.find(p=>p.role==='wolf'),v=m.players.find(p=>p.role==='crew');
 for(const p of m.players.filter(p=>p!==w&&p!==v)){p.x=7.5;p.y=6.5}
 w.x=29;w.y=21.5;v.x=29;v.y=24.5;w.killAt=0;
 check(m.goal(w,'wander',{x:30,y:21.5}),'wander goal');
 m.botTick(w,.1);check(w.goal?.kind==='chase'&&w.goal.target===v.id&&v.alive,'near isolated target interrupts walking');
 v.x=29;v.y=22.5;w.x=29;w.y=21.5;v.shieldUntil=25;m.botTick(w,.1);
 check(v.alive&&w.killsDone===0&&w.goal?.kind!=='evade','shield block never creates successful exit');
})()`);
console.log('PASS V1.0.5 opportunistic visible chase and shield-block guard');
