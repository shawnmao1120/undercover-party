const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const no=()=>{},grad={addColorStop:no};
const ctx=new Proxy({createLinearGradient:()=>grad,createRadialGradient:()=>grad,measureText:t=>({width:String(t).length*7})},{get(o,k){return k in o?o[k]:no}});
const elements=new Map();function el(id){return{id,value:'',width:264,height:172,clientWidth:1280,clientHeight:800,hidden:true,disabled:false,style:{},classList:{add:no,remove:no,toggle:no},setAttribute(k,v){this[k]=v},addEventListener:no,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1280,height:800})}}
const get=id=>{if(!elements.has(id))elements.set(id,el(id));return elements.get(id)};
const doc={getElementById:get,querySelectorAll:()=>[],querySelector:()=>get('dialog'),createElement:()=>el('canvas'),documentElement:el('html')};
let networkCalls=0;
const sandbox={document:doc,window:{addEventListener:no},innerWidth:1280,innerHeight:800,devicePixelRatio:1,requestAnimationFrame:no,performance:{now:()=>0},AbortController,sessionStorage:{getItem:()=>null,setItem:no,removeItem:no},setTimeout:()=>0,clearTimeout:no,fetch:()=>{networkCalls++;throw Error('AI must not call network')},console};
vm.createContext(sandbox);for(const file of ['game.js','network.js','solo-ai.js'])vm.runInContext(fs.readFileSync('dist/'+file,'utf8'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
run(`const assertLocal=(b,msg)=>{if(!b)throw Error(msg||'assert')};
 const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pos=(p,x,y)=>{p.x=x;p.y=y};
 const testMatch=(count=8,faction='crew',difficulty='normal',seed=7)=>new PracticeMatch({count,faction,difficulty,random:rng(seed)});
`);
const core=run(`(()=>{
 for(const [count,wolves] of [[4,1],[7,2],[15,3]])for(const faction of ['crew','wolf']){
  const m=testMatch(count,faction);assertLocal(m.players.length===count);assertLocal(m.players.filter(p=>p.role==='wolf').length===wolves);assertLocal(m.me.role===faction);assertLocal(m.players.every(p=>isFree(p.x,p.y)&&m.taskList(p).length===4));assertLocal(m.progress().total===(count-wolves)*4)
 }
 const m=testMatch(7,'wolf');m.start();const me=m.me,crew=m.players.filter(p=>p.role==='crew');
 const task=m.taskList(me)[0];pos(me,task.x,task.y);assertLocal(m.task(me,task.type));assertLocal(m.progress().done===0);assertLocal(!m.task(me,task.type));const ctask=m.taskList(crew[0])[0];pos(crew[0],ctask.x,ctask.y);assertLocal(m.task(crew[0],ctask.type));assertLocal(m.progress().done===1);
 pos(me,29,22.5);pos(crew[1],29,23.5);assertLocal(!m.kill(me,crew[1]));m.time=16;pos(crew[2],28.5,23.5);assertLocal(m.kill(me,crew[1]));assertLocal(crew[1].ghost&&!crew[1].alive);assertLocal(m.bodies.length===1);assertLocal(m.report(crew[2],m.bodies[0]));assertLocal(m.phase==='discussion');assertLocal(!m.vote(crew[2],me.id));assertLocal(!m.speak(crew[1],'test'));assertLocal(m.speak(crew[2],'觀察資訊'));
 const bpos=m.bots.map(p=>[p.x,p.y]);m.tick(12.01);assertLocal(m.phase==='voting');assertLocal(m.bots.every((p,i)=>p.x===bpos[i][0]&&p.y===bpos[i][1]));assertLocal(!m.vote(crew[1],me.id));assertLocal(m.vote(crew[2],me.id));assertLocal(!m.vote(crew[2],'skip'));
 for(const p of m.players.filter(p=>p.alive&&p!==me&&p!==crew[2]))m.vote(p,me.id);m.vote(me,'skip');m.tick(18.01);assertLocal(m.phase==='result');assertLocal(!me.alive);assertLocal(m.meeting.outcome.ejectedId===me.id);m.tick(4.01);assertLocal(m.exploring);assertLocal(m.bots.filter(p=>p.alive&&p.role==='wolf').every(p=>p.killAt>=m.time+9.99));
 const sab=testMatch(7,'wolf');sab.start();sab.time=26;assertLocal(sab.sabotageStart(sab.me,'blackout'));const c=sab.players.find(p=>p.role==='crew');assertLocal(sab.radius(c)===BLACKOUT_SIGHT&&sab.radius(sab.me)===SIGHT);assertLocal(!sab.sabotageStart(sab.me,'oxygen'));let n=sab.repairNodes()[0];pos(c,n.x,n.y);assertLocal(sab.repair(c,n));assertLocal(sab.sabotage.state==='repaired'&&sab.radius(c)===SIGHT);sab.time=62;assertLocal(sab.sabotageStart(sab.me,'reactor'));let nodes=sab.repairNodes();pos(c,nodes[0].x,nodes[0].y);assertLocal(sab.repair(c,nodes[0])&&sab.sabotage.state==='active');pos(c,nodes[1].x,nodes[1].y);assertLocal(sab.repair(c,nodes[1])&&sab.sabotage.state==='repaired');
 const expire=testMatch(4,'wolf');expire.start();expire.time=26;expire.sabotageStart(expire.me,'oxygen');expire.tick(61);assertLocal(expire.winner==='wolf'&&expire.reason==='critical');
 const equal=testMatch(3,'crew');assertLocal(equal.count===4);equal.start();equal.players.filter(p=>p.role==='crew').slice(1).forEach(p=>p.alive=false);equal.checkWin();assertLocal(equal.winner==='wolf');
 const win=testMatch(4,'crew');win.start();win.players.filter(p=>p.role==='crew').forEach(p=>p.mask=p.assignment);win.checkWin();assertLocal(win.winner==='crew'&&win.reason==='tasks');
 return 'PASS local engine: difficulty/faction/seats, tasks/fake, kill/witness/report, discussion/vote/ejection, ghost, cooldown, three sabotage paths, victory'
})()`);
console.log(core);
// Simulate autonomous games using the same real navigation, task, combat and voting loop.
const sims=run(`(()=>{
 const out=[];
 for(const [n,diff,seed] of [[4,'easy',11],[8,'normal',19],[15,'hard',31]]){
  const m=testMatch(n,'random',diff,seed);m.bots.push(m.me);m.start();
  const initial=m.players.map(p=>[p.x,p.y]);let moved=false,events={};
  for(let i=0;i<6000&&!m.winner;i++){m.tick(.12);if(!moved)moved=m.players.some((p,j)=>Math.hypot(p.x-initial[j][0],p.y-initial[j][1])>2);for(const e of m.drain())events[e.type]=(events[e.type]||0)+1;}
  assertLocal(moved,'bots must move');assertLocal(m.players.every(p=>isFree(p.x,p.y)),'bots stay in walkable geometry');assertLocal(m.winner,'autonomous game must reach victory');assertLocal((events.task||0)>0,'bots perform tasks');out.push({n,diff,winner:m.winner,reason:m.reason,seconds:Math.round(m.time),events});
 }return out
})()`);
console.log('PASS autonomous matches:',JSON.stringify(sims));
// Actual frontend adapter and controls, using no room API.
get('practiceButton').onclick();assert.match(get('modalTitle').textContent,/單人 AI 對局/);
get('aiCount').value='4';get('aiDifficulty').value='normal';get('aiFaction').value='wolf';get('aiStart').onclick();
assert(run('SpaceAI.active()&&SpaceNet.active()&&player.wolf'));assert.equal(get('roleOverlay').hidden,false);assert.equal(run('SpaceNet.canMove()'),false);get('roleContinue').onclick();assert(run('SpaceNet.canMove()'));assert.equal(run('SpaceNet.remotes().length'),3);assert.equal(get('teamCount').textContent,'0 / 12');
const t=run('assignedTasks().find(t=>t.type==="nav"||t.type==="comms")');run(`player.x=${t.x};player.y=${t.y};interact()`);assert.equal(get('modalTitle').textContent,t.name);
for(const k of (t.type==='nav'?[1,2,3,4]:[3,1,4,2]))get('taskKey'+k).onclick();assert.equal(get('modal').hidden,true);assert.equal(get('taskCount').textContent,'1 / 4 完成');assert.equal(get('teamCount').textContent,'0 / 12');
const before=run('SpaceNet.remotes().map(p=>[p.x,p.y])');run('for(let i=0;i<190;i++){clock+=.1;SpaceNet.interpolate(.1)}');const after=run('SpaceNet.remotes().map(p=>[p.x,p.y])');assert.notDeepEqual(before,after);
run('player.x=29;player.y=22.5;const first=SpaceNet.remotes()[0];first.x=29;first.y=23.5;for(const p of SpaceNet.remotes().slice(1)){p.x=7.5;p.y=6;}');
assert(run('!!SpaceNet.killTarget()'));get('killButton').onclick();assert(run('SpaceNet.bodies().length===1'));assert(run('signalEffects.length>0'));assert.equal(run('SpaceNet.remotes().length'),2);
run('SpaceNet.report(SpaceNet.reportable())');assert.equal(get('meetingOverlay').hidden,false);assert.equal(run('SpaceNet.canMove()'),false);get('chatInput').value='測試 <b>安全</b>';get('chatForm').onsubmit({preventDefault:no});assert.match(get('meetingChat').innerHTML,/&lt;b&gt;安全/);
run('for(let i=0;i<122;i++){clock+=.1;SpaceNet.interpolate(.1)}');assert.match(get('meetingStage').textContent,/秘密投票/);
get('voteSkip').onclick();get('voteConfirm').onclick();assert.equal(get('voteConfirm').textContent,'已投票');
run('for(let i=0;i<240;i++){clock+=.1;SpaceNet.interpolate(.1)}');assert(run('SpaceNet.canMove()||!document.getElementById("resultOverlay").hidden'));
if(get('resultOverlay').hidden){get('practiceButton').onclick();get('aiExit').onclick()}else get('resultLeave').onclick();
assert.equal(run('SpaceAI.active()'),false);assert.equal(run('SpaceNet.active()'),false);assert.equal(get('netButton').hidden,false);assert.equal(networkCalls,0);
console.log('PASS frontend: AI configuration, role reveal, fake task, autonomous motion, kill, report, chat, voting, result/exit; no network calls');
// A second real UI game: human crew, witnessed suspect, final ejection and replay control.
run('Math.random=()=>.1');get('practiceButton').onclick();get('aiCount').value='4';get('aiDifficulty').value='hard';get('aiFaction').value='crew';get('aiStart').onclick();assert(run('!player.wolf&&SpaceAI.active()'));get('roleContinue').onclick();
run('player.x=29;player.y=22.5;const suspectBot=SpaceNet.remotes().find(p=>p.role==="wolf");for(const b of SpaceNet.remotes().filter(p=>p.role==="crew"))b.evidence.set(suspectBot.id,{score:5,time:0,room:"中央大廳"});');
get('emergencyCall').onclick();get('confirmMeeting').onclick();assert.equal(get('meetingOverlay').hidden,false);
run('for(let i=0;i<122;i++){clock+=.1;SpaceNet.interpolate(.1)}');
const suspectID=run('suspectBot.id');get('practiceVote-'+suspectID).onclick();get('voteConfirm').onclick();
run('for(let i=0;i<190;i++){clock+=.1;SpaceNet.interpolate(.1)}');
assert.equal(get('resultOverlay').hidden,false);assert.equal(get('resultTitle').textContent,'船員獲勝');assert.match(get('resultRoster').innerHTML,/狼人/);
assert.match(get('resultReportBox').value,/模式：AI/);assert.match(get('resultReportBox').value,/勝利陣營：船員/);get('resultReturn').onclick();assert.equal(run('SpaceAI.active()'),false);assert.match(get('modalTitle').textContent,/單人 AI 對局/);assert.equal(networkCalls,0);
console.log('PASS human crew UI: meeting terminal, candidate ballot, AI evidence votes, actual victory screen, replay settings');
run(`{
 const a=new PracticeMatch({count:8,advanced:true,events:true,faction:'crew',random:rng(51)});a.start();
 const eng=a.players.find(p=>p.specialty==='engineer'),med=a.players.find(p=>p.specialty==='medic'),wolf=a.players.find(p=>p.role==='wolf'),v=a.players.find(p=>p.role==='crew'&&p!==med&&p!==eng);
 assertLocal(!!eng&&!!med&&eng.role==='crew'&&med.role==='crew','specialty allocation');
 pos(eng,hatches[0].x,hatches[0].y);assertLocal(a.hatch(eng,hatches[0]));assertLocal(a.hatch(eng,hatches[1]));assertLocal(!a.hatch(eng,hatches[0]));assertLocal(!a.canSabotage(eng));
 a.time=20;pos(med,29,22.5);pos(v,29,22.5);pos(wolf,29,22.5);assertLocal(a.shield(med,v));assertLocal(!a.shield(med,v));assertLocal(a.kill(wolf,v)&&v.alive&&v.shieldUntil===0);assertLocal(!a.kill(wolf,v));a.time=46;assertLocal(a.kill(wolf,v)&&!v.alive);
 a.spaceEvent={type:'dust',until:61};assertLocal(a.radius(eng)===DUST_SIGHT&&a.radius(wolf)===DUST_SIGHT&&a.radius(v)===SIGHT);a.time=62;assertLocal(!a.eventType());
}`);
console.log('PASS Beta 1.1 local: special role assignment, limited hatch, private shield, attack cooldown, random event vision and expiration');
run(`{
 const m=new PracticeMatch({count:8,mobility:true,random:rng(77)});m.start();const w=m.players.find(p=>p.role==='wolf'),c=m.players.find(p=>p.role==='crew');
 assertLocal(m.boost(w)&&m.boost(c));assertLocal(m.speed(w)===BOOST_SPEED&&m.speed(c)===BOOST_SPEED);assertLocal(!m.boost(c));
 m.time=3;assertLocal(m.speed(c)===WALK_SPEED);m.time=19;assertLocal(m.boost(c));c.alive=false;assertLocal(!m.boost(c)&&m.speed(c)===WALK_SPEED);
 const off=new PracticeMatch({count:6,mobility:false});off.start();assertLocal(!off.boost(off.me));
}`);
console.log('PASS Beta 1.2 local: equal boost, duration, cooldown, ghost guard and classic off');
run(`{
 const m=new PracticeMatch({count:10,advanced:true,expert:true,quickSignals:true,random:rng(81)});m.start();
 const scout=m.players.find(p=>p.specialty==='scout'),comms=m.players.find(p=>p.specialty==='comms'),[w,ally]=m.players.filter(p=>p.role==='wolf'),crew=m.players.find(p=>p.role==='crew'&&p!==scout&&p!==comms);
 assertLocal(scout&&comms&&m.scout(scout)&&m.radius(scout)===SCOUT_SIGHT&&!m.scout(scout));m.spaceEvent={type:'dust',until:1};assertLocal(m.radius(scout)===DUST_SIGHT);m.spaceEvent=null;
 pos(w,29,22.5);pos(crew,29,22.5);pos(scout,29,22.5);pos(ally,7.5,9.1);pos(comms,7.5,9.1);
 assertLocal(!m.sendSignal(crew,'focus',w));assertLocal(m.sendSignal(w,'focus',crew));assertLocal(m.visibleSignals(ally).some(t=>t.kind==='focus'));assertLocal(!m.visibleSignals(crew).some(t=>t.kind==='focus'));
 assertLocal(m.sendSignal(crew,'help'));assertLocal(m.visibleSignals(scout).some(t=>t.kind==='help'));assertLocal(!m.visibleSignals(comms).some(t=>t.kind==='help'));
 m.time=8;assertLocal(m.visibleSignals(ally).length===0);assertLocal(m.emergency(comms,true)&&comms.emergencyUsed&&!m.emergency(comms,true));
}`);
console.log('PASS Beta 1.3 local: expert roles, private broadcast, local LOS, scout cap, remote meeting');

run(`{
 const m=new PracticeMatch({count:8,faction:'crew',random:rng(88)});m.start();const c=m.me,w=m.players.find(p=>p.role==='wolf'),other=m.players.find(p=>p.role==='crew'&&p!==c);
 assertLocal(GHOST_NODES.every(n=>isFree(n.x,n.y)&&findPath(29,22.5,n.x,n.y).length>0));pos(c,GHOST_NODES[0].x,GHOST_NODES[0].y);pos(w,c.x,c.y);assertLocal(!m.collectGhost(c,'north'));
 m.time=20;c.shieldUntil=22;assertLocal(m.kill(w,c)&&w.killsDone===0);m.time=60;assertLocal(m.kill(w,c)&&w.killsDone===1&&!c.alive);const progress=JSON.stringify(m.progress());
 assertLocal(m.collectGhost(c,'north')&&!m.collectGhost(c,'north')&&!m.collectGhost(c,'east'));for(const n of GHOST_NODES.slice(1)){pos(c,n.x,n.y);assertLocal(m.collectGhost(c,n.id))}
 assertLocal(ghostCount(c.ghostMask)===3&&JSON.stringify(m.progress())===progress);pos(other,m.bodies[0].x,m.bodies[0].y);assertLocal(m.report(other,m.bodies[0])&&other.reportsDone===1&&!m.collectGhost(c,'south'));
 const before=roundRecords().length;personalResult('test-unique','AI','crew',true,{tasks:2,kills:0,reports:1,ghosts:3});personalResult('test-unique','AI','crew',true,{tasks:2,kills:0,reports:1,ghosts:3});
 assertLocal(roundRecords().length===before+1&&roundRecords()[0].stats.ghosts===3);assertLocal($('resultPersonal').textContent.includes('星光 3 / 3'));
}`);
console.log('PASS Beta 1.4 offline: reachable private ghost activity, stats, history dedupe, result HUD');
// Beta 1.5: explicit scaling, actual timers, visibility-bounded choice and full simulated matches at the tier boundaries.
run(`{
 for(const [n,d,v,k] of [[4,12,18,40],[5,12,18,30],[6,12,18,20],[7,16,22,30],[10,16,22,30],[11,20,28,30],[14,20,28,30],[15,20,28,40]]){
  const m=new PracticeMatch({count:n,tempo:'scaled',difficulty:'normal',faction:'wolf',random:rng(n)});m.start();assertLocal(m.pace.discuss===d&&m.pace.vote===v&&m.pace.kill===k);
  const w=m.me,c=m.players.find(p=>p.role==='crew');const start=m.pace.wolves===4?30:20;m.time=start;pos(w,29,22.5);pos(c,29,22.5);assertLocal(m.kill(w,c)&&w.killAt===start+k);const reporter=m.players.find(p=>p.role==='crew'&&p.alive);pos(reporter,29,22.5);assertLocal(m.report(reporter,m.bodies[0])&&m.meeting.stageEnd===start+d);m.time=start+d;m.tickMeeting();assertLocal(m.meeting.stageEnd===start+d+v);
 }
 const p={id:'w',x:0,y:0},a={id:'a',x:.2,y:0},b={id:'b',x:.9,y:0},w={id:'visible',x:2,y:0},hidden={id:'hidden',x:2,y:0};
 const crew=[a,b,w,hidden],observe=(_,z)=>z.id!=='hidden',witness=(x,z)=>x.id==='visible'&&(z.id==='w'||z.id==='a')||x.id==='hidden'&&(z.id==='w'||z.id==='b');
 assertLocal(observedWolfRisk(p,a,crew,observe,witness)===1&&observedWolfRisk(p,b,crew,observe,witness)===0);
 assertLocal(chooseWolfStrike(p,crew,observe,witness,(_,z)=>z.x<=1.35)===b);
}`);
const scaled=run(`(()=>{
 const out=[];
 for(const n of [4,6,7,10,11,15]){const m=new PracticeMatch({count:n,tempo:'scaled',difficulty:'normal',random:rng(193+n)});m.bots.push(m.me);m.start();let events={};for(let i=0;i<6000&&!m.winner;i++){m.tick(.12);for(const e of m.drain())events[e.type]=(events[e.type]||0)+1}
  assertLocal(m.winner,'scaled match must finish '+n);assertLocal(m.players.every(p=>isFree(p.x,p.y)));assertLocal((events.task||0)>0);out.push({n,seconds:Math.round(m.time),winner:m.winner,reason:m.reason})}
 return out
})()`);
console.log('PASS Beta 1.5 scaled matches and observable target risk:',JSON.stringify(scaled));

run(`{
 const classic=new PracticeMatch({count:15,tempo:'classic',faction:'wolf',random:rng(105)}),scaled=new PracticeMatch({count:15,tempo:'scaled',faction:'wolf',random:rng(105)});
 assertLocal(classic.players.filter(p=>p.role==='wolf').length===3&&classic.me.killAt===15,'classic unchanged');
 assertLocal(scaled.players.filter(p=>p.role==='wolf').length===4&&scaled.me.killAt===30,'opt-in full roster');
 const w=scaled.me,c=scaled.players.find(p=>p.role==='crew');scaled.start();pos(w,29,22.5);pos(c,29,23.5);scaled.time=29.99;assertLocal(!scaled.kill(w,c),'opening protection');
 scaled.time=30;assertLocal(scaled.kill(w,c)&&w.killAt===70,'reaches configured cooldown');
 assertLocal(maxWolfSeats(14)===3&&maxWolfSeats(15)===4);
}`);
console.log('PASS V1.0.6 classic role count unchanged, optional four-wolf opening protected');
