// Server-authoritative bots. Only immutable map routing is cached in the isolate.
// Claim the tick before expensive planning; commits remain guarded by the unique room nonce.
const AI_INTERVAL=1000,AI_LEVELS={easy:{speed:1.75,work:5000,repair:4000,kill:8000,sab:14000,accuracy:.48},normal:{speed:2.35,work:3500,repair:3000,kill:3000,sab:7000,accuracy:.75},hard:{speed:2.9,work:2500,repair:2000,kill:0,sab:2000,accuracy:.94}};
const BOT_NAMES=['星棉','桃桃','柚柚','小芽','布丁','月球','小霧','雪泡','阿藍','橘子','星砂','蘑菇','小栗','棉花','冰冰'];
const aiDist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const aiSee=(a,b,range=SIGHT)=>lineVisible(a.x,a.y,b.x,b.y,null,range);
const aiOnline=(p,now)=>p.is_bot||p.last_seen>=now-ONLINE_MS;
const randomPick=a=>a[Math.floor(Math.random()*a.length)];
const nearest=(p,a)=>a.slice().sort((x,y)=>aiDist(p,x)-aiDist(p,y))[0];
function exposedTarget(p,candidates,team,range,claimed=new Set()){
 const score=t=>botProfile(p).risk*observedWolfRisk(p,t,candidates,(a,b)=>aiSee(a,b,range))+(claimed.has(t.id)?5:0);
 return SWCooperation.pursuit(p,candidates,(a,b)=>aiSee(a,b,range),score,claimed)[0];
}
function safeRetreat(p,suspect,people,range){
 // Stay on the existing collision map: seek observable allies or open ground away from the witnessed suspect.
 const visible=people.filter(t=>t.id!==p.id&&t.id!==suspect.id&&t.alive&&aiSee(p,t,range));
 const points=visible.map(t=>({x:t.x,y:t.y}));
 for(let i=0;i<8;i++){const a=i*Math.PI/4;points.push({x:p.x+Math.cos(a)*3.5,y:p.y+Math.sin(a)*3.5})}
 return points.filter(t=>isFree(t.x,t.y)&&segFree(p.x,p.y,t.x,t.y)&&aiDist(t,suspect)>aiDist(p,suspect)+.8)
 .sort((a,b)=>aiDist(b,suspect)-aiDist(a,suspect)-.3*(aiDist(p,b)-aiDist(p,a)))[0];
}
async function configureRoom(db,p,b,now,op=null){
 const code=p.room_code,id=p.id;
 if(b.action==='addBot'){
  const botId=op?.entityId||crypto.randomUUID();
  const write=q(db,`WITH slots(slot,x,y,color) AS (VALUES ${spawnSlotRows()})
   INSERT ${op?'OR IGNORE ':''}INTO sw_players(id,room_code,token_hash,slot,name,color,ready,x,y,spawn_x,spawn_y,last_seen,moved_at,joined_at,is_bot,outfit)
   SELECT ?,r.code,?,s.slot,'AI '||CASE s.slot ${BOT_NAMES.map((n,i)=>`WHEN ${i} THEN '${n}'`).join(' ')} END,s.color,1,s.x,s.y,s.x,s.y,?,?,?,1,CASE s.slot % 8 WHEN 0 THEN 'classic' WHEN 1 THEN 'bunny' WHEN 2 THEN 'bear' WHEN 3 THEN 'cat' WHEN 4 THEN 'star' WHEN 5 THEN 'crown' WHEN 6 THEN 'sprout' WHEN 7 THEN 'comet' END
   FROM sw_rooms r CROSS JOIN slots s WHERE r.code=? AND r.phase='lobby' AND r.host_id=? AND r.epoch=? AND s.slot<r.capacity AND NOT EXISTS(SELECT 1 FROM sw_players p WHERE p.room_code=r.code AND p.slot=s.slot)${op?receiptAbsent+' AND (SELECT COUNT(*) FROM sw_action_receipts WHERE room_code=r.code AND epoch=r.epoch AND action=\'addBot\')<256':''} ORDER BY s.slot LIMIT 1`,botId,'bot:'+botId,now,now,now,code,id,p.epoch,...receiptArgs(op));
  const result=op?(await db.batch([write,receiptInsert(db,op,'bot')]))[0]:await write.run();
  if(op){const row=await receipt(db,op);if(row&&!receiptMatches(row,op))return fail('操作識別已使用',409,'request_conflict');if(!row)return fail('房間已滿、狀態已變更或本等待室操作上限已達',409)}
  else if(!result.meta.changes)return fail('房間已滿或狀態已變更',409);
 }else if(b.action==='fillBots'){
  // Atomic vacant-seat fill; verify host, phase, epoch, capacity and receipt.
  if(!op)return fail('缺少補滿電腦的操作識別',400);
  const ids=JSON.stringify(SPAWN_POINTS.map(()=>crypto.randomUUID()));
  const write=q(db,`WITH slots(slot,x,y,color) AS (VALUES ${spawnSlotRows()})
   INSERT INTO sw_players(id,room_code,token_hash,slot,name,color,ready,x,y,spawn_x,spawn_y,last_seen,moved_at,joined_at,is_bot,outfit)
   SELECT j.value,r.code,'bot:'||j.value,s.slot,'AI '||CASE s.slot ${BOT_NAMES.map((n,i)=>`WHEN ${i} THEN '${n}'`).join(' ')} END,s.color,1,s.x,s.y,s.x,s.y,?,?,?,1,CASE s.slot % 8 WHEN 0 THEN 'classic' WHEN 1 THEN 'bunny' WHEN 2 THEN 'bear' WHEN 3 THEN 'cat' WHEN 4 THEN 'star' WHEN 5 THEN 'crown' WHEN 6 THEN 'sprout' WHEN 7 THEN 'comet' END
   FROM sw_rooms r CROSS JOIN slots s JOIN json_each(?) j ON CAST(j.key AS INTEGER)=s.slot
   WHERE r.code=? AND r.host_id=? AND r.phase='lobby' AND r.epoch=? AND s.slot<r.capacity AND NOT EXISTS(SELECT 1 FROM sw_players p WHERE p.room_code=r.code AND p.slot=s.slot)
   AND NOT EXISTS(SELECT 1 FROM sw_action_receipts a WHERE a.room_code=r.code AND a.epoch=r.epoch AND a.player_id=? AND a.request_id=?)
   AND (SELECT COUNT(*) FROM sw_action_receipts a WHERE a.room_code=r.code AND a.epoch=r.epoch AND a.action='fillBots')<256 ORDER BY s.slot`,now,now,now,ids,code,id,p.epoch,id,op.requestId);
  const confirmation=q(db,`INSERT OR IGNORE INTO sw_action_receipts(room_code,epoch,player_id,request_id,action,fingerprint)
   SELECT r.code,r.epoch,?,?,?,? FROM sw_rooms r WHERE r.code=? AND r.host_id=? AND r.phase='lobby' AND r.epoch=?
   AND (SELECT COUNT(*) FROM sw_players WHERE room_code=r.code)=r.capacity
   AND (SELECT COUNT(*) FROM sw_action_receipts a WHERE a.room_code=r.code AND a.epoch=r.epoch AND a.action='fillBots')<256`,id,op.requestId,op.action,op.fingerprint,code,id,p.epoch);
  await db.batch([write,confirmation]);
  const row=await receipt(db,op);
  if(row&&!receiptMatches(row,op))return fail('操作識別已使用',409,'request_conflict');
  if(!row)return fail('房間狀態已變更或本等待室操作上限已達',409);
 }else if(b.action==='removeBot'){
  const target=typeof b.target==='string'?b.target:'';
  const result=await q(db,`DELETE FROM sw_players WHERE room_code=? AND is_bot=1 AND id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='lobby' AND host_id=? AND epoch=?)`,code,target,code,id,p.epoch).run();
  if(!result.meta.changes)return fail('找不到這名電腦玩家',409);
 }else{
  const {difficulty,wolves,discuss,vote,kill}=b;
  if(!Object.hasOwn(AI_LEVELS,difficulty)||!Number.isInteger(wolves)||wolves<0||wolves>4||![15,25,35,45].includes(discuss)||![15,25,35,45].includes(vote)||![20,25,30,40].includes(kill))return fail('房間設定不合法');
  if(wolves>maxWolfSeats(p.capacity))return fail('狼人數量超出房間上限');
  const result=await q(db,`UPDATE sw_rooms SET ai_difficulty=?,wolf_count=?,discuss_ms=?,vote_ms=?,kill_ms=? WHERE code=? AND phase='lobby' AND host_id=? AND epoch=?`,difficulty,wolves,discuss*1000,vote*1000,kill*1000,code,id,p.epoch).run();
  if(!result.meta.changes)return fail('房間狀態已變更',409);
 }
 return null;
}
// Use the browser's exact collision-aware route planner and movement budget.
function botMove(p,target,budget){
 const pos={x:p.x,y:p.y,face:p.face};if(!target)return pos;
 const path=SWNavigation.plan(p.x,p.y,target.x,target.y);
 if(path)SWNavigation.follow(pos,path,budget);return pos;
}
function witnessUpdates(db,bots,killer,victim,bodyId,now,blackout,room=null){
 const seen=bots.filter(p=>p.id!==killer.id&&p.id!==victim.id&&p.alive&&p.role==='crew'&&aiSee(p,killer,room?roomSight(p,room,now):blackout?BLACKOUT_SIGHT:SIGHT)&&aiSee(p,victim,room?roomSight(p,room,now):blackout?BLACKOUT_SIGHT:SIGHT)).map(p=>({id:p.id,seq:p.seq}));
 if(!seen.length)return [];
 return [q(db,`UPDATE sw_players SET ai_suspect=?,ai_evidence_at=? WHERE is_bot=1 AND alive=1 AND role='crew' AND EXISTS(SELECT 1 FROM json_each(?) e WHERE json_extract(e.value,'$.id')=sw_players.id AND json_extract(e.value,'$.seq')=sw_players.seq) AND EXISTS(SELECT 1 FROM sw_bodies WHERE id=?)`,killer.id,now,JSON.stringify(seen),bodyId)];
}
async function advanceBots(db,code,epoch,now){
 // Under concurrent polling only one request acquires this tick. If it fails after
 // claiming, the next one-second tick can recover; no process-local lock or timer.
 const nonce=crypto.randomUUID();
 const claim=await q(db,`UPDATE sw_rooms SET ai_tick_at=?,ai_nonce=? WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND ai_tick_at<=? AND EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND is_bot=1)`,now,nonce,code,epoch,now-AI_INTERVAL,code).run();
 if(!claim.meta.changes)return;
 const [rr,pr,br,vr,cr]=await db.batch([
  q(db,'SELECT * FROM sw_rooms WHERE code=?',code),q(db,'SELECT * FROM sw_players WHERE room_code=? ORDER BY slot',code),
  q(db,'SELECT * FROM sw_bodies WHERE room_code=? AND epoch=? AND reported_at=0',code,epoch),
  q(db,`SELECT v.* FROM sw_votes v JOIN sw_rooms r ON r.code=v.room_code AND r.epoch=v.epoch AND r.meeting_id=v.meeting_id WHERE v.room_code=? AND r.meeting_until>?`,code,now),
  q(db,`SELECT c.* FROM sw_chat c JOIN sw_rooms r ON r.code=c.room_code AND r.epoch=c.epoch AND r.meeting_id=c.meeting_id WHERE c.room_code=? AND r.meeting_until>?`,code,now)]);
 const r=rr.results?.[0],people=pr.results||[],bots=people.filter(p=>p.is_bot),bodies=br.results||[];
 if(!r||r.epoch!==epoch||r.phase!=='playing'||r.winner||r.ai_nonce!==nonce||r.ai_tick_at!==now||!bots.length)return;
 const level=AI_LEVELS[r.ai_difficulty]||AI_LEVELS.normal;
 const active=`EXISTS(SELECT 1 FROM sw_rooms ar WHERE ar.code=? AND ar.epoch=? AND ar.ai_nonce=? AND ar.phase='playing' AND ar.winner IS NULL AND ar.meeting_until<=?)`;
 const activeArgs=[code,epoch,nonce,now];
 const batch=[];
 // A single guarded insert for all bot chat/votes. No secret target information crosses snapshots.
 if(r.meeting_until>now){
  if(!r.meeting_resolved&&r.meeting_vote_until>now){
   const spoken=new Set((cr.results||[]).map(c=>c.sender_id)),votes=new Set((vr.results||[]).map(v=>v.voter_id));
   const candidates=people.filter(p=>p.alive),suspect=p=>candidates.find(t=>t.id===p.ai_suspect&&t.id!==p.id&&now-p.ai_evidence_at<180000);
   const meetingStart=r.meeting_discuss_until-r.discuss_ms;
   if(now<r.meeting_discuss_until){
    const messages=[];for(const p of bots.filter(p=>p.alive&&!spoken.has(p.id))){if(now<meetingStart+800+(p.slot%5)*1200)continue;
     const seen=p.role==='crew'&&suspect(p),loc=tile(p.x,p.y)?.name||'環廊';
     const text=seen?aiWitnessText(seen.name):p.role==='wolf'?`我剛才在${loc}附近，還沒有可靠線索。`:botProfile(p).task===0?`我在${loc}附近，先確認通報資訊。`:botProfile(p).task===1?'沒有親眼目擊就先不要急著投票。':`我最後經過${loc}，想確認其他人的位置。`;
     messages.push({id:crypto.randomUUID(),sender:p.id,name:p.name,text});
    }
    if(messages.length)batch.push(q(db,`INSERT INTO sw_chat(id,room_code,epoch,meeting_id,sender_id,name,text,created_at) SELECT json_extract(e.value,'$.id'),r.code,r.epoch,r.meeting_id,p.id,p.name,json_extract(e.value,'$.text'),? FROM sw_rooms r JOIN json_each(?) e JOIN sw_players p ON p.id=json_extract(e.value,'$.sender') AND p.room_code=r.code WHERE r.code=? AND r.epoch=? AND r.ai_nonce=? AND r.meeting_id=? AND r.winner IS NULL AND r.meeting_resolved=0 AND r.meeting_discuss_until>? AND p.alive=1 AND p.is_bot=1 AND NOT EXISTS(SELECT 1 FROM sw_chat c WHERE c.room_code=r.code AND c.epoch=r.epoch AND c.meeting_id=r.meeting_id AND c.sender_id=p.id)`,now,JSON.stringify(messages.slice(0,Math.max(0,120-(cr.results||[]).length))),code,epoch,nonce,r.meeting_id,now));
   }else{
    const ballots=[],claims=botPublicClaims(candidates,cr.results||[]);
    for(const p of bots.filter(p=>p.alive&&!votes.has(p.id))){if(now<r.meeting_discuss_until+600+(p.slot%4)*950)continue;
     const target=botBallot(p,candidates,suspect(p),claims,level.accuracy);ballots.push({voter:p.id,target:target?.id||'skip'});
    }
    if(ballots.length)batch.push(q(db,`INSERT OR IGNORE INTO sw_votes(room_code,epoch,meeting_id,voter_id,target_id,created_at) SELECT r.code,r.epoch,r.meeting_id,p.id,json_extract(e.value,'$.target'),? FROM sw_rooms r JOIN json_each(?) e JOIN sw_players p ON p.id=json_extract(e.value,'$.voter') AND p.room_code=r.code WHERE r.code=? AND r.epoch=? AND r.ai_nonce=? AND r.meeting_id=? AND r.winner IS NULL AND r.meeting_resolved=0 AND r.meeting_discuss_until<=? AND r.meeting_vote_until>? AND p.is_bot=1 AND p.alive=1 AND (json_extract(e.value,'$.target')='skip' OR EXISTS(SELECT 1 FROM sw_players t WHERE t.id=json_extract(e.value,'$.target') AND t.room_code=r.code AND t.alive=1 AND t.id<>p.id))`,now,JSON.stringify(ballots),code,epoch,nonce,r.meeting_id,now,now));
   }
  }
  if(batch.length)await db.batch(batch);return;
 }
 const alive=bots.filter(p=>p.alive),crew=alive.filter(p=>p.role==='crew'),wolves=alive.filter(p=>p.role==='wolf'),visibleCrew=people.filter(p=>p.alive&&p.role==='crew'&&aiOnline(p,now));
 const blackout=r.sabotage_state==='active'&&r.sabotage_type==='blackout',radius=roomSight({alive:1,role:'crew'},r,now);
 const crisis=r.sabotage_state==='active'&&r.sabotage_deadline>now?SABOTAGES[r.sabotage_type]:null;
 const nodes=crisis?crisis.nodes.filter(n=>!(r.sabotage_mask&n.bit)):[],repairPlan=SWCooperation.assign(crew,nodes,{previous:p=>p.ai_goal?.startsWith('repair:')?p.ai_goal.slice(7):null,working:(p,n)=>p.ai_goal==='repair:'+n.id&&p.ai_work_at>now&&aiSee(p,n,1.35),speed:()=>level.speed});
 // Reporting takes priority. Keep existing report/meeting/kill protection semantics.
 const reporter=crew.find(p=>bodies.some(b=>aiSee(p,b,REPORT_RANGE)));
 if(reporter){
  const body=nearest(reporter,bodies.filter(b=>aiSee(reporter,b,REPORT_RANGE))),mid=crypto.randomUUID(),ms=r.discuss_ms+r.vote_ms+RESULT_MS;
  batch.push(q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,meeting_until=?,meeting_discuss_until=?,meeting_vote_until=?,meeting_id=?,meeting_reporter=?,meeting_victim=?,meeting_room=?,meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL,sabotage_deadline=CASE WHEN sabotage_state='active' AND sabotage_deadline>? THEN sabotage_deadline+? ELSE sabotage_deadline END WHERE code=? AND epoch=? AND ai_nonce=? AND phase='playing' AND winner IS NULL AND meeting_until<=? AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND is_bot=1 AND alive=1 AND seq=?) AND EXISTS(SELECT 1 FROM sw_bodies WHERE id=? AND reported_at=0)`,now+ms,now+r.discuss_ms,now+r.discuss_ms+r.vote_ms,mid,reporter.name,body.name,body.cabin,now,ms,code,epoch,nonce,now,reporter.id,reporter.seq,body.id),
   q(db,`UPDATE sw_players SET reports_done=reports_done+1 WHERE id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,reporter.id,code,mid),
   q(db,`UPDATE sw_bodies SET reported_at=? WHERE room_code=? AND epoch=? AND reported_at=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now,code,epoch,code,mid),
   q(db,`UPDATE sw_players SET kill_ready_at=CASE WHEN role='wolf' AND alive=1 THEN MAX(kill_ready_at,?) ELSE kill_ready_at END,ai_work_at=0,ai_goal='' WHERE room_code=? AND ((role='wolf' AND alive=1) OR is_bot=1) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now+ms+POST_MEETING_KILL_MS,code,code,mid));
  await db.batch(batch);return;
 }
 // Communicators may call a remote meeting only on recent firsthand evidence, not hidden identities.
 const caller=r.expert&&r.sabotage_state!=='active'&&activeSpaceEvent(r,now)!=='comms'?crew.find(p=>p.specialty==='comms'&&!p.emergency_used&&p.ai_suspect&&now-p.ai_evidence_at<15000&&people.some(t=>t.id===p.ai_suspect&&t.alive&&aiOnline(t,now)&&aiSee(p,t,roomSight(p,r,now)))):null;
 if(caller){
  const mid=crypto.randomUUID(),ms=r.discuss_ms+r.vote_ms+RESULT_MS;
  batch.push(q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,meeting_until=?,meeting_discuss_until=?,meeting_vote_until=?,meeting_id=?,meeting_reporter=?,meeting_victim=NULL,meeting_room='中央大廳',meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL WHERE code=? AND epoch=? AND ai_nonce=? AND phase='playing' AND winner IS NULL AND meeting_until<=? AND expert=1 AND sabotage_state<>'active' AND NOT(COALESCE(event_type,'')='comms' AND event_until>?) AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND role='crew' AND specialty='comms' AND is_bot=1 AND alive=1 AND emergency_used=0 AND seq=?)`,now+ms,now+r.discuss_ms,now+r.discuss_ms+r.vote_ms,mid,caller.name,code,epoch,nonce,now,now,caller.id,code,caller.seq),
   q(db,`UPDATE sw_players SET emergency_used=1 WHERE id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,caller.id,code,mid),
   q(db,`UPDATE sw_bodies SET reported_at=? WHERE room_code=? AND epoch=? AND reported_at=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now,code,epoch,code,mid),
   q(db,`UPDATE sw_players SET kill_ready_at=CASE WHEN role='wolf' AND alive=1 THEN MAX(kill_ready_at,?) ELSE kill_ready_at END,ai_work_at=0,ai_goal='' WHERE room_code=? AND ((role='wolf' AND alive=1) OR is_bot=1) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now+ms+POST_MEETING_KILL_MS,code,code,mid));
  await db.batch(batch);return;
 }
 // Choose a single assassination per server tick. Recheck both actors' exact sequence and state atomically.
 let killer=null,victim=null;
 for(const p of wolves){if(p.kill_ready_at>now)continue;const observe=(a,b)=>aiSee(a,b,roomSight(a,r,now));const nearTarget=chooseWolfStrike(p,visibleCrew,observe,observe,(a,b)=>aiSee(a,b,KILL_RANGE));if(nearTarget){const witnesses=observedWolfRisk(p,nearTarget,visibleCrew,observe);if(witnesses&&Math.random()<(r.ai_difficulty==='hard'?.8:r.ai_difficulty==='normal'?.45:.15))continue;killer=p;victim=nearTarget;break}}
 if(killer){const bodyId=crypto.randomUUID(),cabin=tile(victim.x,victim.y)?.name||'星際環廊';
  const exit=botDisengage(killer,victim,people.filter(t=>t.alive&&t.id!==victim.id&&aiOnline(t,now)&&aiSee(killer,t,roomSight(killer,r,now))),(a,b)=>segFree(a.x,a.y,b.x,b.y));const exitKey=exit?'evade:'+exit.x+':'+exit.y:'';
  batch.push(shieldBlock(db,code,epoch,now,killer,victim,bodyId,nonce),q(db,`INSERT INTO sw_bodies(id,room_code,epoch,victim_id,name,color,x,y,cabin,created_at) SELECT ?,r.code,r.epoch,t.id,t.name,t.color,t.x,t.y,?,? FROM sw_rooms r JOIN sw_players k ON k.room_code=r.code JOIN sw_players t ON t.room_code=r.code WHERE r.code=? AND r.epoch=? AND r.ai_nonce=? AND r.phase='playing' AND r.winner IS NULL AND r.meeting_until<=? AND k.id=? AND k.is_bot=1 AND k.role='wolf' AND k.alive=1 AND k.kill_ready_at<=? AND k.seq=? AND t.id=? AND t.role='crew' AND t.alive=1 AND t.seq=? AND t.shield_until<=? AND (t.shield_nonce IS NULL OR t.shield_nonce<>?) AND (t.is_bot=1 OR t.last_seen>=?)`,bodyId,cabin,now,code,epoch,nonce,now,killer.id,now,killer.seq,victim.id,victim.seq,now,bodyId,now-ONLINE_MS),
   q(db,`UPDATE sw_players SET alive=0,boost_until=0,seq=seq+1,moved_at=?,ai_goal='',ai_work_at=0 WHERE id=? AND alive=1 AND EXISTS(SELECT 1 FROM sw_bodies WHERE id=?)`,now,victim.id,bodyId),
   q(db,`UPDATE sw_players SET kill_ready_at=?,ai_goal=CASE WHEN EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) THEN ? ELSE '' END,ai_work_at=CASE WHEN EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) THEN ? ELSE 0 END,kills_done=kills_done+CASE WHEN EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) THEN 1 ELSE 0 END WHERE id=? AND (EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) OR EXISTS(SELECT 1 FROM sw_players WHERE id=? AND shield_nonce=?))`,now+r.kill_ms+level.kill,bodyId,exitKey,bodyId,now+5000,bodyId,killer.id,bodyId,victim.id,bodyId),...witnessUpdates(db,crew,killer,victim,bodyId,now,blackout,r),winnerStatement(db,code,epoch,now));
 }else if(wolves.length&&r.sabotage_state!=='active'&&now>=r.sabotage_ready_at+level.sab){
  const p=randomPick(wolves),visible=visibleCrew.filter(t=>aiSee(p,t,roomSight(p,r,now))),type=visible.length>=2&&Math.random()<.65?'blackout':randomPick(Object.keys(SABOTAGES)),sid=crypto.randomUUID();
  batch.push(q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,sabotage_id=?,sabotage_type=?,sabotage_state='active',sabotage_deadline=?,sabotage_mask=0,sabotage_result_at=0 WHERE code=? AND epoch=? AND ai_nonce=? AND phase='playing' AND winner IS NULL AND meeting_until<=? AND sabotage_state<>'active' AND sabotage_ready_at<=? AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND is_bot=1 AND role='wolf' AND alive=1)`,sid,type,now+SABOTAGES[type].duration,code,epoch,nonce,now,now,p.id));
 }
 // Medics act on nearby players, not concealed faction data. Engineers take useful shortcuts.
 if(!killer&&r.advanced)for(const p of crew.filter(p=>p.specialty==='medic'&&!p.skill_used&&now>=p.kill_ready_at)){
  const t=nearest(p,people.filter(t=>t.id!==p.id&&t.alive&&aiOnline(t,now)&&t.shield_until<=now&&aiSee(p,t,2)));if(t)batch.push(...grantShield(db,code,epoch,now,p,t,nonce));
 }
 if(r.expert&&!blackout&&activeSpaceEvent(r,now)!=='dust')for(const p of crew.filter(p=>p.specialty==='scout'&&!p.skill_used&&now>=p.kill_ready_at)){
  batch.push(q(db,`UPDATE sw_players SET scout_until=?,skill_used=1 WHERE id=? AND seq=? AND alive=1 AND specialty='scout' AND skill_used=0 AND EXISTS(SELECT 1 FROM sw_rooms rr WHERE rr.code=sw_players.room_code AND rr.expert=1 AND NOT(rr.sabotage_state='active' AND rr.sabotage_type='blackout') AND NOT(COALESCE(rr.event_type,'')='dust' AND rr.event_until>?)) AND ${active}`,now+SCOUT_MS,p.id,p.seq,now,...activeArgs));
 }
 const plans=[],claims=[];let botMarked=false;
 const sharedFocus=r.quick_signals?people.filter(t=>t.alive&&t.role==='wolf'&&aiOnline(t,now)&&t.signal_kind==='focus'&&t.signal_at>now-SIGNAL_MS).sort((a,b)=>b.signal_at-a.signal_at)[0]:null;
 for(const p of bots){if(!p.alive&&p.role==='wolf'||p.id===killer?.id||p.id===victim?.id)continue;
  let goal=null,key='',work=0,bit=0,dwell=level.work;
  const repair=repairPlan.get(p.id);if(repair){goal=repair;key='repair:'+repair.id;dwell=level.repair}
  if(!goal&&p.alive&&p.role==='crew'){const body=nearest(p,bodies.filter(b=>aiSee(p,b,roomSight(p,r,now))));if(body){goal=body;key='report:'+body.id}}
  if(!goal&&p.alive&&p.role==='crew'&&p.ai_suspect&&now-p.ai_evidence_at<180000&&r.ai_difficulty!=='easy'){const suspect=people.find(t=>t.id===p.ai_suspect&&t.alive&&aiOnline(t,now)&&aiSee(p,t,Math.min(roomSight(p,r,now),4.8)));if(suspect){const retreat=safeRetreat(p,suspect,people.filter(t=>aiOnline(t,now)),roomSight(p,r,now));if(retreat){goal=retreat;key='retreat:'+suspect.id}}}
  if(!goal&&p.alive&&p.role==='wolf'&&p.ai_goal.startsWith('evade:')&&p.ai_work_at>now){const [,x,y]=p.ai_goal.split(':');const dst={x:Number(x),y:Number(y)};if(isFree(dst.x,dst.y)&&aiDist(p,dst)>.35){goal=dst;key=p.ai_goal;work=p.ai_work_at}}
  if(!goal&&p.alive&&p.role==='wolf'&&p.kill_ready_at<=now){const marked=sharedFocus&&visibleCrew.find(t=>t.id===sharedFocus.signal_target&&aiSee(p,t,roomSight(p,r,now)));const localClaims=new Set(claims.filter(c=>aiSee(p,c.bot,roomSight(p,r,now))).map(c=>c.target));const target=marked&&!localClaims.has(marked.id)&&Number.isFinite(SWNavigation.distance(p.x,p.y,marked.x,marked.y))?marked:exposedTarget(p,visibleCrew,wolves,roomSight(p,r,now),localClaims);if(target&&(r.ai_difficulty!=='hard'||observedWolfRisk(p,target,visibleCrew,(a,b)=>aiSee(a,b,roomSight(a,r,now)))<2)){claims.push({bot:p,target:target.id});goal=target;key='chase:'+target.id;
    if(r.quick_signals&&!sharedFocus&&!botMarked&&r.ai_difficulty!=='easy'&&people.filter(t=>t.alive&&t.role==='wolf'&&aiOnline(t,now)).length>1&&p.signal_at<=now-12000){
     botMarked=true;batch.push(q(db,`UPDATE sw_players SET signal_kind='focus',signal_at=?,signal_room=?,signal_target=?,signal_target_name=? WHERE id=? AND seq=? AND alive=1 AND is_bot=1 AND role='wolf' AND signal_at<=? AND EXISTS(SELECT 1 FROM sw_players t WHERE t.id=? AND t.room_code=? AND t.alive=1 AND t.role='crew' AND t.seq=? AND (t.is_bot=1 OR t.last_seen>=?)) AND EXISTS(SELECT 1 FROM sw_rooms sr WHERE sr.code=sw_players.room_code AND sr.quick_signals=1) AND ${active}`,now,tile(p.x,p.y)?.name||'星際環廊',target.id,target.name,p.id,p.seq,now-12000,target.id,code,target.seq,now-ONLINE_MS,...activeArgs));
    }
   }}
  if(!goal){const assigned=tasks.map((t,i)=>({...t,bit:1<<i})).filter(t=>(p.task_assignment&t.bit)&&!(p.task_mask&t.bit));const t=assigned.find(t=>p.ai_goal==='task:'+t.type)||botTaskChoice(p,assigned,people.filter(q=>q.alive&&aiOnline(q,now)&&aiSee(p,q,roomSight(p,r,now))));if(t){goal=t;key='task:'+t.type;bit=t.bit}}
  if(!goal){let i=Number(p.ai_goal.startsWith('wander:')?p.ai_goal.slice(7):-1);const point=j=>SWNavigation.roomPoint(rooms[j],((p.slot*7+j*5)%23)/23);if(!Number.isInteger(i)||i<0||i>=rooms.length||!point(i)||aiDist(p,point(i))<1.3)i=Math.floor(Math.random()*rooms.length);goal=point(i);key='wander:'+i}
  let move={x:p.x,y:p.y,face:p.face},done=0,burst=0;
  const hatch=p.alive&&p.role==='crew'&&p.specialty==='engineer'&&p.skill_used<2&&hatches.find(h=>aiSee(p,h,1.35)&&aiDist(h.dest,goal)+4<aiDist(p,goal));
  if(hatch){batch.push(q(db,`UPDATE sw_players SET x=?,y=?,skill_used=skill_used+1,seq=seq+1,moved_at=?,ai_goal=?,ai_work_at=0 WHERE id=? AND seq=? AND alive=1 AND role='crew' AND specialty='engineer' AND skill_used<2 AND ${active}`,hatch.dest.x,hatch.dest.y,now,key,p.id,p.seq,...activeArgs));continue}

  if((bit||repair)&&aiSee(p,goal,1.3)){work=p.ai_goal===key&&p.ai_work_at>0?p.ai_work_at:now+dwell;if(work<=now){if(bit){done=bit;work=0;key=''}else if(repair){const n=repair,required=crisis.nodes.reduce((m,t)=>m|t.bit,0);batch.push(q(db,`UPDATE sw_rooms SET sabotage_mask=sabotage_mask|?,sabotage_state=CASE WHEN (sabotage_mask|?)=? THEN 'repaired' ELSE 'active' END,sabotage_ready_at=CASE WHEN (sabotage_mask|?)=? THEN ? ELSE sabotage_ready_at END,sabotage_result_at=CASE WHEN (sabotage_mask|?)=? THEN ? ELSE sabotage_result_at END WHERE code=? AND epoch=? AND ai_nonce=? AND phase='playing' AND winner IS NULL AND meeting_until<=? AND sabotage_id=? AND sabotage_state='active' AND sabotage_deadline>? AND (sabotage_mask&?)=0 AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND is_bot=1 AND alive=1 AND role='crew' AND seq=?)`,n.bit,n.bit,required,n.bit,required,now+SABOTAGE_COOLDOWN,n.bit,required,now,code,epoch,nonce,now,r.sabotage_id,now,n.bit,p.id,p.seq));work=0;key=''}}}
  else{
   burst=r.mobility&&p.alive&&p.boost_ready_at<=now&&(key.startsWith('retreat:')||key.startsWith('chase:')&&aiDist(p,goal)>2)&&r.ai_difficulty!=='easy'?1:0;
   const extra=r.mobility&&p.alive?(burst?1:Math.max(0,Math.min(1000,p.boost_until-now))/1000)*(BOOST_SPEED-WALK_SPEED):0;
   move=botMove(p,goal,level.speed+extra);
  }
  plans.push({id:p.id,seq:p.seq,x:move.x,y:move.y,face:move.face,goal:key,work,done,burst});
 }
 if(plans.length)batch.push(q(db,`WITH plans AS (SELECT json_extract(value,'$.id') id,json_extract(value,'$.seq') seq,json_extract(value,'$.x') x,json_extract(value,'$.y') y,json_extract(value,'$.face') face,json_extract(value,'$.goal') goal,json_extract(value,'$.work') work,json_extract(value,'$.done') done,json_extract(value,'$.burst') burst FROM json_each(?)) UPDATE sw_players SET x=plans.x,y=plans.y,face=plans.face,ai_goal=plans.goal,ai_work_at=plans.work,task_mask=task_mask|plans.done,boost_from=CASE WHEN plans.burst=1 THEN ? ELSE boost_from END,boost_until=CASE WHEN plans.burst=1 THEN ? ELSE boost_until END,boost_ready_at=CASE WHEN plans.burst=1 THEN ? ELSE boost_ready_at END,seq=sw_players.seq+1,moved_at=?,last_seen=? FROM plans WHERE sw_players.id=plans.id AND sw_players.seq=plans.seq AND sw_players.room_code=? AND is_bot=1 AND (role='crew' OR alive=1) AND (task_assignment&plans.done)=plans.done AND ${active}`,JSON.stringify(plans),now,now+BOOST_DURATION,now+BOOST_COOLDOWN,now,now,code,...activeArgs));
 batch.push(winnerStatement(db,code,epoch,now));await db.batch(batch);
}
