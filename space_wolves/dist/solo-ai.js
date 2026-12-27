'use strict';
// Local practice engine. No network writes, no room credentials, no external AI requests.
const PRACTICE_NAMES=['星棉','桃桃','柚柚','小芽','布丁','月球','小霧','雪泡','阿藍','橘子','星砂','蘑菇','小栗','棉花'];
const PRACTICE_COLORS=['#54c8df','#f78db5','#f5c462','#8ce0b0','#b0a2fb','#ff9878','#e6eef6','#71a7f4','#f18bb8','#9fd3f5','#dfb86d','#76dbc9','#e2a0f5','#b7d983','#c4b4ab'];
const PRACTICE_SPAWNS=[[29,22.5],[29,20.5],[28,23.5],[30,23.5],[28,20.5],[30,20.5],[27.5,24.5],[30.5,24.5],[27.5,19.5],[30.5,19.5],[28,25.5],[30,25.5],[29,18.5],[29,24.5],[29,25.5]];
const PRACTICE_LEVELS={
 easy:{label:'簡單',speed:2.05,work:4.8,think:1.5,killWait:33,precision:.48,sabotageDelay:12,repair:3.8},
 normal:{label:'普通',speed:2.65,work:3.2,think:1.0,killWait:25,precision:.75,sabotageDelay:6,repair:2.4},
 hard:{label:'困難',speed:3.15,work:2.1,think:.65,killWait:21,precision:.92,sabotageDelay:2,repair:1.5}
};
const PRACTICE_DISCUSSION=12,PRACTICE_VOTE=18,PRACTICE_RESULT=4;
const practiceEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
class PracticeMatch {
 constructor({count=8,difficulty='normal',faction='random',name='星星船員',advanced=false,events=false,mobility=false,expert=false,quickSignals=true,tempo='classic',random=Math.random}={}){
  this.recordId='ai:'+Date.now()+':'+Math.random().toString(36).slice(2);this.random=random;this.count=Math.max(4,Math.min(15,Math.floor(Number(count)||8)));this.difficulty=Object.hasOwn(PRACTICE_LEVELS,difficulty)?difficulty:'normal';this.level=PRACTICE_LEVELS[this.difficulty];this.tempo=['scaled','explore','trial'].includes(tempo)?tempo:'classic';this.pace=this.tempo==='trial'?trialTempo(this.count):this.tempo==='explore'?explorationTempo(this.count):this.tempo==='scaled'?recommendedTempo(this.count,true):{discuss:PRACTICE_DISCUSSION,vote:PRACTICE_VOTE,kill:25};this.botKillWait=this.pace.kill+this.level.killWait-25;
  this.mobility=!!mobility;this.advanced=!!advanced&&this.count>=6;this.expert=!!expert&&this.advanced&&this.count>=8;this.quickSignals=!!quickSignals;this.eventsEnabled=!!events;this.spaceEvent=null;this.eventNext=65;this.time=0;this.phase='reveal';this.meeting=null;this.winner=null;this.reason=null;this.bodies=[];this.firstKillAt=null;this.totalKills=0;this.sabotage=null;this.sabotageReady=25;this.nextSabTry=25+this.level.sabotageDelay;this.events=[];this.repairPlan=new Map();this.nextRepairPlan=0;this.lastResult=null;
  const wolfCount=this.tempo!=='classic'?this.pace.wolves:this.count>=11?3:this.count>=7?2:1,ids=Array.from({length:this.count},(_,i)=>i);
  for(let i=ids.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
  if(faction==='wolf'){const i=ids.indexOf(0);[ids[0],ids[i]]=[ids[i],ids[0]]}else if(faction==='crew'){const i=ids.indexOf(0);if(i<wolfCount)[ids[i],ids[wolfCount]]=[ids[wolfCount],ids[i]]}
  const wolves=new Set(ids.slice(0,wolfCount));
  this.players=Array.from({length:this.count},(_,i)=>{
   const [x,y]=PRACTICE_SPAWNS[i];return {id:'ai'+i,slot:i,human:i===0,name:i===0?name:PRACTICE_NAMES[i-1],color:PRACTICE_COLORS[i],outfit:i===0?'classic':Object.keys(OUTFITS)[i%Object.keys(OUTFITS).length],x,y,role:wolves.has(i)?'wolf':'crew',specialty:'none',skillUsed:0,scoutUntil:0,signalAt:-99999,signalKind:null,signalRoom:null,signalTarget:null,signalTargetName:null,shieldUntil:0,boostUntil:0,boostReadyAt:0,alive:true,ghost:false,face:1,moving:false,assignment:this.pick(TASK_MASKS),mask:0,ghostMask:0,killsDone:0,reportsDone:0,killAt:wolves.has(i)&&wolfCount===4?FOUR_WOLF_OPENING_MS/1000:15,emergencyUsed:false,route:[],goal:null,workUntil:0,thinkAt:this.random()*1.5,nextChase:0,evidence:new Map(),lastRoom:'中央大廳',lastKill:-99};
  });
  if(this.advanced){const crew=ids.slice(wolfCount).map(i=>this.players[i]);crew[0].specialty='engineer';crew[1].specialty='medic';if(this.expert){crew[2].specialty='scout';if(this.count>=10)crew[3].specialty='comms'}}
  this.me=this.players[0];this.bots=this.players.slice(1);
 }
 pick(a){return a[Math.min(a.length-1,Math.floor(this.random()*a.length))]}
 get exploring(){return this.phase==='explore'&&!this.winner}
 get activeMeeting(){return ['discussion','voting','result'].includes(this.phase)&&!!this.meeting}
 start(){if(this.phase==='reveal')this.phase='explore'}
 notify(type,detail={}){this.events.push({type,...detail})}
 drain(){return this.events.splice(0)}
 baseSight(){return this.tempo!=='classic'?normalRoomSight(this.count):SIGHT}
 radius(p){return !p.alive?SIGHT:this.sabotage?.state==='active'&&this.sabotage.type==='blackout'&&p.role==='crew'?BLACKOUT_SIGHT:this.eventType()==='dust'?DUST_SIGHT:p.role==='crew'&&p.specialty==='scout'&&p.scoutUntil>this.time?SCOUT_SIGHT:this.baseSight()}
 sees(p,q,range=this.radius(p)){return lineVisible(p.x,p.y,q.x,q.y,null,range)}
 eventType(){return this.exploring&&this.spaceEvent?.until>this.time&&this.sabotage?.state!=='active'?this.spaceEvent.type:null}
 canScout(p){return this.expert&&this.exploring&&p.alive&&p.role==='crew'&&p.specialty==='scout'&&!p.skillUsed&&this.eventType()!=='dust'&&!(this.sabotage?.state==='active'&&this.sabotage.type==='blackout')}
 scout(p){if(!this.canScout(p))return false;p.skillUsed=1;p.scoutUntil=this.time+SCOUT_MS/1000;return true}
 sendSignal(p,kind,target=null){const def=Object.hasOwn(QUICK_SIGNALS,kind)?QUICK_SIGNALS[kind]:null,now=this.time*1000;if(!this.quickSignals||!this.exploring||!p.alive||!def||p.signalAt+SIGNAL_COOLDOWN>now||def.wolf&&p.role!=='wolf')return false;
  if(kind==='focus'&&(!this.players.includes(target)||!target.alive||target.role!=='crew'||!this.sees(p,target)))return false;
  p.signalKind=kind;p.signalAt=now;p.signalRoom=def.wolf?(tile(p.x,p.y)?.name||'星際環廊'):null;p.signalTarget=kind==='focus'?target.id:null;p.signalTargetName=kind==='focus'?target.name:null;return true}
 visibleSignals(p){if(!this.quickSignals||!this.exploring||!p.alive)return [];return this.players.filter(t=>t.alive&&t.signalAt>this.time*1000-SIGNAL_MS&&Object.hasOwn(QUICK_SIGNALS,t.signalKind)&&(QUICK_SIGNALS[t.signalKind].wolf?p.role==='wolf'&&t.role==='wolf':t===p||this.sees(p,t,Math.min(this.radius(p),5.5)))).sort((a,b)=>b.signalAt-a.signalAt).slice(0,5).map(t=>({name:t.name,kind:t.signalKind,at:t.signalAt,cabin:t.signalRoom,target:t.signalTargetName}))}
 boost(p){if(!this.mobility||!this.exploring||!p.alive||p.boostReadyAt>this.time)return false;p.boostUntil=this.time+BOOST_DURATION/1000;p.boostReadyAt=this.time+BOOST_COOLDOWN/1000;return true}
 speed(p,base=WALK_SPEED){return base+(this.mobility&&p.alive&&p.boostUntil>this.time?BOOST_SPEED-WALK_SPEED:0)}
 canHatch(p){return this.exploring&&p.alive&&(p.role==='wolf'||p.specialty==='engineer'&&p.skillUsed<2)}
 hatch(p,h){if(!this.canHatch(p)||!hatches.includes(h)||!this.sees(p,h,1.35))return false;if(p.role==='crew')p.skillUsed++;p.x=h.dest.x;p.y=h.dest.y;return true}
 shield(p,q){if(!this.exploring||!p.alive||p.role!=='crew'||p.specialty!=='medic'||p.skillUsed||!q?.alive||p===q||!this.players.includes(q)||q.shieldUntil>this.time||!this.sees(p,q,2))return false;p.skillUsed=1;q.shieldUntil=this.time+20;this.notify('shield',{target:q.id});return true}
 distance(p,q){return Math.hypot(p.x-q.x,p.y-q.y)}
 clearGoal(p){p.goal=null;p.route=[];p.workUntil=0;p.moving=false}
 progress(){let done=0,total=0;for(const p of this.players)if(p.role==='crew'){for(let i=0;i<tasks.length;i++)if(p.assignment&(1<<i)){total++;if(p.mask&(1<<i))done++}}return {done,total}}
 taskList(p){return tasks.map((t,i)=>({...t,bit:1<<i})).filter(t=>(p.assignment&t.bit)&&!(p.mask&t.bit))}
 task(p,type){if(!this.exploring||p.role==='wolf'&&!p.alive)return false;const i=tasks.findIndex(t=>t.type===type),t=tasks[i],bit=1<<i;if(i<0||!(p.assignment&bit)||p.mask&bit||!this.sees(p,t,1.35))return false;p.mask|=bit;this.notify('task',{id:p.id,taskType:type});this.checkWin();return true}
 collectGhost(p,id){const n=GHOST_NODES.find(n=>n.id===id);if(!this.exploring||p.alive||!n||(p.ghostMask&n.bit)||!this.sees(p,n,1.35))return false;p.ghostMask|=n.bit;return true}
 killTarget(p){if(!this.exploring||!p.alive||p.role!=='wolf'||p.killAt>this.time)return null;return this.players.filter(q=>q.role==='crew'&&q.alive&&this.sees(p,q,1.35)).sort((a,b)=>this.distance(p,a)-this.distance(p,b))[0]||null}
 kill(p,q){if(!this.exploring||!p.alive||p.role!=='wolf'||p.killAt>this.time||!q?.alive||q.role!=='crew'||!this.sees(p,q,1.35))return false;
  if(q.shieldUntil>this.time){q.shieldUntil=0;p.killAt=this.time+(p.human?this.pace.kill:this.botKillWait);this.notify('blocked',{killer:p.id,victim:q.id});return true}
  const witnesses=this.players.filter(w=>w!==p&&w!==q&&w.alive&&w.role==='crew'&&this.sees(w,p)&&this.sees(w,q));
  for(const w of witnesses){if(w.human||this.random()<this.level.precision)w.evidence.set(p.id,{score:5,time:this.time,room:tile(q.x,q.y)?.name||'環廊'})}
  p.killsDone++;q.alive=false;q.ghost=true;this.clearGoal(q);p.killAt=this.time+(p.human?this.pace.kill:this.botKillWait);p.lastKill=this.time;
  const body={id:'body-'+q.id,name:q.name,color:q.color,x:q.x,y:q.y,cabin:tile(q.x,q.y)?.name||'星際環廊',reported:false,created:this.time};
  this.bodies.push(body);this.totalKills++;if(this.firstKillAt==null)this.firstKillAt=this.time;this.notify('kill',{killer:p.id,victim:q.id,body});this.checkWin();return true
 }
 reportable(p){if(!this.exploring||!p.alive)return null;return this.bodies.filter(b=>!b.reported&&this.sees(p,b,1.6)).sort((a,b)=>this.distance(p,a)-this.distance(p,b))[0]||null}
 report(p,b){if(!this.exploring||!p.alive||!b||!this.bodies.includes(b)||b.reported||!this.sees(p,b,1.6))return false;const started=this.meet(p,b);if(started)p.reportsDone++;return started}
 emergency(p,remote=false){if(!this.exploring||!p.alive||p.emergencyUsed||this.sabotage?.state==='active'||(remote?(!this.expert||p.role!=='crew'||p.specialty!=='comms'||this.eventType()==='comms'):!this.sees(p,{x:29,y:22.5},1.35)))return false;p.emergencyUsed=true;return this.meet(p,null)}
 meet(p,b){
  this.spaceEvent=null;this.phase='discussion';for(const body of this.bodies)body.reported=true;for(const q of this.players){q.moving=false;this.clearGoal(q)}
  this.meeting={id:'m'+this.time,reporter:p.name,victim:b?.name||null,cabin:b?.cabin||'中央大廳',started:this.time,stageEnd:this.time+this.pace.discuss,votes:new Map(),chat:[],chatOrder:this.bots.filter(q=>q.alive).sort((a,b)=>Number(!!this.suspect(b))-Number(!!this.suspect(a))),chatAt:this.time+.6,botAt:new Map(),outcome:null};
  this.meeting.chat.push({name:p.name,text:b?'我在 '+b.cabin+' 發現 '+b.name+' 失訊。':'我召集會議，希望確認大家的位置。'});
  this.notify('meeting');return true
 }
 speak(p,text){if(!p.alive||!['discussion','voting'].includes(this.phase)||!String(text).trim())return false;this.meeting.chat.push({sender_id:p.id,name:p.name,text:Array.from(String(text).trim()).slice(0,160).join('')});return true}
 suspect(p){return this.players.filter(q=>q!==p&&q.alive&&p.evidence.has(q.id)&&this.time-(p.evidence.get(q.id)?.time??-999)<180).sort((a,b)=>(p.evidence.get(b.id)?.score||0)-(p.evidence.get(a.id)?.score||0))[0]||null}
 botChat(p){const q=this.suspect(p);if(p.role==='crew'&&q)return this.speak(p,aiWitnessText(q.name));
  const lines=['剛剛在 '+p.lastRoom+' 附近移動。','我還沒有可靠的目擊資訊。','先確認通報地點，不要急著亂投。','我剛才主要在 '+p.lastRoom+' 附近處理設備。'];
  if(p.role==='wolf'&&this.random()<.38){const t=this.pick(this.players.filter(q=>q!==p&&q.alive&&q.role==='crew'));if(t)return this.speak(p,'我不太確定 '+t.name+' 的行動，大家有看到嗎？')}
  return this.speak(p,this.pick(lines))
 }
 vote(p,target){if(this.phase!=='voting'||!p.alive||this.meeting.votes.has(p.id)||target===p.id||target!=='skip'&&!this.players.some(q=>q.id===target&&q.alive))return false;this.meeting.votes.set(p.id,target);return true}
 botVote(p){const candidates=this.players.filter(q=>q.alive),claims=botPublicClaims(candidates,this.meeting.chat),target=botBallot(p,candidates,this.suspect(p),claims,this.level.precision,this.random);this.vote(p,target?.id||'skip')}
 resolveVotes(){
  const m=this.meeting;if(!m||this.phase!=='voting')return;const tally={};
  for(const [v,t] of m.votes){if(!this.players.find(p=>p.id===v)?.alive||t!=='skip'&&!this.players.find(p=>p.id===t)?.alive)continue;tally[t]=(tally[t]||0)+1}
  const vals=Object.entries(tally).sort((a,b)=>b[1]-a[1]);let outcome='abstain',ejected=null;
  if(vals.length){if(vals.length>1&&vals[0][1]===vals[1][1])outcome='tie';else if(vals[0][0]==='skip')outcome='skip';else{outcome='ejected';ejected=this.players.find(p=>p.id===vals[0][0]);if(ejected){ejected.alive=false;ejected.ghost=true;this.clearGoal(ejected)}}}
  m.outcome={outcome,ejectedId:ejected?.id||null,tally};this.lastResult=m.outcome;this.phase='result';m.stageEnd=this.time+PRACTICE_RESULT;this.notify('voteResult',{ejected:ejected?.id||null});this.checkWin()
 }
 tickMeeting(){
  const m=this.meeting;if(this.phase==='discussion'){
   if(m.chatOrder.length&&this.time>=m.chatAt){this.botChat(m.chatOrder.shift());m.chatAt=this.time+.95}
   if(this.time>=m.stageEnd){this.phase='voting';m.stageEnd=this.time+this.pace.vote;for(const b of this.bots.filter(p=>p.alive))m.botAt.set(b.id,this.time+1+this.random()*5);this.notify('voting')}
  }else if(this.phase==='voting'){
   for(const b of this.bots.filter(p=>p.alive&&!m.votes.has(p.id)))if(this.time>=m.botAt.get(b.id))this.botVote(b);
   if(this.time>=m.stageEnd||m.votes.size===this.players.filter(p=>p.alive).length&&this.time>=m.stageEnd-this.pace.vote+4)this.resolveVotes()
  }else if(this.phase==='result'&&this.time>=m.stageEnd){
   this.phase='explore';this.meeting=null;for(const p of this.players){this.clearGoal(p);p.thinkAt=this.time+this.random();if(p.role==='wolf'&&p.alive)p.killAt=Math.max(p.killAt,this.time+10)}this.nextRepairPlan=0;this.notify('resume')
  }
 }
 canSabotage(p){return this.exploring&&p.alive&&p.role==='wolf'&&this.sabotage?.state!=='active'&&this.time>=this.sabotageReady}
 sabotageStart(p,type){if(!this.canSabotage(p)||!Object.hasOwn(SABOTAGES,type))return false;this.spaceEvent=null;
  this.sabotage={type,state:'active',remaining:SABOTAGES[type].duration/1000,mask:0};this.nextRepairPlan=0;this.repairPlan.clear();this.notify('sabotage',{sabotageType:type});return true}
 repairNodes(){const s=this.sabotage;return s?.state==='active'?SABOTAGES[s.type].nodes.filter(n=>!(s.mask&n.bit)):[]}
 repairable(p){return this.exploring&&p.alive&&p.role==='crew'?this.repairNodes().filter(n=>this.sees(p,n,1.35)).sort((a,b)=>this.distance(p,a)-this.distance(p,b))[0]||null:null}
 repair(p,node){const s=this.sabotage;if(!this.exploring||p.role!=='crew'||!p.alive||s?.state!=='active'||!this.repairNodes().includes(node)||!this.sees(p,node,1.35))return false;s.mask|=node.bit;this.nextRepairPlan=0;this.notify('repair',{name:node.name});if(!this.repairNodes().length){s.state='repaired';s.resultAt=this.time;this.sabotageReady=this.time+35;this.nextSabTry=this.sabotageReady+this.level.sabotageDelay;this.notify('sabotageEnd',{state:'repaired'})}return true}
 checkWin(){if(this.winner)return;const w=this.players.filter(p=>p.alive&&p.role==='wolf').length,c=this.players.filter(p=>p.alive&&p.role==='crew').length,t=this.progress();if(this.sabotage?.state==='failed'&&this.sabotage.type!=='blackout')this.finish('wolf','critical');else if(w===0)this.finish('crew','wolves_out');else if(c===0)this.finish('wolf','crew_out');else if(t.total>0&&t.done===t.total)this.finish('crew','tasks');else if(w>=c)this.finish('wolf','parity')}
 finish(winner,reason){if(this.winner)return;this.winner=winner;this.reason=reason;this.phase='finished';for(const p of this.players)this.clearGoal(p);this.notify('finish')}
 planRepair(){
  const previous=this.repairPlan;this.repairPlan=new Map();if(!this.repairNodes().length)return;
  const available=this.bots.filter(p=>p.alive&&p.role==='crew');
  for(const node of this.repairNodes()){let p=available.find(p=>!this.repairPlan.has(p.id)&&previous.get(p.id)===node)||available.filter(p=>!this.repairPlan.has(p.id)).sort((a,b)=>this.distance(a,node)-this.distance(b,node))[0];if(p)this.repairPlan.set(p.id,node)}
  for(const b of available){if(b.goal?.kind==='repair'&&this.repairPlan.get(b.id)!==b.goal.node)this.clearGoal(b)}
 }
 goal(p,kind,target,detail={}){
  if(!isFree(target.x,target.y))return false;
  const path=findPath(p.x,p.y,target.x,target.y);
  if(!path.length&&(Math.floor(p.x)!==Math.floor(target.x)||Math.floor(p.y)!==Math.floor(target.y)))return false;
  p.goal={kind,x:target.x,y:target.y,...detail};p.route=[...path,[target.x,target.y]];p.workUntil=0;return true
 }
 chooseGoal(p){
  const node=this.repairPlan.get(p.id);if(p.alive&&p.role==='crew'&&node&&this.repairNodes().includes(node))return this.goal(p,'repair',node,{node});
  if(p.alive&&p.role==='crew'){const b=this.bodies.filter(b=>!b.reported&&this.sees(p,b)).sort((a,b)=>this.distance(p,a)-this.distance(p,b))[0];if(b)return this.goal(p,'report',b,{body:b})}
  if(p.alive&&p.role==='wolf'&&this.time>=p.killAt){
   const visible=this.players.filter(q=>q.alive&&q.role==='crew'&&this.sees(p,q));const score=q=>this.distance(p,q)+botProfile(p).risk*observedWolfRisk(p,q,visible,(a,b)=>this.sees(a,b))+(this.bots.some(t=>t!==p&&t.alive&&t.role==='wolf'&&this.sees(p,t)&&t.goal?.target===q.id)?3:0);const claimed=new Set(this.bots.filter(t=>t!==p&&t.alive&&t.role==='wolf'&&this.sees(p,t)&&t.goal?.kind==='chase').map(t=>t.goal.target));const mark=this.quickSignals?this.players.filter(t=>t.alive&&t.role==='wolf'&&t.signalKind==='focus'&&t.signalAt>this.time*1000-SIGNAL_MS).sort((a,b)=>b.signalAt-a.signalAt)[0]:null;visible.sort((a,b)=>score(a)-score(b)+(a.id===mark?.signalTarget?-5:0)+(b.id===mark?.signalTarget?5:0));const spread=spreadTargets(visible,claimed);visible.splice(0,visible.length,...spread);
   if(visible.length&&(this.difficulty!=='hard'||observedWolfRisk(p,visible[0],visible,(a,b)=>this.sees(a,b))<2)&&this.random()<.83){if(this.quickSignals&&!mark&&this.difficulty!=='easy'&&this.players.filter(t=>t.alive&&t.role==='wolf').length>1&&p.signalAt<=this.time*1000-12000)this.sendSignal(p,'focus',visible[0]);return this.goal(p,'chase',visible[0],{target:visible[0].id})}
  }
  const assigned=this.taskList(p),chosen=botTaskChoice(p,assigned,this.players.filter(q=>q.alive&&this.sees(p,q)));if(chosen&&(p.role==='crew'||p.alive))return this.goal(p,'task',chosen,{task:chosen.type});
  const r=this.pick(rooms),x=r.x+r.w/2,y=r.y+r.h/2;return this.goal(p,'wander',{x,y})
 }
 walk(p,dt){
  const point=p.route[0];p.moving=false;if(!point)return;
  const [x,y]=point,dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
  if(d<.08){p.route.shift();return}
  const step=Math.min(d,this.speed(p,this.level.speed)*dt),oldX=p.x,oldY=p.y;move(p,dx/d*step,dy/d*step);p.moving=Math.hypot(p.x-oldX,p.y-oldY)>.001;
  if(Math.abs(dx-dy)>.015)p.face=dx-dy>0?1:-1;if(!p.moving&&dt>.001)this.clearGoal(p)
 }
 botTick(p,dt){
  if(!p.alive&&p.role==='wolf')return;
  p.lastRoom=tile(p.x,p.y)?.name||'星際環廊';
  if(p.alive&&p.role==='crew'){const b=this.reportable(p);if(b&&this.report(p,b))return;if(p.specialty==='comms'&&!p.emergencyUsed&&this.suspect(p)&&this.sees(p,this.suspect(p))&&this.emergency(p,true))return}
  const visibleCrew=p.alive&&p.role==='wolf'&&this.time>=p.killAt?this.players.filter(q=>q.alive&&q.role==='crew'):[];
  const target=chooseWolfStrike(p,visibleCrew,(a,b)=>this.sees(a,b),(a,b)=>this.sees(a,b),(a,b)=>this.sees(a,b,1.35));
  if(target){const witnesses=observedWolfRisk(p,target,visibleCrew,(a,b)=>this.sees(a,b));
   if(witnesses===0||this.difficulty==='easy'&&this.random()<dt*.45||this.difficulty==='normal'&&this.random()<dt*.18||this.difficulty==='hard'&&this.random()<dt*.07){const before=p.killsDone;this.kill(p,target);this.clearGoal(p);if(p.killsDone>before&&this.exploring){const exit=botDisengage(p,target,this.players.filter(q=>q.alive&&this.sees(p,q)),(a,b)=>this.sees(a,b,5.2));if(exit)this.goal(p,'evade',exit,{until:this.time+5})}return}}
  // Reassess a visible isolated target while walking to a fake task, not while performing it.
  if(p.alive&&p.role==='wolf'&&p.killAt<=this.time&&this.time>=p.nextChase&&['task','wander'].includes(p.goal?.kind)&&!p.workUntil){
   p.nextChase=this.time+this.level.think;
   const options=visibleCrew.filter(q=>this.sees(p,q,Math.min(this.radius(p),4.6))&&observedWolfRisk(p,q,visibleCrew,(a,b)=>this.sees(a,b))===0).sort((a,b)=>this.distance(p,a)-this.distance(p,b));
   const claimed=new Set(this.bots.filter(t=>t!==p&&t.alive&&t.role==='wolf'&&this.sees(p,t)&&t.goal?.kind==='chase').map(t=>t.goal.target));const nearby=spreadTargets(options,claimed)[0];if(nearby&&this.random()<this.level.precision)this.goal(p,'chase',nearby,{target:nearby.id});
  }
  const repair=this.repairPlan.get(p.id);
  if(p.alive&&p.role==='crew'&&!repair&&this.difficulty!=='easy'&&p.goal?.kind!=='report'){const suspect=this.suspect(p);if(suspect&&this.sees(p,suspect,Math.min(this.radius(p),4.8))){const opts=Array.from({length:8},(_,i)=>({x:p.x+3*Math.cos(i*Math.PI/4),y:p.y+3*Math.sin(i*Math.PI/4)})).filter(t=>isFree(t.x,t.y)&&this.sees(p,t,3.2)&&this.distance(t,suspect)>this.distance(p,suspect)+.8).sort((a,b)=>this.distance(b,suspect)-this.distance(a,suspect));if(opts.length&&(p.goal?.kind!=='retreat'||p.route.length===0)){this.goal(p,'retreat',opts[0]);this.boost(p)}}}
  if(repair&&p.goal?.kind!=='repair'&&p.alive&&p.role==='crew'){this.clearGoal(p);p.thinkAt=this.time}
  if(p.goal?.kind==='repair'&&!this.repairNodes().includes(p.goal.node))this.clearGoal(p);
  if(p.goal?.kind==='report'&&p.goal.body.reported)this.clearGoal(p);
  if(p.goal?.kind==='evade'&&this.time>=p.goal.until)this.clearGoal(p);
  if(p.goal?.kind==='chase'&&this.time>=p.nextChase){p.nextChase=this.time+this.level.think;const q=this.players.find(q=>q.id===p.goal.target);if(!q?.alive||!this.sees(p,q)||this.difficulty==='hard'&&observedWolfRisk(p,q,visibleCrew,(a,b)=>this.sees(a,b))>=2)this.clearGoal(p);else if(this.distance(p,q)>1.3)this.goal(p,'chase',q,{target:q.id})}
  if(!p.goal&&this.time>=p.thinkAt){p.thinkAt=this.time+this.level.think;this.chooseGoal(p)}
  if(!p.goal){p.moving=false;return}
  const g=p.goal;if(p.alive&&g.kind==='chase'&&this.difficulty!=='easy'&&this.distance(p,g)>2)this.boost(p);if(p.alive&&p.role==='crew'&&p.specialty==='engineer'&&p.skillUsed<2){const h=hatches.find(h=>this.sees(p,h,1.35)&&this.distance(h.dest,g)+4<this.distance(p,g));if(h&&this.hatch(p,h)){this.clearGoal(p);return}}if(p.route.length){this.walk(p,dt);return}
  p.moving=false;
  if(g.kind==='task'||g.kind==='repair'){
   if(!p.workUntil)p.workUntil=this.time+(g.kind==='task'?this.level.work+this.random()*1.4:this.level.repair);
   if(this.time>=p.workUntil){if(g.kind==='task')this.task(p,g.task);else this.repair(p,g.node);this.clearGoal(p);p.thinkAt=this.time+.5}
  }else if(g.kind==='report'){this.report(p,g.body);this.clearGoal(p)}
  else if(g.kind==='chase'){if(this.time>=p.nextChase)this.clearGoal(p)}
  else{this.clearGoal(p);p.thinkAt=this.time+1+this.random()*2}
 }
 tick(dt){
  if(!Number.isFinite(dt)||dt<=0||this.phase==='reveal'||this.phase==='finished')return;
  this.time+=dt;
  if(this.activeMeeting){this.tickMeeting();return}
  if(!this.exploring)return;
  if(this.sabotage?.state==='active'){this.sabotage.remaining=Math.max(0,this.sabotage.remaining-dt);if(this.sabotage.remaining<=0){this.sabotage.state='failed';this.sabotage.resultAt=this.time;this.sabotageReady=this.time+35;this.nextSabTry=this.sabotageReady+this.level.sabotageDelay;this.notify('sabotageEnd',{state:'failed'});this.checkWin();if(!this.exploring)return}}
  if(this.time>=this.nextSabTry&&this.time>=this.sabotageReady&&this.sabotage?.state!=='active'){const wolves=this.bots.filter(p=>p.alive&&p.role==='wolf');if(wolves.length){const w=this.pick(wolves),visible=this.players.filter(q=>q.alive&&q.role==='crew'&&this.sees(w,q));this.sabotageStart(w,visible.length>=2&&this.random()<.65?'blackout':this.pick(Object.keys(SABOTAGES)));this.nextSabTry=this.time+100}else this.nextSabTry=this.time+5}
  if(this.eventsEnabled&&this.time>=this.eventNext&&this.sabotage?.state!=='active'){const type=this.pick(Object.keys(SPACE_EVENTS)),until=this.time+SPACE_EVENTS[type].duration/1000;this.spaceEvent={type,until};this.eventNext=until+65+this.random()*25;this.notify('spaceEvent',{eventType:type})}
  if(this.expert&&this.time>=15)for(const p of this.bots.filter(p=>p.specialty==='scout'&&!p.skillUsed))this.scout(p);
  if(this.advanced&&this.time>=15)for(const p of this.bots.filter(p=>p.alive&&p.specialty==='medic'&&!p.skillUsed)){const t=this.players.find(t=>t!==p&&t.alive&&t.shieldUntil<=this.time&&this.sees(p,t,2));if(t)this.shield(p,t)}
  if(this.time>=this.nextRepairPlan){this.nextRepairPlan=this.time+2;this.planRepair()}
  for(const p of this.bots){this.botTick(p,dt);if(!this.exploring)break}
  this.checkWin()
 }
}

// The adapter reuses the ship canvas and familiar multiplayer controls, without a room session.
(() => {
 const base=globalThis.SpaceNet,$=id=>document.getElementById(id),esc=practiceEscape;
 let match=null,config={count:8,difficulty:'normal',faction:'random',advanced:false,events:false,mobility:false,expert:false,quickSignals:true,tempo:'classic'},savedHandlers=[],selectedVote=null,meetingKey='',chatKey='',lastTaskMask=-1,lastHUD=-99,monitorOpen=false,repairOpen=null,monitorKey='',emergencyKey='',exitArmed=false;
 const terminal={x:29,y:22.5,type:'meeting',name:'會議終端'};
 const overlayIds=['roleOverlay','meetingOverlay','resultOverlay'];
 const hooked=[['roleContinue','onclick'],['voteSkip','onclick'],['voteConfirm','onclick'],['chatForm','onsubmit'],['resultReturn','onclick'],['resultLeave','onclick'],['sabotageButton','onclick'],['emergencyCall','onclick'],['monitorButton','onclick'],['skillButton','onclick']];
 function clearInputs(){cancelPlayerInput();near=null;$('interact').disabled=true}
 function setCamera(){const [x,y]=iso(player.x,player.y);camera={x,y:y-25};visibilityPoly=[];clearInputs()}
 function syncSelf(){
  if(!match)return;const me=match.me;player.ghost=!me.alive;player.wolf=me.role==='wolf';
  if(taskAssignment!==me.assignment||lastTaskMask!==me.mask){taskAssignment=me.assignment;lastTaskMask=me.mask;tasks.forEach((t,i)=>t.done=!!(me.mask&(1<<i)));updateHUD()}
 }
 function exploring(){return !!match?.exploring}
 function canTask(){return exploring()&&(match.me.role==='crew'||match.me.alive)}
 function canHatch(){return !!match?.canHatch(match.me)}
 function canEmergency(){return exploring()&&match.me.alive&&!match.me.emergencyUsed&&match.sabotage?.state!=='active'}
 function canMonitor(){return exploring()&&match.me.alive&&match.eventType()!=='comms'&&!(match.sabotage?.state==='active'&&match.sabotage.type==='blackout')}
 function monitorNear(){return canMonitor()&&match.sees(match.me,MONITOR_TERMINAL,1.35)?MONITOR_TERMINAL:null}
 function terminalNear(){return canEmergency()&&match.sees(match.me,terminal,1.35)?terminal:null}
 function showConfig(){
  if(base.active()||!base.canMove()){toast('請先離開多人房間');return}
  show('單人 AI 對局','<div class="practiceSetup"><p>與電腦船員及狼人展開完整對局。練習在本機執行，不會影響多人房間。</p><label>總人數（含你）<select id="aiCount">'+Array.from({length:12},(_,i)=>'<option value="'+(i+4)+'">'+(i+4)+' 人 · '+(i+3)+' 電腦</option>').join('')+'</select></label><label>電腦難度<select id="aiDifficulty"><option value="easy">簡單 · 慢速、反應較慢</option><option value="normal">普通 · 均衡</option><option value="hard">困難 · 快速、較準確目擊</option></select></label><label>你的陣營<select id="aiFaction"><option value="random">隨機身分</option><option value="crew">船員</option><option value="wolf">狼人</option></select></label><label>特殊職業<select id="aiAdvanced"><option value="0">經典</option><option value="1">基礎 · 至少 6 人</option><option value="2">擴充 · 至少 8 人</option></select></label><label>隨機事件<select id="aiEvents"><option value="0">關閉</option><option value="1">開啟</option></select></label><label>短距離衝刺<select id="aiMobility"><option value="0">關閉</option><option value="1">開啟 · 全員</option></select></label><label>快捷訊號<select id="aiSignals"><option value="1">開啟</option><option value="0">關閉</option></select></label><label>對局節奏<select id="aiTempo"><option value="classic">經典 · 原有速度</option><option value="scaled">依人數調整 · 建議平衡設定</option><option value="explore">探索友善 · 較少狼人</option><option value="trial">實戰試驗 · 可選平衡測試</option></select></label><div class="practiceDetails"><span id="aiTempoInfo">會議：討論 12 秒、投票 18 秒。</span> 全員投完可提早結算。淘汰後可自由收集私人星光，不影響勝負。</div><button id="aiStart" class="netPrimary">開始 AI 對局</button></div>');
  $('aiCount').value=String(config.count);$('aiDifficulty').value=config.difficulty;$('aiFaction').value=config.faction;$('aiAdvanced').value=String(config.expert?2:+config.advanced);$('aiEvents').value=String(+config.events);$('aiMobility').value=String(+config.mobility);$('aiSignals').value=String(+config.quickSignals);$('aiTempo').value=config.tempo;const updateTempo=()=>{const t=$('aiTempo').value==='trial'?trialTempo(Number($('aiCount').value)):$('aiTempo').value==='explore'?explorationTempo(Number($('aiCount').value)):$('aiTempo').value==='scaled'?recommendedTempo(Number($('aiCount').value),true):{wolves:0,discuss:12,vote:18,kill:25};$('aiTempoInfo').textContent='討論 '+t.discuss+' 秒 · 投票 '+t.vote+' 秒 · 玩家暗殺 '+t.kill+' 秒'+(t.wolves?' · '+t.wolves+' 狼':'')+(t.wolves===4?'，開場保護 30 秒':'')+'。'};$('aiCount').onchange=updateTempo;$('aiTempo').onchange=updateTempo;updateTempo();
  $('aiStart').onclick=()=>{config={count:Number($('aiCount').value),tempo:['scaled','explore','trial'].includes($('aiTempo').value)?$('aiTempo').value:'classic',difficulty:$('aiDifficulty').value,faction:$('aiFaction').value,advanced:$('aiAdvanced').value!=='0',expert:$('aiAdvanced').value==='2',quickSignals:$('aiSignals').value==='1',events:$('aiEvents').value==='1',mobility:$('aiMobility').value==='1'};if(config.advanced&&config.count<(config.expert?8:6)){toast('特殊職業人數不足（基礎 6 人，擴充 8 人）');return}start(config)};
 }
 function start(options){
  if(base.active())return;closeModal();match=new PracticeMatch(options);lastTaskMask=-1;lastHUD=-99;monitorOpen=false;repairOpen=null;selectedVote=null;meetingKey='';chatKey='';monitorKey='';emergencyKey='';signalEffects=[];
  Object.assign(player,match.me);restoreSoloLook();const other=match.bots.find(b=>b.color===player.color);if(other)other.color=PRACTICE_COLORS[0];match.players[0]=player;match.me=player;syncSelf();setCamera();drawPortrait();
  savedHandlers=hooked.map(([id,prop])=>[id,prop,$(id)[prop]]);
  $('netButton').hidden=true;$('practiceButton').textContent='離開 AI';$('game').classList.add('practiceMode');
  $('networkStatus').textContent='AI 練習 · '+match.count+' 人 · '+match.level.label;
  $('playerName').textContent=player.name;visionEnabled=true;$('visionToggle').disabled=true;$('visionToggle').textContent='◉ 船員視野';$('visionToggle').setAttribute('aria-pressed','true');
  $('roleCard').classList.toggle('wolf',player.wolf);$('roleEmblem').textContent=player.wolf?'✴':'✦';$('roleFaction').textContent='單人練習 · 你的秘密身分';$('revealTitle').textContent=player.wolf?'潛伏狼人':SPECIALTIES[player.specialty].name;
  $('revealInstructions').textContent=player.wolf?'完成偽裝任務、利用破壞和暗殺取得優勢。電腦船員會巡視、修復與投票。':'完成任務、修復危機，留意周圍船員的行為。電腦也會執行任務、通報及投票。'+SPECIALTIES[player.specialty].info;
  $('revealAllies').textContent=player.wolf?('狼人隊友：'+(match.bots.filter(p=>p.role==='wolf').map(p=>p.name).join('、')||'你是唯一的狼人')):'保持身分秘密，留意視野範圍。';
  $('roleOverlay').hidden=false;$('meetingOverlay').hidden=true;$('resultOverlay').hidden=true;$('aiMeetingExit').hidden=false;$('roleContinue').onclick=()=>{if(match?.phase==='reveal'){match.start();$('roleOverlay').hidden=true;clearInputs();lastHUD=-99;hud(true);beep(550)}};
  $('sabotageButton').onclick=openSabotage;$('emergencyCall').onclick=openEmergency;$('monitorButton').onclick=openMonitor;
  $('voteSkip').onclick=()=>{if(match?.phase==='voting'&&match.me.alive&&!match.meeting.votes.has(match.me.id)){selectedVote='skip';renderMeeting()}};
  $('voteConfirm').onclick=()=>{if(selectedVote&&match?.vote(match.me,selectedVote)){selectedVote=null;renderMeeting();beep(520)}};
  $('chatForm').onsubmit=e=>{e?.preventDefault();const input=$('chatInput');if(match?.speak(match.me,input.value)){input.value='';renderMeeting()}};
  $('resultReturn').textContent='再玩一局';$('resultReturn').onclick=()=>{exit();showConfig()};$('resultLeave').textContent='返回探索';$('resultLeave').onclick=exit;
  hud(true)
 }
 function exit(){
  if(!match)return;closeModal();match=null;$('quickSignalButton').hidden=true;renderQuickSignals([],0);$('boostButton').hidden=true;$('boostButton').classList.remove('boostActive');$('skillPanel').hidden=true;$('spaceEventPanel').hidden=true;$('shieldStatus').hidden=true;savedHandlers.forEach(([id,p,v])=>{$(id)[p]=v});savedHandlers=[];
  for(const id of overlayIds)$(id).hidden=true;$('aiMeetingExit').hidden=true;$('netButton').hidden=false;$('practiceButton').textContent='單人 AI';$('game').classList.remove('practiceMode','wolfRole','ghostRole','emergencyActive','blackout');
  for(const id of ['teamProgress','emergencyPanel','wolfActions','killButton','sabotageButton','emergencyCall','monitorButton'])$(id).hidden=true;
  $('killButton').disabled=true;$('visionToggle').disabled=false;visionEnabled=true;$('visionToggle').textContent='◉ 船員視野';$('networkStatus').textContent='星際探索號 · 單人探索';$('missionTitle').innerHTML='<span class="light"></span> 船員任務';$('roleTag').textContent='✦ 船員';
  $('resultReturn').textContent='返回等待室';$('resultLeave').textContent='離開房間';player.name='星星船員';restoreSoloLook();player.ghost=false;player.wolf=false;player.alive=true;$('playerName').textContent=player.name;drawPortrait();signalEffects=[];reset();toast('已返回單人探索')
 }
 function requestExit(){if(!match)return;if(match.winner){exit();return}show('結束 AI 練習？','<p>本局不會保存，離開後可重新選擇人數及難度。</p><button id="aiExit" class="netDanger">結束本局</button>');$('aiExit').onclick=exit}
 function openEmergency(remote=false){
  remote=remote===true;if(!canEmergency())return;if(remote&&(match.me.specialty!=='comms'||match.eventType()==='comms')){toast('目前無法遠端召集');return}if(!remote&&!terminalNear()){setRoute(terminal.x,terminal.y);return}
  show(remote?'遠端召集會議':'召集緊急會議','<p>本局只能主動召集一次。確認後所有 AI 將暫停行動。</p><button id="confirmMeeting" class="netPrimary">確認召集</button>');
  $('confirmMeeting').onclick=()=>{if(match.emergency(match.me,remote)){closeModal();handleEvents();hud(true)}}
 }
 function openSabotage(){
  if(!match?.canSabotage(match.me))return;
  show('破壞系統','<p>同時只能發動一場危機。</p><div class="sabotageChoices">'+Object.entries(SABOTAGES).map(([id,c])=>'<button id="sab-'+id+'" class="sabotageChoice"><span>'+c.icon+'</span><div><strong>'+c.name+' · '+c.duration/1000+' 秒</strong><small>'+c.description+'<br>維修：'+c.nodes.map(n=>n.room).join('、')+'</small></div></button>').join('')+'</div>');
  for(const id of Object.keys(SABOTAGES))$('sab-'+id).onclick=()=>{if(match.sabotageStart(match.me,id)){closeModal();handleEvents();hud(true)}}
 }
 function openRepair(n){
  if(!match?.repairable(match.me)||!match.repairNodes().includes(n)||!match.sees(match.me,n,1.35))return;
  const sab=match.sabotage,order=n.id==='breaker'?[2,1,3]:n.id==='pump'?[3,2,1]:n.id==='core'?[1,3,2]:[2,3,1];let step=0;
  show(n.name,'<p>按順序接通安全模組：'+order.join(' → ')+'。</p><div class="taskGrid">'+[1,2,3].map(i=>'<button id="repairKey'+i+'" class="taskBtn">'+i+'</button>').join('')+'</div><p id="repairFeedback">已接通 0 / 3</p><button id="repairConfirm" class="netPrimary" disabled>確認修復</button>');repairOpen={sab,node:n};
  for(const i of [1,2,3])$('repairKey'+i).onclick=()=>{if(step===3)return;if(i===order[step]){step++;$('repairKey'+i).classList.add('lit');beep(480+step*70)}else{step=0;for(const j of [1,2,3])$('repairKey'+j).classList.remove('lit');beep(180)}$('repairFeedback').textContent='已接通 '+step+' / 3';$('repairConfirm').disabled=step!==3};
  $('repairConfirm').onclick=()=>{if(step===3&&match.sabotage===sab&&match.repair(match.me,n)){closeModal();handleEvents();hud(true)}else toast('維修狀態已改變')}
 }
 function openMonitor(){
  if(!canMonitor())return;if(!monitorNear()){setRoute(MONITOR_TERMINAL.x,MONITOR_TERMINAL.y);return}
  show('艙室監視終端','<p>四個固定感測區域，只顯示範圍內存活的訊號。</p><div id="monitorFeed" class="monitorFeed"></div><div id="monitorStatus" class="monitorStatus"></div>');monitorOpen=true;monitorKey='';renderMonitor()
 }
 function renderMonitor(){if(match?.eventType()==='comms'){if(monitorOpen)$('monitorFeed').innerHTML='<div class="monitorOffline">◎ 通訊干擾 · 訊號暫停</div>';monitorKey='';return}
  if(!monitorOpen||$('modal').hidden)return;
  if(!monitorNear()){$('monitorFeed').innerHTML='<div class="monitorOffline">◎ 訊號暫停</div>';$('monitorStatus').textContent='須在監控室且電力正常';monitorKey='';return}
  const zones=MONITOR_ZONES.map(z=>({name:z.name,signals:match.players.filter(p=>p.alive&&lineVisible(z.x,z.y,p.x,p.y,null,MONITOR_RADIUS)).map(p=>({name:p.name,color:p.color,u:Math.round((p.x-z.x)/MONITOR_RADIUS*100),v:Math.round((p.y-z.y)/MONITOR_RADIUS*100)}))})),key=JSON.stringify(zones);if(key===monitorKey)return;monitorKey=key;
  $('monitorFeed').innerHTML=zones.map(z=>'<section class="monitorZone"><div class="monitorHeader"><strong>'+esc(z.name)+'</strong><span>'+z.signals.length+' 訊號</span></div><div class="monitorRadar">'+z.signals.map(p=>'<i class="monitorDot" style="left:'+Math.max(5,Math.min(95,50+p.u*.45))+'%;top:'+Math.max(5,Math.min(95,50+p.v*.45))+'%;background:'+esc(p.color)+'" title="'+esc(p.name)+'"></i>').join('')+'<div class="monitorCross">+</div></div><div class="monitorNames">'+(z.signals.length?z.signals.map(p=>'<span><i style="background:'+esc(p.color)+'"></i>'+esc(p.name)+'</span>').join(''):'未偵測到訊號')+'</div></section>').join('');$('monitorStatus').textContent='AI 練習 · 即時感測';
 }
 function renderMeeting(){
  if(!match?.activeMeeting)return;const m=match.meeting,stage=match.phase,me=match.me,open=stage==='voting'&&me.alive&&!m.votes.has(me.id),left=Math.max(0,m.stageEnd-match.time);
  $('meetingStage').textContent=stage==='discussion'?'緊急討論':stage==='voting'?'秘密投票':'投票結果';$('meetingVictim').textContent=m.victim?m.victim+' 的訊號中斷':'緊急會議已召集';$('meetingDetails').textContent='召集者：'+m.reporter+'　/　艙室：'+m.cabin;
  $('meetingTime').textContent=Math.ceil(left);$('meetingBar').style.width=Math.min(100,left/(stage==='discussion'?match.pace.discuss:stage==='voting'?match.pace.vote:PRACTICE_RESULT)*100)+'%';
  $('votedCount').textContent=m.votes.size+' / '+match.players.filter(p=>p.alive).length+' 已投票';
  $('voteSkip').disabled=!open;$('voteSkip').classList.toggle('selected',selectedVote==='skip');$('voteConfirm').disabled=!open||!selectedVote;$('voteConfirm').textContent=m.votes.has(me.id)?'已投票':'確認投票';$('chatInput').disabled=!me.alive||stage==='result';$('chatSend').disabled=!me.alive||stage==='result';
  $('ballotNote').textContent=stage==='discussion'?'討論結束後開放投票。':stage==='result'?'結果已鎖定，稍後恢復探索。':!me.alive?'幽靈只能旁觀。':m.votes.has(me.id)?'你的選票已鎖定。':'選擇候選人或棄權，再確認投票。';
  $('chatNote').textContent='電腦依移動與目擊資訊產生規則式對話。';
  const key=JSON.stringify([stage,match.players.map(p=>[p.id,p.alive]),Array.from(m.votes),selectedVote,m.outcome]);if(key!==meetingKey){meetingKey=key;
   $('meetingRoster').innerHTML=match.players.map(p=>'<button id="practiceVote-'+p.id+'" class="ballotPlayer '+(!p.alive?'dead ':'')+(selectedVote===p.id||m.votes.get(me.id)===p.id?'selected':'')+'" '+(!open||!p.alive||p===me?'disabled':'')+'><span class="ballotAvatar" style="background:'+p.color+'">'+OUTFITS[validOutfit(p.outfit)].icon+'</span><span class="ballotName">'+esc(p.name)+(p.human?'（你）':' · AI')+'<small>'+(!p.alive?'已淘汰':m.votes.has(p.id)?'已投票':'存活')+'</small></span>'+(m.outcome?'<b class="voteTotal">'+(m.outcome.tally[p.id]||0)+' 票</b>':'')+'</button>').join('');
   for(const p of match.players)$('practiceVote-'+p.id).onclick=()=>{if(open&&p.alive&&p!==me){selectedVote=p.id;renderMeeting()}};
   const r=m.outcome;$('meetingOutcome').hidden=!r;if(r)$('meetingOutcome').textContent=(r.outcome==='ejected'?(match.players.find(p=>p.id===r.ejectedId)?.name||'玩家')+' 被淘汰':r.outcome==='tie'?'平票 · 無人淘汰':r.outcome==='skip'?'棄權最多 · 無人淘汰':'無有效票 · 無人淘汰')+'　/　棄權 '+(r.tally.skip||0)+' 票';
  }
  const ck=JSON.stringify(m.chat);if(ck!==chatKey){chatKey=ck;const log=$('meetingChat');log.innerHTML=m.chat.map(c=>'<div class="chatMessage '+(c.name===me.name?'own':'')+'"><strong>'+esc(c.name)+'</strong><span>'+esc(c.text)+'</span></div>').join('');log.scrollTop=log.scrollHeight}
 }
 function showMeeting(){exitArmed=false;$('aiMeetingExit').textContent='離開 AI';closeModal();clearInputs();selectedVote=null;meetingKey='';chatKey='';$('chatInput').value='';$('roleOverlay').hidden=true;$('meetingOverlay').hidden=false;renderMeeting();flashImpact('meeting');cue('meeting')}
 function showResult(){
  $('resultReportBox').value='';$('resultReportBox').hidden=true;$('resultReportStatus').textContent='';
  closeModal();clearInputs();$('roleOverlay').hidden=true;$('meetingOverlay').hidden=true;$('resultOverlay').hidden=false;const r=match,won=r.me.role===r.winner;
  $('resultCard').classList.toggle('wolfVictory',r.winner==='wolf');$('resultEmblem').textContent=r.winner==='wolf'?'✴':'✦';$('resultTitle').textContent=r.winner==='wolf'?'狼人獲勝':'船員獲勝';$('resultSubtitle').textContent=won?'你的陣營獲得勝利':'你的陣營敗北';$('resultReason').textContent=({critical:'關鍵艙室危機未解除',wolves_out:'所有狼人已被淘汰',crew_out:'所有船員已失去訊號',tasks:'全艦船員任務完成',parity:'狼人數已達存活船員數'})[r.reason];
  resultMetrics(r.players,r.progress());setResultReport(resultReport('AI',r.players,r.progress(),r.winner,$('resultReason').textContent,{settings:r.pace,tempo:r.tempo,difficulty:r.difficulty,balance:{durationSeconds:Math.round(r.time),kills:r.totalKills,firstKillSeconds:r.firstKillAt==null?null:Math.round(r.firstKillAt)},features:[r.advanced?'特殊職業':null,r.expert?'擴充職業':null,r.eventsEnabled?'隨機事件':null,r.mobility?'衝刺':null,r.quickSignals?'快捷訊號':null].filter(Boolean)}),r.recordId);personalResult(r.recordId,'AI',r.me.role,won,{tasks:tasks.reduce((n,_,i)=>n+!!(r.me.mask&r.me.assignment&(1<<i)),0),kills:r.me.killsDone,reports:r.me.reportsDone,ghosts:ghostCount(r.me.ghostMask)});$('resultRoster').innerHTML=r.players.map(p=>'<div class="resultPlayer"><span class="ballotAvatar" style="background:'+p.color+'">'+OUTFITS[validOutfit(p.outfit)].icon+'</span><span class="ballotName">'+esc(p.name)+(p.human?'（你）':' · AI')+'<small>'+(p.alive?'存活':'已淘汰')+'</small></span><span class="faction '+(p.role==='wolf'?'wolf':'')+'">'+(p.role==='wolf'?'狼人':SPECIALTIES[p.specialty]?.name||'船員')+'</span></div>').join('');
  $('resultReturn').hidden=false;$('resultReturn').disabled=false;$('resultLeave').disabled=false;$('resultWaiting').textContent='AI 練習 · 本局為本機對局';flashImpact(won?'win':'lose');cue(won?'win':'lose')
 }
 function handleEvents(){
  if(!match)return;for(const event of match.drain()){
   if(event.type==='blocked'&&(event.victim===match.me.id||event.killer===match.me.id)){toast('醫療護盾抵擋了一次暗殺');cue('repair')}
   if(event.type==='spaceEvent')toast(SPACE_EVENTS[event.eventType].name+' · '+SPACE_EVENTS[event.eventType].info);
   if(event.type==='kill'){if(visible(event.body))signalBurst(event.body.x,event.body.y);if(event.victim===match.me.id){closeModal();clearInputs();toast('你已失去訊號，成為幽靈');flashImpact('lost');cue('lost')}}
   if(event.type==='meeting')showMeeting();
   if(event.type==='resume'){$('meetingOverlay').hidden=true;clearInputs();toast('會議結束 · 恢復探索')}
   if(event.type==='voteResult'&&event.ejected===match.me.id){clearInputs();toast('你已被淘汰，成為幽靈')}
   if(event.type==='sabotage'){toast('全艦警報：'+SABOTAGES[event.sabotageType].name);alarmEffect(event.sabotageType)}
   if(event.type==='sabotageEnd'){toast(event.state==='repaired'?'緊急危機已解除':'警報逾時');cue(event.state==='repaired'?'repair':'lose')}
   if(event.type==='finish')showResult();
  }
  if(repairOpen&&(match.sabotage!==repairOpen.sab||!match.repairNodes().includes(repairOpen.node))){if(!$('modal').hidden)closeModal();repairOpen=null}
  syncSelf()
 }
 function hud(force=false){
  if(!match)return;if(!force&&clock-lastHUD<.12)return;lastHUD=clock;syncSelf();
  const me=match.me,wolf=me.role==='wolf',ghost=!me.alive,p=match.progress(),target=match.killTarget(me),cd=Math.max(0,Math.ceil(me.killAt-match.time)),sab=match.sabotage;
  $('game').classList.toggle('wolfRole',wolf);$('game').classList.toggle('ghostRole',ghost);$('game').classList.toggle('emergencyActive',sab?.state==='active');$('game').classList.toggle('blackout',match.radius(me)<SIGHT);
  $('missionTitle').innerHTML='<span class="light"></span> '+(ghost?'幽靈探索':wolf?'偽裝任務':'船員任務');$('roleTag').textContent=ghost?'✧ 幽靈':wolf?'✴ 狼人':'✦ '+SPECIALTIES[me.specialty].name;
  const event=match.eventType(),special=me.alive&&!match.winner&&me.specialty!=='none'&&Object.hasOwn(SPECIALTIES,me.specialty);
  $('spaceEventPanel').hidden=!event;if(event){$('spaceEventTitle').textContent='✧ '+SPACE_EVENTS[event].name+' · '+Math.ceil(match.spaceEvent.until-match.time)+' 秒';$('spaceEventInfo').textContent=SPACE_EVENTS[event].info}
  const sb=$('skillButton');$('skillPanel').hidden=!special;sb.hidden=!special||me.specialty==='engineer';
  if(special){$('skillTitle').textContent=SPECIALTIES[me.specialty].name;
   if(me.specialty==='engineer')$('skillInfo').textContent='維修通道剩餘 '+Math.max(0,2-me.skillUsed)+' / 2 次';
   else if(me.specialty==='scout'){const left=Math.max(0,Math.ceil(me.scoutUntil-match.time));$('skillInfo').textContent=left?'偵察中 · '+left+' 秒':me.skillUsed?'本局偵察已使用':'12 秒擴大視野 · 每局一次';sb.textContent='開啟偵察';sb.disabled=!match.canScout(me);sb.onclick=()=>{if(match.scout(me)){toast('偵察已啟動 · 12 秒');hud(true)}}}
   else if(me.specialty==='comms'){$('skillInfo').textContent=me.emergencyUsed?'本局會議已使用':'可遠端召集 · 共用一次會議';sb.textContent='遠端召集';sb.disabled=!canEmergency()||match.eventType()==='comms';sb.onclick=()=>openEmergency(true)}
   else{$('skillInfo').textContent=me.skillUsed?'本局護盾已使用':'可保護一位附近玩家 · 20 秒';sb.textContent='啟動護盾';sb.disabled=!!me.skillUsed||!exploring();sb.onclick=()=>{if(!exploring()||me.skillUsed)return;const targets=match.bots.filter(t=>t.alive&&match.sees(me,t,2));if(!targets.length){toast('附近沒有可保護的玩家');return}show('選擇護盾對象','<p>護盾只能提供給附近另一位玩家，無法得知其陣營。</p>'+targets.map(t=>'<button class="netSecondary" id="aiShield-'+t.id+'">'+esc(t.name)+'</button>').join(''));for(const t of targets)$('aiShield-'+t.id).onclick=()=>{if(match.shield(me,t)){closeModal();toast('護盾已啟動 · 20 秒');hud(true)}else toast('目標已離開距離或技能不可用')}}}
  }
  const quick=$('quickSignalButton');quick.hidden=!match.quickSignals||ghost||!exploring();quick.disabled=!exploring()||ghost||me.signalAt+SIGNAL_COOLDOWN>match.time*1000;renderQuickSignals(match.visibleSignals(me),match.time*1000);
  const shieldLeft=me.alive&&!match.winner?Math.ceil(me.shieldUntil-match.time):0;$('shieldStatus').hidden=shieldLeft<=0;if(shieldLeft>0)$('shieldStatus').textContent='醫療護盾 · '+shieldLeft+' 秒';
  const boost=$('boostButton'),boosting=me.boostUntil>match.time,cdBoost=Math.max(0,Math.ceil(me.boostReadyAt-match.time));boost.hidden=!match.mobility||ghost||!!match.winner;boost.classList.toggle('boostActive',boosting);boost.disabled=!!cdBoost||!exploring()||paused;$('boostLabel').textContent=boosting?'衝刺中':cdBoost?cdBoost+' 秒':'衝刺';
  $('killButton').hidden=!wolf||ghost;$('killButton').disabled=!target||paused;$('killLabel').textContent=cd>0?cd+' 秒':'暗殺';
  $('wolfActions').hidden=!wolf||ghost;$('wolfCooldown').textContent=cd>0?'暗殺冷卻 '+cd+' 秒':'Q 暗殺就緒';$('wolfAllies').textContent='隊友：'+(match.bots.filter(p=>p.role==='wolf').map(p=>p.name).join('、')||'單獨潛伏');
  $('teamProgress').hidden=false;$('teamCount').textContent=p.done+' / '+p.total;$('teamBar').style.width=(p.total?p.done/p.total*100:0)+'%';
  $('emergencyCall').hidden=ghost;$('emergencyCall').disabled=!canEmergency();$('emergencyCall').textContent=me.emergencyUsed?'◈ 本局已召集':sab?.state==='active'?'◈ 危機期間暫停':terminalNear()?'◈ 召集會議':'◈ 前往會議終端';
  $('monitorButton').hidden=ghost;$('monitorButton').disabled=!canMonitor();$('monitorButton').textContent=match.eventType()==='comms'?'◎ 通訊干擾':sab?.type==='blackout'&&sab.state==='active'?'◎ 電力故障':monitorNear()?'◎ 開啟監視':'◎ 前往監控室';
  $('sabotageButton').hidden=!wolf||ghost;$('sabotageButton').disabled=!match.canSabotage(me);$('sabotageButton').textContent=sab?.state==='active'?'✴ 危機進行中':match.time<match.sabotageReady?'✴ 破壞冷卻 '+Math.ceil(match.sabotageReady-match.time)+' 秒':'✴ 破壞系統';
  const recent=sab&&(sab.state==='active'||match.time-sab.resultAt<8);$('emergencyPanel').hidden=!recent;if(recent){const cfg=SABOTAGES[sab.type];$('emergencyTitle').textContent=cfg.icon+' '+cfg.name;$('emergencyTime').textContent=sab.state==='active'?(match.activeMeeting?'暫停':Math.ceil(sab.remaining)+' 秒'):sab.state==='repaired'?'已解除':'逾時';
   $('emergencyBar').style.width=(sab.state==='active'?sab.remaining/(cfg.duration/1000)*100:100)+'%';$('emergencyPanel').classList.toggle('resolved',sab.state==='repaired');$('emergencyPanel').classList.toggle('failed',sab.state==='failed');
   $('emergencyStatus').textContent=sab.state==='active'?'維修進度 '+cfg.nodes.filter(n=>sab.mask&n.bit).length+' / '+cfg.nodes.length:sab.state==='repaired'?'緊急設備已恢復':'警報逾時';
   const key=JSON.stringify([sab.type,sab.mask,sab.state,wolf,ghost,exploring()]);if(key!==emergencyKey){emergencyKey=key;$('emergencyNodes').innerHTML=sab.state==='active'?cfg.nodes.map(n=>'<button id="aiRepair-'+n.id+'" class="emergencyNode" '+(sab.mask&n.bit||wolf||ghost||!exploring()?'disabled':'')+'>'+(sab.mask&n.bit?'✓':'⌖')+' '+n.room+'<small>'+n.name+'</small></button>').join(''):'';if(sab.state==='active')for(const n of cfg.nodes)$('aiRepair-'+n.id).onclick=()=>{if(exploring()&&!wolf&&!ghost&&match.repairNodes().includes(n))setRoute(n.x,n.y)}}
  }else emergencyKey='';
  if(match.activeMeeting)renderMeeting();if(monitorOpen)renderMonitor()
 }
 const adapter={
  active:()=>true,canMove:()=>exploring(),blocked:()=>!exploring(),capture:()=>{},interpolate:dt=>{if(match){match.tick(dt);handleEvents();hud()}},
  remotes:()=>match.bots.filter(p=>p.alive||!match.me.alive).map(p=>{p.ally=match.me.role==='wolf'&&p.role==='wolf';return p}),
  ghostMask:()=>exploring()&&!match.me.alive?match.me.ghostMask:null,collectGhost:n=>{if(!paused&&match.collectGhost(match.me,n.id)){toast('星光碎片 +1');cue('task');hud(true)}},
  bodies:()=>match.bodies.filter(b=>!b.reported&&match.sees(match.me,b)),canTask,canHatch,killTarget:()=>paused?null:match.killTarget(match.me),reportable:()=>match.reportable(match.me),
  openSignals:()=>{if(!match.quickSignals||!exploring()||!match.me.alive||paused||match.me.signalAt+SIGNAL_COOLDOWN>match.time*1000)return;const me=match.me,targets=match.bots.filter(t=>t.alive&&t.role==='crew'&&match.sees(me,t));showSignalDialog(me.role==='wolf',targets,(kind,id)=>{if(match.sendSignal(me,kind,match.bots.find(t=>t.id===id))){closeModal();beep(670);hud(true)}else toast('訊號無法傳送')})},
  moveSpeed:()=>match.speed(match.me),boost:()=>{if(!paused&&match.boost(match.me)){beep(820);hud(true)}},sightRadius:()=>match.radius(match.me),repairNodes:()=>match.repairNodes(),repairable:()=>match.repairable(match.me),openRepair,
  terminalNearby:terminalNear,terminalAvailable:canEmergency,callMeeting:openEmergency,monitorNearby:monitorNear,monitorAvailable:canMonitor,openMonitor,
  modalClosed:()=>{monitorOpen=false;repairOpen=null;monitorKey=''},
  kill:()=>{const t=match.killTarget(match.me);if(t&&match.kill(match.me,t)){handleEvents();hud(true);if(!t.alive){flashImpact('kill');cue('kill')}}else toast('尚未冷卻或沒有可暗殺目標')},
  report:b=>{if(match.report(match.me,b)){handleEvents();hud(true)}},
  finishTask:t=>{if(match.task(match.me,t.type)){closeModal();handleEvents();hud(true);toast((match.me.role==='wolf'?'偽裝任務完成：':'任務完成：')+t.name);cue('task');return true}return false},
  useHatch:t=>{if(match.hatch(match.me,t)){setCamera();closeModal();toast('已抵達 '+t.dest.room);return true}return false}
 };
 // No changes to the network implementation or server: delegate only while an AI match exists.
 globalThis.SpaceNet=new Proxy(base,{get(target,key){if(match&&Object.hasOwn(adapter,key))return adapter[key];if(key==='interpolate')return dt=>{target.interpolate(dt);$('practiceButton').disabled=target.active();$('practiceButton').title=target.active()?'請先離開多人房間':'開始單人 AI 對局'};return target[key]}});
 $('practiceButton').onclick=()=>match?requestExit():showConfig();$('aiMeetingExit').onclick=()=>{if(!match)return;if(exitArmed)exit();else{exitArmed=true;$('aiMeetingExit').textContent='確認離開'}};
 $('practiceButton').disabled=base.active();
 globalThis.SpaceAI={active:()=>!!match,open:showConfig,leave:requestExit};
})();
