// Same geometry as the client is injected by build.mjs. No room state is kept in isolate memory.
const CREW_COLORS=['#54c8df','#f78db5','#f5c462','#8ce0b0','#b0a2fb','#ff9878','#e6eef6','#71a7f4','#f18bb8','#9fd3f5','#dfb86d','#76dbc9','#e2a0f5','#b7d983','#c4b4ab'];
const SPAWN_POINTS=REMAKE_SPAWNS;
const ROOM_RE=/^[A-HJ-NP-Z2-9]{6}$/, TOKEN_RE=/^[0-9a-f-]{36}$/i;
const ONLINE_MS=12000,SEAT_GRACE=90000,INITIAL_KILL_MS=15000,KILL_MS=25000,KILL_RANGE=1.35,REPORT_RANGE=1.6,DISCUSS_MS=25000,VOTE_MS=25000,RESULT_MS=5000,MEETING_MS=DISCUSS_MS+VOTE_MS+RESULT_MS;
const REQUEST_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PUBLIC_ROOM_LIMIT=8,PUBLIC_IDLE_MS=20*60*1000,PUBLIC_SOLO_LOBBY_IDLE_MS=3*60*1000;
function roomCode(){const bytes=crypto.getRandomValues(new Uint8Array(6));return Array.from(bytes,b=>CODE_CHARS[b%CODE_CHARS.length]).join('')}
async function hashToken(token){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const fail=(message,status=400,key='bad_request')=>json({ok:false,error:message,key},status);
function outfitOf(v){return typeof v==='string'&&Object.hasOwn(OUTFITS,v)?v:'classic'}
function nameOf(n){return typeof n==='string'?Array.from(n.trim().replace(/[\u0000-\u001f\u007f]/g,'')).slice(0,16).join(''):''}
const TASK_PICK_SQL='CASE ABS(RANDOM() % '+TASK_MASKS.length+') '+TASK_MASKS.map((mask,i)=>'WHEN '+i+' THEN '+mask).join(' ')+' END';
const POST_MEETING_KILL_MS=10000;
function q(db,sql,...args){return db.prepare(sql).bind(...args)}
function activeSpaceEvent(r,now){return r.events_enabled&&r.event_until>now&&r.meeting_until<=now&&r.sabotage_state!=='active'&&Object.hasOwn(SPACE_EVENTS,r.event_type)?r.event_type:null}
function roomSight(p,r,now){return !p.alive?SIGHT:r.sabotage_state==='active'&&r.sabotage_type==='blackout'&&p.role==='crew'?BLACKOUT_SIGHT:activeSpaceEvent(r,now)==='dust'?DUST_SIGHT:p.specialty==='scout'&&p.scout_until>now&&p.role==='crew'?SCOUT_SIGHT:normalRoomSight(r.match_size)}
async function advanceSpaceEvent(db,p,now){
 if(!p.events_enabled||p.phase!=='playing'||p.winner||p.event_next_at<=0||p.event_next_at>now||p.meeting_until>now||p.sabotage_state==='active')return;
 const type=Math.random()<.5?'dust':'comms',until=now+SPACE_EVENTS[type].duration;
 await q(db,`UPDATE sw_rooms SET event_type=?,event_until=?,event_next_at=? WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND events_enabled=1 AND meeting_until<=? AND sabotage_state<>'active' AND event_next_at=?`,type,until,until+65000+Math.floor(Math.random()*25000),p.room_code,p.epoch,now,p.event_next_at).run();
}
function shieldBlock(db,code,epoch,now,k,t,nonce,aiNonce=null){
 const ai=aiNonce?' AND r.ai_nonce=? AND a.is_bot=1':'';
 return q(db,`UPDATE sw_players SET shield_until=0,shield_nonce=?,shield_hit_at=? WHERE id=? AND room_code=? AND role='crew' AND alive=1 AND seq=? AND shield_until>? AND (is_bot=1 OR last_seen>=?) AND EXISTS(SELECT 1 FROM sw_rooms r JOIN sw_players a ON a.room_code=r.code WHERE r.code=? AND r.epoch=? AND r.phase='playing' AND r.winner IS NULL AND r.meeting_until<=? AND a.id=? AND a.role='wolf' AND a.alive=1 AND a.seq=? AND a.kill_ready_at<=?${ai})`,nonce,now,t.id,code,t.seq,now,now-ONLINE_MS,code,epoch,now,k.id,k.seq,now,...(aiNonce?[aiNonce]:[]));
}
function grantShield(db,code,epoch,now,p,t,aiNonce=null){
 const nonce=crypto.randomUUID(),ai=aiNonce?' AND r.ai_nonce=? AND a.is_bot=1':'';
 return [
 q(db,`UPDATE sw_players SET shield_until=?,shield_nonce=?,shield_hit_at=0 WHERE id=? AND room_code=? AND seq=? AND alive=1 AND shield_until<=? AND (is_bot=1 OR last_seen>=?) AND EXISTS(SELECT 1 FROM sw_rooms r JOIN sw_players a ON a.room_code=r.code WHERE r.code=? AND r.epoch=? AND r.phase='playing' AND r.winner IS NULL AND r.advanced=1 AND r.meeting_until<=? AND a.id=? AND a.alive=1 AND a.role='crew' AND a.specialty='medic' AND a.skill_used=0 AND a.seq=?${ai})`,now+20000,nonce,t.id,code,t.seq,now,now-ONLINE_MS,code,epoch,now,p.id,p.seq,...(aiNonce?[aiNonce]:[])),
 q(db,`UPDATE sw_players SET skill_used=1 WHERE id=? AND skill_used=0 AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND shield_nonce=?)`,p.id,t.id,nonce)];
}
function winnerStatement(db,code,epoch,now){
 return q(db,`WITH stats AS (SELECT
  SUM(CASE WHEN role='wolf' AND alive=1 THEN 1 ELSE 0 END) AS wolves,
  SUM(CASE WHEN role='crew' AND alive=1 THEN 1 ELSE 0 END) AS crew,
  SUM(CASE WHEN role='crew' THEN 1 ELSE 0 END) AS crew_total,
  SUM(CASE WHEN role='crew' AND (task_mask & task_assignment)<>task_assignment THEN 1 ELSE 0 END) AS incomplete
  FROM sw_players WHERE room_code=?),
  decision AS (SELECT CASE
   WHEN sabotage_state='failed' AND sabotage_type IN ('oxygen','reactor') THEN 'critical'
   WHEN COALESCE(wolves,0)=0 AND COALESCE(crew_total,0)>0 THEN 'wolves_out'
   WHEN COALESCE(crew,0)=0 AND COALESCE(wolves,0)>0 THEN 'crew_out'
   WHEN crew_total>0 AND incomplete=0 THEN 'tasks'
   WHEN match_size>2 AND wolves>=crew AND wolves>0 THEN 'parity'
   ELSE NULL END AS reason FROM sw_rooms CROSS JOIN stats WHERE code=?)
  UPDATE sw_rooms SET winner=CASE WHEN (SELECT reason FROM decision) IN ('wolves_out','tasks') THEN 'crew' ELSE 'wolf' END,
  win_reason=(SELECT reason FROM decision),ended_at=?
  WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND match_size>0 AND (SELECT reason FROM decision) IS NOT NULL`,code,code,now,code,epoch);
}
async function expireSabotage(db,code,epoch,now){
 await db.batch([
 q(db,`UPDATE sw_rooms SET sabotage_state='failed',sabotage_ready_at=?+?,sabotage_result_at=? WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND sabotage_state='active' AND sabotage_deadline<=? AND meeting_until<=? AND (meeting_id IS NULL OR meeting_resolved=1)`,now,SABOTAGE_COOLDOWN,now,code,epoch,now,now),
 winnerStatement(db,code,epoch,now)
 ]);
}
async function resolveMeeting(db,p,now){
 // SQL computes one immutable result using only still-eligible voters and candidates.
 // Timeout/uncast votes abstain; skip or any tie results in no ejection.
 const {room_code:code,epoch,meeting_id:mid}=p;
 const [result]=await db.batch([
  q(db,`WITH valid AS (SELECT v.target_id AS target, COUNT(*) AS n FROM sw_votes v
  JOIN sw_players voter ON voter.id=v.voter_id AND voter.room_code=v.room_code AND voter.alive=1
  WHERE v.room_code=? AND v.epoch=? AND v.meeting_id=? AND (v.target_id='skip' OR EXISTS(SELECT 1 FROM sw_players t WHERE t.id=v.target_id AND t.room_code=v.room_code AND t.alive=1)) GROUP BY v.target_id),
  leaders AS (SELECT target,n FROM valid WHERE n=(SELECT MAX(n) FROM valid)),
  decision AS (SELECT CASE WHEN (SELECT COUNT(*) FROM leaders)=1 AND (SELECT target FROM leaders)<>'skip' THEN (SELECT target FROM leaders) ELSE NULL END AS target,
   CASE WHEN (SELECT COUNT(*) FROM leaders)=0 THEN 'abstain' WHEN (SELECT COUNT(*) FROM leaders)>1 THEN 'tie' WHEN (SELECT target FROM leaders)='skip' THEN 'skip' ELSE 'ejected' END AS outcome)
  UPDATE sw_rooms SET meeting_resolved=1,meeting_outcome=(SELECT outcome FROM decision),meeting_ejected=(SELECT target FROM decision),
  meeting_tally=COALESCE((SELECT json_group_object(target,n) FROM valid),'{}')
  WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND meeting_id=? AND meeting_resolved=0 AND meeting_vote_until<=?`,code,epoch,mid,code,epoch,mid,now),
  q(db,`UPDATE sw_players SET alive=0,ejected=1,boost_until=0,seq=seq+1,moved_at=? WHERE room_code=? AND alive=1 AND id=(SELECT meeting_ejected FROM sw_rooms WHERE code=? AND epoch=? AND meeting_id=? AND meeting_resolved=1 AND winner IS NULL)`,now,code,code,epoch,mid),
  winnerStatement(db,code,epoch,now)
 ]);
 return result.meta.changes>0;
}
async function snapshot(db,code,id,now,extra={}){
 // Read room, roster and bodies as one transactional snapshot, so a concurrent reset cannot mix epochs.
 const [roomResult,memberResult,bodyResult,voteResult,chatResult,characterResult]=await db.batch([
  q(db,'SELECT * FROM sw_rooms WHERE code=?',code),
  q(db,'SELECT * FROM sw_players WHERE room_code=? ORDER BY slot',code),
  q(db,`SELECT b.id,b.victim_id,b.name,b.color,b.x,b.y,b.cabin,b.reported_at,b.created_at FROM sw_bodies b JOIN sw_rooms r ON r.code=b.room_code AND r.epoch=b.epoch WHERE b.room_code=? AND r.phase='playing'`,code),
  q(db,`SELECT v.voter_id,v.target_id FROM sw_votes v JOIN sw_rooms r ON r.code=v.room_code AND r.epoch=v.epoch AND r.meeting_id=v.meeting_id WHERE v.room_code=? AND r.meeting_until>?`,code,now),
  q(db,`SELECT c.id,c.sender_id,c.name,c.text,c.created_at FROM sw_chat c JOIN sw_rooms r ON r.code=c.room_code AND r.epoch=c.epoch AND r.meeting_id=c.meeting_id WHERE c.room_code=? AND r.meeting_until>? ORDER BY c.created_at,c.id LIMIT 120`,code,now),
  q(db,"SELECT id,name,title,color,outfit,look FROM sw_character_catalog WHERE EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND character_mode=1 AND phase='lobby') ORDER BY id",code)
 ]);
 const room=roomResult.results?.[0];if(!room)return null;
 const members=memberResult.results||[],me=members.find(p=>p.id===id);if(!me)return null;
 const finished=room.phase==='playing'&&!!room.winner,playing=room.phase==='playing'&&!finished,wolf=(playing||finished)&&me.role==='wolf',alive=!!me.alive,allBodies=bodyResult.results||[];
 const activeSab=playing&&room.sabotage_state==='active',eventType=playing?activeSpaceEvent(room,now):null,radius=roomSight(me,room,now);
 const sabotage=(playing||finished&&room.win_reason==='critical')&&room.sabotage_id?{id:room.sabotage_id,type:room.sabotage_type,state:room.sabotage_state,deadline:room.sabotage_deadline,mask:room.sabotage_mask,resultAt:room.sabotage_result_at}:null;
 const reported=new Set(allBodies.filter(b=>b.reported_at>0).map(b=>b.victim_id));
 const roster=members.map(p=>({id:p.id,name:p.name,color:p.color,outfit:outfitOf(p.outfit),look:p.character_id!=null?validLook(p.appearance_style):p.is_bot?botLook(p.slot):validLook(p.appearance_style),characterId:p.character_id??null,avatar:p.platform_avatar??null,ready:!!p.ready,bot:!!p.is_bot,online:!!(p.is_bot||p.last_seen>=now-ONLINE_MS),host:p.id===room.host_id,reported:reported.has(p.id)||!!p.ejected,...((playing&&room.meeting_until>now)||finished?{alive:!!p.alive}:{}),...(finished?{role:p.role,specialty:p.specialty}:{})}));
 // Never send a living crew member the identities of wolves or positions of ghosts/hidden players.
 const players=playing?members.filter(p=>p.id!==me.id&&(p.is_bot||p.last_seen>=now-ONLINE_MS)&&(p.alive||!alive)&&lineVisible(me.x,me.y,p.x,p.y,null,radius)).map(p=>({id:p.id,name:p.name,color:p.color,outfit:outfitOf(p.outfit),look:p.character_id!=null?validLook(p.appearance_style):p.is_bot?botLook(p.slot):validLook(p.appearance_style),characterId:p.character_id??null,x:p.x,y:p.y,face:p.face,seq:p.seq,ghost:!p.alive,...(wolf&&p.role==='wolf'?{ally:true}:{})})): [];
 const bodies=(playing?allBodies:[]).filter(b=>!b.reported_at&&lineVisible(me.x,me.y,b.x,b.y,null,radius)).map(b=>({id:b.id,name:b.name,color:b.color,x:b.x,y:b.y,cabin:b.cabin,createdAt:b.created_at}));
 const votes=voteResult.results||[],eligible=members.filter(p=>p.alive),votedSet=new Set(votes.map(v=>v.voter_id));
 const stage=room.meeting_resolved?'result':now<room.meeting_discuss_until?'discussion':'voting';
 const meeting=playing&&room.meeting_id&&room.meeting_until>now?{id:room.meeting_id,until:room.meeting_until,stage,stageUntil:stage==='discussion'?room.meeting_discuss_until:stage==='voting'?room.meeting_vote_until:room.meeting_until,reporter:room.meeting_reporter,victim:room.meeting_victim,cabin:room.meeting_room,
  voted:eligible.filter(p=>votedSet.has(p.id)).length,eligible:eligible.length,myVote:votes.find(v=>v.voter_id===id)?.target_id??null,voters:eligible.map(p=>({id:p.id,voted:votedSet.has(p.id)})),
  chat:(chatResult.results||[]).map(c=>({id:c.id,senderId:c.sender_id,name:c.name,text:c.text})),
  result:room.meeting_resolved?{outcome:room.meeting_outcome,ejectedId:room.meeting_ejected,tally:JSON.parse(room.meeting_tally||'{}')}:null}:null;
 const roundStart=Number(room.round_started_at)||0,firstKill=allBodies.reduce((min,b)=>Math.min(min,b.created_at),Infinity);
 const secondsSinceStart=at=>roundStart>0&&Number.isFinite(at)&&at>=roundStart?Math.round((at-roundStart)/1000):null;
 const result=finished?{winner:room.winner,reason:room.win_reason,endedAt:room.ended_at,ejectedId:room.meeting_ejected,balance:{durationSeconds:secondsSinceStart(room.ended_at),kills:allBodies.length,firstKillSeconds:secondsSinceStart(firstKill)}}:null;
 const countBits=mask=>tasks.reduce((sum,_,i)=>sum+((mask>>i)&1),0);
 const crewMembers=members.filter(p=>p.role==='crew');
 const stationFaults=stationFaultMask(crewMembers);
 const taskTotal=crewMembers.reduce((sum,p)=>sum+countBits(p.task_assignment),0),taskDone=crewMembers.reduce((sum,p)=>sum+countBits(p.task_mask&p.task_assignment),0);
 const {monitorRequested,...publicExtra}=extra;
 const monitor=monitorRequested===true&&playing&&alive&&!meeting&&eventType!=='comms'&&!(activeSab&&room.sabotage_type==='blackout')&&lineVisible(me.x,me.y,MONITOR_TERMINAL.x,MONITOR_TERMINAL.y,null,1.35)?
 MONITOR_ZONES.map(z=>({name:z.name,signals:members.filter(p=>p.alive&&(p.is_bot||p.last_seen>=now-ONLINE_MS)&&lineVisible(z.x,z.y,p.x,p.y,null,MONITOR_RADIUS)).map(p=>({name:p.name,color:p.color,u:Math.round((p.x-z.x)/MONITOR_RADIUS*100),v:Math.round((p.y-z.y)/MONITOR_RADIUS*100)}))})):null;
 const signals=playing&&alive&&!meeting&&room.quick_signals?members.filter(p=>p.alive&&(p.is_bot||p.last_seen>=now-ONLINE_MS)&&p.signal_at>now-SIGNAL_MS&&Object.hasOwn(QUICK_SIGNALS,p.signal_kind)&&(QUICK_SIGNALS[p.signal_kind].wolf?wolf&&p.role==='wolf':p.id===id||lineVisible(me.x,me.y,p.x,p.y,null,Math.min(radius,5.5)))).sort((a,b)=>b.signal_at-a.signal_at).slice(0,5).map(p=>({senderId:p.id,name:p.name,kind:p.signal_kind,at:p.signal_at,...(QUICK_SIGNALS[p.signal_kind].wolf?{cabin:p.signal_room,target:p.signal_target_name||null}:{})})):[];
 const allies=wolf?members.filter(p=>p.id!==me.id&&p.role==='wolf').map(p=>({id:p.id,name:p.name,color:p.color})):[];
 return {ok:true,mapVersion:'remake-beta1',serverNow:now,room:{code,capacity:room.capacity,characterMode:!!room.character_mode,characters:characterResult.results||[],settings:{difficulty:room.ai_difficulty,wolves:room.wolf_count,discuss:room.discuss_ms/1000,vote:room.vote_ms/1000,kill:room.kill_ms/1000},rules:{advanced:!!room.advanced,events:!!room.events_enabled},mobility:!!room.mobility,expert:!!room.expert,quickSignals:!!room.quick_signals,event:eventType?{type:eventType,until:room.event_until}:null,phase:finished?'finished':room.phase,normalSight:normalRoomSight(room.match_size||members.length),epoch:room.epoch,hostId:room.host_id,roster,meeting,sabotage,result,stationFaults:playing||finished?stationFaults:null,taskProgress:playing||finished?{done:taskDone,total:taskTotal}:null},me:{id:me.id,name:me.name,color:me.color,outfit:outfitOf(me.outfit),look:validLook(me.appearance_style),characterId:me.character_id??null,ready:!!me.ready,x:me.x,y:me.y,face:me.face,seq:me.seq,tasks:me.task_mask,assignment:playing||finished?me.task_assignment:0,host:me.id===room.host_id,role:playing||finished?me.role:'none',alive:playing||finished?alive:true,emergencyUsed:!!me.emergency_used,killReadyAt:wolf?me.kill_ready_at:0,sabotageReadyAt:wolf?room.sabotage_ready_at:0,sightRadius:radius,specialty:playing||finished?me.specialty:'none',skillUsed:me.skill_used,shieldUntil:playing?me.shield_until:0,shieldHitAt:playing?me.shield_hit_at:0,boostUntil:playing&&alive&&room.mobility?me.boost_until:0,boostReadyAt:playing&&room.mobility?me.boost_ready_at:0,scoutUntil:playing&&alive?me.scout_until:0,signalReadyAt:playing?me.signal_at+SIGNAL_COOLDOWN:0,ghostMask:(playing||finished)&&!alive?me.ghost_mask:0,personalStats:playing||finished?{tasks:countBits(me.task_mask&me.task_assignment),kills:me.kills_done,reports:me.reports_done,ghosts:ghostCount(me.ghost_mask)}:null},players,bodies,allies,monitor,signals,...publicExtra};

}
async function trimLobby(db,code,now){
 // A disconnected host has a grace interval; another active pilot can then take over.
 await db.batch([
 q(db,`UPDATE sw_rooms SET host_id=COALESCE((SELECT id FROM sw_players WHERE room_code=? AND is_bot=0 AND last_seen>=? ORDER BY joined_at,slot LIMIT 1),host_id) WHERE code=? AND NOT EXISTS(SELECT 1 FROM sw_players WHERE id=sw_rooms.host_id AND last_seen>=?)`,code,now-ONLINE_MS,code,now-SEAT_GRACE),
 q(db,`DELETE FROM sw_players WHERE room_code=? AND is_bot=0 AND last_seen<? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='lobby' AND host_id<>sw_players.id)`,code,now-SEAT_GRACE,code)
 ]);
}
async function auth(db,request){
 const token=request.headers.get('x-player-token')||'';
 if(!TOKEN_RE.test(token))return null;
 const digest=await hashToken(token);
 return q(db,'SELECT p.*,r.phase,r.capacity,r.host_id,r.epoch,r.character_mode,r.meeting_until,r.round_nonce,r.sabotage_state,r.sabotage_deadline,r.sabotage_type,r.sabotage_id,r.sabotage_mask,r.sabotage_ready_at,r.match_size,r.winner,r.meeting_id,r.meeting_discuss_until,r.meeting_vote_until,r.meeting_resolved,r.discuss_ms,r.vote_ms,r.kill_ms,r.ai_tick_at,r.advanced,r.events_enabled,r.event_type,r.event_until,r.event_next_at,r.mobility,r.expert,r.quick_signals,(SELECT last_seen FROM sw_players h WHERE h.id=r.host_id) AS host_last_seen,CASE WHEN r.phase=\'lobby\' THEN (SELECT MIN(last_seen) FROM sw_players member WHERE member.room_code=r.code AND member.is_bot=0 AND member.id<>r.host_id) END AS lobby_oldest_seen,EXISTS(SELECT 1 FROM sw_players bot WHERE bot.room_code=r.code AND bot.is_bot=1) AS has_bots FROM sw_players p JOIN sw_rooms r ON p.room_code=r.code WHERE p.token_hash=? AND p.is_bot=0',digest).first();
}
// Use identical collision sampling and exact endpoints on both client and Worker.
function segFree(ax,ay,bx,by){return SWNavigation.clearSegment(ax,ay,bx,by)}
function validateTrail(p,trail,now){
 if(!Array.isArray(trail)||trail.length>40)return null;
 let x=p.x,y=p.y,dist=0;
 for(const v of trail){if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)||!isFree(v.x,v.y))return null;const d=Math.hypot(v.x-x,v.y-y);if(d>1.5)return null;dist+=d;if(!segFree(x,y,v.x,v.y)&&!(segFree(x,y,v.x,y)&&segFree(v.x,y,v.x,v.y)))return null;x=v.x;y=v.y}
 // Client predicts movement, but cannot jump or exceed a bounded elapsed-time allowance.
 const elapsed=Math.max(.12,Math.min(1.7,(now-p.moved_at)/1000));
 const overlap=p.mobility&&p.alive?Math.max(0,Math.min(now,p.boost_until)-Math.max(p.moved_at,now-1700,p.boost_from))/1000:0;
 const allowed=Math.min(7+(BOOST_SPEED-WALK_SPEED)*overlap,WALK_SPEED*elapsed+(BOOST_SPEED-WALK_SPEED)*overlap+.55);
 return dist<=allowed?{x,y}:null;
}
// Chat and AI seat operations can be retried as identical logical mutations.
async function actionOperation(p,b){
 if(!['chat','addBot','fillBots'].includes(b.action)||b.requestId===undefined)return null;
 if(typeof b.requestId!=='string'||!REQUEST_ID_RE.test(b.requestId)||b.epoch!==p.epoch)return false;
 const requestId=b.requestId.toLowerCase(),scope=[p.room_code,p.epoch,p.id,requestId,b.action],hash=await hashToken(JSON.stringify(scope));
 const entityId=hash.slice(0,8)+'-'+hash.slice(8,12)+'-'+hash.slice(12,16)+'-'+hash.slice(16,20)+'-'+hash.slice(20,32);
 const fingerprint=await hashToken(JSON.stringify(b.action==='chat'?[b.meetingId,b.text]:[]));
 return {code:p.room_code,epoch:p.epoch,player:p.id,requestId,action:b.action,entityId,fingerprint};
}
function receipt(db,op){return q(db,'SELECT action,fingerprint FROM sw_action_receipts WHERE room_code=? AND epoch=? AND player_id=? AND request_id=?',op.code,op.epoch,op.player,op.requestId).first()}
function receiptMatches(row,op){return !!row&&row.action===op.action&&row.fingerprint===op.fingerprint}
function receiptInsert(db,op,table){ // table is supplied only by the two internal mutation handlers
 const entityCheck=table==='bot'?'SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND is_bot=1':'SELECT 1 FROM sw_chat WHERE id=? AND room_code=? AND epoch=? AND sender_id=?';
 return q(db,`INSERT OR IGNORE INTO sw_action_receipts(room_code,epoch,player_id,request_id,action,fingerprint) SELECT ?,?,?,?,?,? WHERE EXISTS(${entityCheck}) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND epoch=?) AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=?)`,op.code,op.epoch,op.player,op.requestId,op.action,op.fingerprint,op.entityId,op.code,...(table==='bot'?[]:[op.epoch,op.player]),op.code,op.epoch,op.player,op.code)
}
const receiptAbsent=" AND NOT EXISTS(SELECT 1 FROM sw_action_receipts WHERE room_code=? AND epoch=? AND player_id=? AND request_id=?)";
const receiptArgs=op=>op?[op.code,op.epoch,op.player,op.requestId]:[];
function spawnSlotRows(){return SPAWN_POINTS.map(([x,y],i)=>`(${i},${x},${y},'${CREW_COLORS[i]}')`).join(',')}
// New clients retain a cryptographically random entry token before sending a request.
 // Its existing unique hash also makes create/join retry-safe without a new table.
async function recoverEntry(db,token,requestedCode,now){
 if(!token)return null;
 const digest=await hashToken(token),member=await q(db,'SELECT id,room_code FROM sw_players WHERE token_hash=? AND is_bot=0',digest).first();
 if(!member)return null;if(requestedCode&&requestedCode!==member.room_code)return fail('此連線已屬於另一個房間',409,'entry_conflict');
 await q(db,'UPDATE sw_players SET last_seen=MAX(last_seen,?) WHERE id=?',now,member.id).run();
 const state=await snapshot(db,member.room_code,member.id,now,{token});return state?json(state):null;
}
async function lobbyPassword(value,salt){
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:120000,hash:'SHA-256'},k,256);
 return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
async function listPlatformRooms(db,now){
 const r=await q(db,`SELECT r.code,r.capacity,r.phase,r.created_at, m.title,m.password_hash IS NOT NULL AS private, p.name AS host,m.id AS roomId117,p.platform_avatar AS hostAvatar,
 (SELECT count(*) FROM sw_players WHERE room_code=r.code) AS count
 FROM sw_lobby_meta m JOIN sw_rooms r ON r.code=m.code JOIN sw_players p ON p.id=r.host_id
 WHERE EXISTS(SELECT 1 FROM sw_players WHERE room_code=r.code AND is_bot=0 AND last_seen>=?) ORDER BY r.created_at DESC LIMIT 50`,now-SEAT_GRACE).all();
 return json({ok:true,version:'1.1.0-remake-beta1',release:'1.1.0-remake-final',rooms:r.results.map(x=>({game:'spacewolves',code:x.code,capacity:x.capacity,phase:x.phase,name:x.title,private:!!x.private,host:x.host,hostAvatar:x.hostAvatar,roomId117:x.roomId117,count:x.count}))});
}
async function createRoom(db,b,now,entryToken=null,publicMode=false){
 const name=nameOf(b.name),cap=Number(b.capacity);if(!name||!Number.isInteger(cap)||cap<2||cap>15)return fail('請輸入暱稱與 2–15 人房間上限');
 const recovered=await recoverEntry(db,entryToken,null,now);if(recovered)return recovered;
 const listed=b.platform===true;
 const title=typeof b.title==='string'?Array.from(b.title.trim().replace(/[\u0000-\u001f\u007f]/g,'')).slice(0,40).join(''):'';
 if(listed&&(!title||typeof b.private!=='boolean'||b.private&&(typeof b.password!=='string'||!b.password.trim()||b.password.length>64)))return fail('請輸入房名及有效的私人房密碼');
 const salt=listed&&b.private?crypto.randomUUID():null, passwordHash=salt?await lobbyPassword(b.password,salt):null;
 const avatar=typeof b.avatar==='string'&&/^[A-Za-z0-9_:-]{1,64}$/.test(b.avatar)?b.avatar:null;
 const id=crypto.randomUUID(),token=entryToken||crypto.randomUUID(),digest=await hashToken(token),[x,y]=SPAWN_POINTS[0];
 // Keep temporary rooms bounded; active rooms survive as long as a member is present.
 const idle=publicMode?PUBLIC_IDLE_MS:21600000;
 await q(db,`DELETE FROM sw_rooms WHERE created_at<? AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=sw_rooms.code AND is_bot=0 AND last_seen>=?)`,now-idle,now-idle).run();
 // Abandoned single-human waiting rooms release public capacity earlier.
 // Never expire a room merely because it is old; check every human's last seen.
 if(publicMode)await q(db,`DELETE FROM sw_rooms WHERE phase='lobby' AND created_at<? AND
  (SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code AND is_bot=0)<=1 AND
  NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=sw_rooms.code AND is_bot=0 AND last_seen>=?)`,now-PUBLIC_SOLO_LOBBY_IDLE_MS,now-PUBLIC_SOLO_LOBBY_IDLE_MS).run();
 for(let i=0;i<6;i++){const code=roomCode();
  if(await q(db,'SELECT code FROM sw_rooms WHERE code=?',code).first())continue;
  try{const [created,seat]=await db.batch([
    q(db,`INSERT INTO sw_rooms(code,host_id,capacity,phase,epoch,created_at,character_mode)
      SELECT ?,?,?,'lobby',0,?,1 WHERE ?=0 OR (SELECT COUNT(*) FROM sw_rooms)<?`,code,id,cap,now,publicMode?1:0,PUBLIC_ROOM_LIMIT),
    q(db,`INSERT INTO sw_players(id,room_code,token_hash,slot,name,color,ready,x,y,spawn_x,spawn_y,last_seen,moved_at,joined_at,outfit,platform_avatar,appearance_style)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=?)`,id,code,digest,0,name,CREW_COLORS[0],1,x,y,x,y,now,now,now,outfitOf(b.outfit),avatar,validLook(b.look),code,id),
    ...(listed?[q(db,`INSERT INTO sw_lobby_meta(code,id,title,password_salt,password_hash,avatar) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=?)`,code,crypto.randomUUID(),title,salt,passwordHash,avatar,code,id)]:[])
   ]);
   if(!created.meta.changes){const existing=await recoverEntry(db,entryToken,null,now);return existing||fail('目前公開房間已達上限，請稍候或加入朋友的房間',429,'room_limit')}
   if(!seat.meta.changes)throw Error('Space Wolves seat allocation missing');
   return json(await snapshot(db,code,id,now,{token}));}
  catch(e){const existing=await recoverEntry(db,entryToken,null,now);if(existing)return existing;if(String(e).includes('sw_rooms.code'))continue;throw e}
 }
 return fail('房號產生失敗，請稍後再試',503);
}
async function joinRoom(db,b,now,entryToken=null){
 const code=typeof b.code==='string'?b.code.trim().toUpperCase():'',name=nameOf(b.name);
 if(!ROOM_RE.test(code)||!name)return fail('請輸入六碼房號及暱稱');
 const recovered=await recoverEntry(db,entryToken,code,now);if(recovered)return recovered;
 await trimLobby(db,code,now);
 const room=await q(db,'SELECT * FROM sw_rooms WHERE code=?',code).first();
 if(!room||room.phase!=='lobby'){const existing=await recoverEntry(db,entryToken,code,now);if(existing)return existing;return !room?fail('找不到這個房間',404,'room_missing'):fail('遊戲已開始，暫時不能加入',409)}
 const meta=await q(db,'SELECT id,password_salt,password_hash FROM sw_lobby_meta WHERE code=?',code).first();
 if(b.roomId117&&meta?.id!==b.roomId117)return fail('房間已變更，請重新選擇',409);
 if(meta?.password_hash&&(typeof b.password!=='string'||b.password.length>64||await lobbyPassword(b.password,meta.password_salt)!==meta.password_hash))return fail('房間密碼錯誤',403,'wrong_password');
 const id=crypto.randomUUID(),token=entryToken||crypto.randomUUID(),digest=await hashToken(token);
 // Allocation and capacity check are part of the same write. Concurrent joining cannot overfill.
 let result;try{result=await q(db,`WITH slots(slot,x,y,color) AS (VALUES ${spawnSlotRows()})
 INSERT INTO sw_players(id,room_code,token_hash,slot,name,color,ready,x,y,spawn_x,spawn_y,last_seen,moved_at,joined_at,outfit,platform_avatar,appearance_style)
 SELECT ?,r.code,?,s.slot,?,s.color,0,s.x,s.y,s.x,s.y,?,?,?,?,?,? FROM sw_rooms r CROSS JOIN slots s
 WHERE r.code=? AND r.phase='lobby' AND s.slot<r.capacity AND NOT EXISTS(SELECT 1 FROM sw_players p WHERE p.room_code=r.code AND p.slot=s.slot) ORDER BY s.slot LIMIT 1`,id,digest,name,now,now,now,outfitOf(b.outfit),typeof b.avatar==='string'&&/^[A-Za-z0-9_:-]{1,64}$/.test(b.avatar)?b.avatar:null,validLook(b.look),code).run()}catch(e){const existing=await recoverEntry(db,entryToken,code,now);if(existing)return existing;throw e}
 if(!result.meta.changes){const existing=await recoverEntry(db,entryToken,code,now);return existing||fail('房間已滿或已開始',409)}
 return json(await snapshot(db,code,id,now,{token}));
}
export function makeHandler(assets, clock=()=>Date.now()){
 return {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(path==='/api/health'){
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  let ready=false;
  try{ready=!!env?.DB&&(await q(env.DB,'SELECT 1 AS ready').first())?.ready===1}catch{}
  const result=json({version:'1.1.0-remake-beta1',release:'1.1.0-remake-final',status:ready?'ready':'unavailable'},ready?200:503);
  return request.method==='HEAD'?new Response(null,{status:result.status,headers:result.headers}):result;
 }
 if(path!=='/api/room'){
  const asset=assets[path==='/'?'/index.html':path];if(!asset)return new Response('Not found',{status:404});
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
  return new Response(request.method==='HEAD'?null:asset.base64?Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0)):asset.body,{headers:{'content-type':asset.type,'cache-control':path==='/'||path==='/index.html'?'no-store':'public,max-age=120','x-content-type-options':'nosniff'}});
 }
 if(request.method!=='POST')return fail('請使用 POST',405);
 const origin=request.headers.get('origin');if((origin&&origin!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')return fail('來源不符',403);
 if(!env?.DB)return fail('連線伺服器尚未準備完成',503);
 try{
  const bodyText=await request.text();if(bodyText.length>14000)return fail('請求太大',413);
  let b;try{b=JSON.parse(bodyText)}catch{return fail('請求格式錯誤')}
  if(!b||typeof b!=='object'||Array.isArray(b))return fail('請求格式錯誤');
  if(b.mapVersion!=='remake-beta1')return fail('地圖版本不相容',409,'wrong_version');
  const db=env.DB,now=clock(),publicMode=env.PUBLIC_MODE===true;
  if(b.action==='list')return await listPlatformRooms(db,now);
  if(b.action==='create'||b.action==='join'){
   const token=request.headers.get('x-player-token');
   if((publicMode&&!token)||(token&&!REQUEST_ID_RE.test(token)))return fail('無效的入房憑證',400,'entry_token_required');
   return b.action==='create'?await createRoom(db,b,now,token,publicMode):await joinRoom(db,b,now,token);
  }
  let p=await auth(db,request);if(!p)return fail('房間連線已失效，請重新加入',401,'session_expired');
  // An older round cannot safely acquire hidden identities mid-match. Return only such legacy rounds to lobby.
  if(p.phase==='playing'&&(!p.round_nonce||!p.match_size)){
   await db.batch([
    q(db,`UPDATE sw_players SET role='crew',alive=1,kill_ready_at=0,ready=CASE WHEN id=(SELECT host_id FROM sw_rooms WHERE code=?) THEN 1 ELSE 0 END,x=spawn_x,y=spawn_y,task_mask=0,seq=seq+1,moved_at=? WHERE room_code=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND (round_nonce IS NULL OR match_size=0))`,p.room_code,now,p.room_code,p.room_code),
    q(db,`UPDATE sw_rooms SET phase='lobby',epoch=epoch+1,meeting_until=0,meeting_id=NULL,round_nonce=NULL WHERE code=? AND phase='playing' AND (round_nonce IS NULL OR match_size=0)`,p.room_code)
   ]);p=await auth(db,request);if(!p)return fail('房間連線已失效',401,'session_expired');
  }
  const code=p.room_code,id=p.id;
  if(p.phase==='playing'&&!p.winner&&p.meeting_id&&!p.meeting_resolved&&p.meeting_vote_until<=now){await resolveMeeting(db,p,now);p=await auth(db,request);if(!p)return fail('房間連線已失效',401,'session_expired')}
  if(p.phase==='playing'&&!p.winner&&p.sabotage_state==='active'&&p.sabotage_deadline<=now&&p.meeting_until<=now){await expireSabotage(db,code,p.epoch,now);p=await auth(db,request);if(!p)return fail('房間連線已失效',401,'session_expired')}
  // Legacy callers may omit the epoch only for lobby/administrative requests.
  if(['appearance','selectCharacter','ready','addBot','fillBots','removeBot','settings','rules','capacity','start','return'].includes(b.action)&&b.epoch!==undefined&&b.epoch!==p.epoch)return fail('回合已更新，請重新確認',409,'stale_epoch');
  if(b.action==='fillBots'&&b.requestId===undefined)return fail('缺少補滿電腦的操作識別',400);
  const op=await actionOperation(p,b);if(op===false)return fail('無效操作識別或回合已更新',409,'stale_epoch');
  if(op){const prior=await receipt(db,op);if(prior){if(!receiptMatches(prior,op))return fail('操作識別已使用',409,'request_conflict');const current=await snapshot(db,code,id,now,{confirmedRequest:op.requestId});return current?json(current):fail('房間已結束',401,'session_expired')}}
  if(p.winner&&!['sync','return','leave'].includes(b.action))return fail('這場對局已結束',409,'round_finished');

  if(b.action==='sync'){
   let corrected=false,moved=false;
   if(p.phase==='playing'&&!p.winner&&p.meeting_until<=now&&b.epoch===p.epoch&&Array.isArray(b.trail)&&b.trail.length){
    const seq=Number(b.seq);const dest=Number.isSafeInteger(seq)&&seq>p.seq?validateTrail(p,b.trail,now):null;
    if(dest){const res=await q(db,'UPDATE sw_players SET x=?,y=?,face=?,seq=?,last_seen=MAX(last_seen,?),moved_at=? WHERE id=? AND seq=? AND moved_at<=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase=\'playing\' AND winner IS NULL AND epoch=? AND meeting_until<=?)',dest.x,dest.y,b.face===-1?-1:1,seq,now,now,id,p.seq,now,code,p.epoch,now).run();moved=!!res.meta.changes;corrected=!moved}
    else corrected=true;
   }else if(p.phase==='playing'&&(b.epoch!==p.epoch||(p.meeting_until>now&&Array.isArray(b.trail)&&b.trail.length)))corrected=true;
   if(!moved&&now-p.last_seen>1800)await q(db,'UPDATE sw_players SET last_seen=MAX(last_seen,?) WHERE id=?',now,id).run();
   // Healthy rooms need no housekeeping writes. Only stale human seats or hosts
   // trigger the transactional grace-period logic (which still rechecks current rows).
   if(p.host_last_seen==null||now-p.host_last_seen>SEAT_GRACE||p.phase==='lobby'&&p.lobby_oldest_seen!=null&&now-p.lobby_oldest_seen>SEAT_GRACE)await trimLobby(db,code,now);
   await advanceSpaceEvent(db,p,now);
   if(p.phase==='playing'&&!p.winner&&p.has_bots&&now-p.ai_tick_at>=AI_INTERVAL)await advanceBots(db,code,p.epoch,now);
   let confirmedRequest=null;if(typeof b.checkRequestId==='string'&&REQUEST_ID_RE.test(b.checkRequestId)){const rid=b.checkRequestId.toLowerCase();const confirmed=await q(db,'SELECT 1 AS ok FROM sw_action_receipts a JOIN sw_rooms r ON r.code=a.room_code AND r.epoch=a.epoch WHERE a.room_code=? AND a.player_id=? AND a.request_id=?',code,id,rid).first();if(confirmed)confirmedRequest=rid}
   const current=await snapshot(db,code,id,now,{corrected,monitorRequested:b.monitor===true&&b.epoch===p.epoch,...(confirmedRequest?{confirmedRequest}:{})});return current?json(current):fail('房間已結束',401,'session_expired');
  }
  if(b.action==='selectCharacter'){
   if(!p.character_mode||p.phase!=='lobby')return fail('只能在新版等待室選擇角色',409);
   if(b.epoch!==p.epoch)return fail('回合已更新，請重新確認',409,'stale_epoch');
   if(!Number.isInteger(b.characterId)||b.characterId<0||b.characterId>14||!Number.isInteger(b.expectedCharacterId))return fail('未知的角色或選角狀態');
   const target=b.characterId,old=p.character_id;
   if(old===target){const current=await snapshot(db,code,id,now);return current?json(current):fail('房間已結束',401,'session_expired')}
   if(old==null||b.expectedCharacterId!==old)return fail('你的角色已更新，請重新選擇',409,'character_stale');
   const owner=await q(db,'SELECT id,is_bot FROM sw_players WHERE room_code=? AND character_id=?',code,target).first();
   if(owner&&!owner.is_bot)return fail('此角色已被其他玩家選擇',409,'character_taken');
   const guard=" AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='lobby' AND character_mode=1 AND epoch=?)";
   if(owner){
    // Temporarily release only the verified AI seat inside one transaction, then swap.
    const [released,changed,reassigned]=await db.batch([
     q(db,"UPDATE sw_players SET character_id=NULL WHERE id=? AND room_code=? AND is_bot=1 AND character_id=?"+guard+" AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND is_bot=0 AND character_id=?)",owner.id,code,target,code,p.epoch,id,code,old),
     q(db,"UPDATE sw_players SET character_id=?,last_seen=MAX(last_seen,?) WHERE id=? AND room_code=? AND character_id=? AND is_bot=0"+guard+" AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND is_bot=1 AND character_id IS NULL) AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND character_id=?)",target,now,id,code,old,code,p.epoch,owner.id,code,code,target),
     q(db,"UPDATE sw_players SET character_id=? WHERE id=? AND room_code=? AND is_bot=1 AND character_id IS NULL"+guard+" AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND character_id=?)",old,owner.id,code,code,p.epoch,id,code,target)
    ]);
    if(!released.meta.changes||!changed.meta.changes||!reassigned.meta.changes)return fail('角色已更新，請重新選擇',409,'character_taken');
   }else{
    const changed=await q(db,"UPDATE sw_players SET character_id=?,last_seen=MAX(last_seen,?) WHERE id=? AND room_code=? AND character_id=? AND is_bot=0"+guard+" AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND character_id=?)",target,now,id,code,old,code,p.epoch,code,target).run();
    if(!changed.meta.changes)return fail('角色已被其他玩家選擇或房間已更新',409,'character_taken');
   }
  }else if(b.action==='appearance'){
   if(p.character_mode)return fail('新版房間使用角色專屬外觀，請使用選擇角色',409,'fixed_character');
   if(p.phase!=='lobby')return fail('對局開始後不能更換裝扮',409);
   if(typeof b.outfit!=='string'||!Object.hasOwn(OUTFITS,b.outfit))return fail('未知的頭盔配件');
   if(b.look!==undefined&&(typeof b.look!=='string'||!LOOK_PATTERN.test(b.look)))return fail('未知的角色外觀');
   const changed=await q(db,`UPDATE sw_players SET outfit=?,appearance_style=COALESCE(?,appearance_style),last_seen=MAX(last_seen,?) WHERE id=? AND is_bot=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='lobby' AND epoch=?)`,b.outfit,b.look??null,now,id,code,p.epoch).run();
   if(!changed.meta.changes)return fail('房間狀態已變更',409);
  }else if(b.action==='ready'){
   if(p.phase!=='lobby')return fail('遊戲已開始',409);
   const changed=await q(db,'UPDATE sw_players SET ready=?,last_seen=MAX(last_seen,?) WHERE id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase=\'lobby\' AND epoch=?)',b.ready===true?1:0,now,id,code,p.epoch).run();if(!changed.meta.changes)return fail('房間狀態已變更',409);
  }else if(b.action==='addBot'||b.action==='fillBots'||b.action==='removeBot'||b.action==='settings'){
   if(p.host_id!==id)return fail('只有房主能調整房間',403);
   if(p.phase!=='lobby')return fail('只能在等待室調整',409);
   const changed=await configureRoom(db,p,b,now,op);if(changed)return changed;
  }else if(b.action==='capacity'){
   if(p.host_id!==id)return fail('只有房主能調整房間',403);
   const n=Number(b.capacity);
   if(!Number.isInteger(n)||n<2||n>15||p.phase!=='lobby'||(p.advanced&&n<6)||(p.expert&&n<8)||p.wolf_count>maxWolfSeats(n))return fail('人數上限與現有規則不相容',409);
   const changed=await q(db,`UPDATE sw_rooms SET capacity=? WHERE code=? AND host_id=? AND phase='lobby' AND epoch=? AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND slot>=?)`,n,code,id,p.epoch,code,n).run();
   if(!changed.meta.changes)return fail('請先移除超過新上限的席位',409);
  }else if(b.action==='rules'){
   if(p.host_id!==id)return fail('只有房主能調整房間',403);
   if(p.phase!=='lobby'||typeof b.advanced!=='boolean'||typeof b.events!=='boolean'||(b.mobility!==undefined&&typeof b.mobility!=='boolean')||(b.expert!==undefined&&typeof b.expert!=='boolean')||(b.quickSignals!==undefined&&typeof b.quickSignals!=='boolean'))return fail('設定不合法或對局已開始',409);
   if(b.expert&&(!b.advanced||p.capacity<8))return fail('擴充職業需要至少 8 個座位及特殊職業模式',409);
   if(b.advanced&&p.capacity<6)return fail('特殊職業模式需要至少 6 個座位',409);
   const changed=await q(db,`UPDATE sw_rooms SET advanced=?,events_enabled=?,mobility=COALESCE(?,mobility),expert=CASE WHEN ?=0 THEN 0 ELSE COALESCE(?,expert) END,quick_signals=COALESCE(?,quick_signals) WHERE code=? AND host_id=? AND phase='lobby' AND epoch=?`,+b.advanced,+b.events,b.mobility===undefined?null:+b.mobility,+b.advanced,b.expert===undefined?null:+b.expert,b.quickSignals===undefined?null:+b.quickSignals,code,id,p.epoch).run();if(!changed.meta.changes)return fail('房間狀態已變更',409);
  }else if(b.action==='start'){
   if(p.host_id!==id)return fail('只有房主能開始',403);
   await trimLobby(db,code,now);const nonce=crypto.randomUUID();
   // The unique nonce makes the second statement conditional on this exact successful start.
   const [r]=await db.batch([
    q(db,`UPDATE sw_rooms SET phase='playing',epoch=epoch+1,round_nonce=?,round_started_at=?,event_type=NULL,event_until=0,event_next_at=CASE WHEN events_enabled=1 THEN ?+65000 ELSE 0 END,ai_tick_at=?,ai_nonce=NULL,match_size=(SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code),winner=NULL,win_reason=NULL,ended_at=0,meeting_discuss_until=0,meeting_vote_until=0,meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL,sabotage_id=NULL,sabotage_type=NULL,sabotage_state='idle',sabotage_deadline=0,sabotage_mask=0,sabotage_result_at=0,sabotage_ready_at=?,meeting_until=0,meeting_id=NULL,meeting_reporter=NULL,meeting_victim=NULL,meeting_room=NULL WHERE code=? AND phase='lobby' AND host_id=? AND epoch=? AND (SELECT COUNT(*) FROM sw_players WHERE room_code=?)>=2 AND (advanced=0 OR (SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code)>=6) AND (expert=0 OR (SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code)>=8) AND (wolf_count=0 OR wolf_count<=MAX(1,((SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code)-1)/2)) AND (wolf_count<>4 OR (SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code)=15) AND (NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=sw_rooms.code AND is_bot=1) OR (SELECT COUNT(*) FROM sw_players WHERE room_code=sw_rooms.code)>=4) AND (character_mode=0 OR NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=sw_rooms.code AND character_id IS NULL)) AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND (ready=0 OR (is_bot=0 AND last_seen<?)))`,nonce,now,now,now,now+SABOTAGE_INITIAL,code,id,p.epoch,code,code,now-ONLINE_MS),
    q(db,`UPDATE sw_players SET role=CASE WHEN id IN (SELECT id FROM sw_players WHERE room_code=? ORDER BY RANDOM() LIMIT (SELECT CASE WHEN r.wolf_count>0 THEN r.wolf_count WHEN COUNT(*)>=11 THEN 3 WHEN COUNT(*)>=7 THEN 2 ELSE 1 END FROM sw_players JOIN sw_rooms r ON r.code=sw_players.room_code WHERE room_code=?)) THEN 'wolf' ELSE 'crew' END,specialty='none',skill_used=0,ghost_mask=0,kills_done=0,reports_done=0,scout_until=0,signal_kind=NULL,signal_at=0,signal_room=NULL,signal_target=NULL,signal_target_name=NULL,shield_until=0,shield_nonce=NULL,shield_hit_at=0,boost_from=0,boost_until=0,boost_ready_at=0,alive=1,ejected=0,emergency_used=0,kill_ready_at=?,ai_goal='',ai_work_at=0,ai_suspect=NULL,ai_evidence_at=0,task_mask=0,task_assignment=${TASK_PICK_SQL},x=spawn_x,y=spawn_y,seq=seq+1,moved_at=? WHERE room_code=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND round_nonce=?)`,code,code,now+INITIAL_KILL_MS,now,code,code,nonce),
    q(db,`UPDATE sw_players SET kill_ready_at=? WHERE room_code=? AND role='wolf' AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND round_nonce=? AND wolf_count=4 AND match_size=15)`,now+FOUR_WOLF_OPENING_MS,code,code,nonce),
    q(db,`WITH chosen AS (SELECT id,ROW_NUMBER() OVER(ORDER BY RANDOM()) n FROM sw_players WHERE room_code=? AND role='crew') UPDATE sw_players SET specialty=CASE (SELECT n FROM chosen WHERE chosen.id=sw_players.id) WHEN 1 THEN 'engineer' WHEN 2 THEN 'medic' WHEN 3 THEN CASE WHEN (SELECT expert FROM sw_rooms WHERE code=sw_players.room_code)=1 THEN 'scout' ELSE 'none' END WHEN 4 THEN CASE WHEN EXISTS(SELECT 1 FROM sw_rooms WHERE code=sw_players.room_code AND expert=1 AND match_size>=10) THEN 'comms' ELSE 'none' END ELSE 'none' END WHERE room_code=? AND role='crew' AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND round_nonce=? AND advanced=1)`,code,code,code,nonce),
    q(db,`DELETE FROM sw_action_receipts WHERE room_code=? AND epoch<? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND round_nonce=?)`,code,p.epoch+1,code,nonce)
   ]);
   if(!r.meta.changes)return fail('請確認人數、狼人數量及所有真人已準備（含 AI 至少 4 人，特殊職業至少 6 人、擴充至少 8 人）',409);
  }else if(b.action==='return'){
   if(p.host_id!==id||p.phase!=='playing')return fail('只有房主可結束探索',403);
   const resetResults=await db.batch([
    q(db,`DELETE FROM sw_action_receipts WHERE room_code=? AND epoch=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=? AND phase='playing' AND epoch=?)`,code,p.epoch,code,id,p.epoch),
    q(db,`DELETE FROM sw_votes WHERE room_code=? AND epoch=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=? AND phase='playing' AND epoch=?)`,code,p.epoch,code,id,p.epoch),
    q(db,`DELETE FROM sw_chat WHERE room_code=? AND epoch=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=? AND phase='playing' AND epoch=?)`,code,p.epoch,code,id,p.epoch),
    q(db,`DELETE FROM sw_bodies WHERE room_code=? AND epoch=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=? AND phase='playing' AND epoch=?)`,code,p.epoch,code,id,p.epoch),
    q(db,`UPDATE sw_players SET ready=CASE WHEN id=? OR is_bot=1 THEN 1 ELSE 0 END,ai_goal='',ai_work_at=0,ai_suspect=NULL,ai_evidence_at=0,x=spawn_x,y=spawn_y,task_mask=0,task_assignment=0,role='crew',specialty='none',skill_used=0,ghost_mask=0,kills_done=0,reports_done=0,scout_until=0,signal_kind=NULL,signal_at=0,signal_room=NULL,signal_target=NULL,signal_target_name=NULL,shield_until=0,shield_nonce=NULL,shield_hit_at=0,boost_from=0,boost_until=0,boost_ready_at=0,alive=1,ejected=0,emergency_used=0,kill_ready_at=0,seq=seq+1,moved_at=? WHERE room_code=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND host_id=? AND phase='playing' AND epoch=?)`,id,now,code,code,id,p.epoch),
    q(db,`UPDATE sw_rooms SET phase='lobby',epoch=epoch+1,round_nonce=NULL,round_started_at=0,event_type=NULL,event_until=0,event_next_at=0,ai_tick_at=0,ai_nonce=NULL,match_size=0,winner=NULL,win_reason=NULL,ended_at=0,meeting_discuss_until=0,meeting_vote_until=0,meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL,sabotage_id=NULL,sabotage_type=NULL,sabotage_state='idle',sabotage_deadline=0,sabotage_mask=0,sabotage_result_at=0,sabotage_ready_at=0,meeting_until=0,meeting_id=NULL,meeting_reporter=NULL,meeting_victim=NULL,meeting_room=NULL WHERE code=? AND host_id=? AND phase='playing' AND epoch=?`,code,id,p.epoch)
   ]);if(!resetResults.at(-1).meta.changes)return fail('房間狀態已變更',409);
  }else if(b.action==='scout'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||!p.expert||!p.alive||p.role!=='crew'||p.specialty!=='scout'||p.skill_used)return fail('目前不能使用偵察技能',403);
   if(p.sabotage_state==='active'&&p.sabotage_type==='blackout'||activeSpaceEvent(p,now)==='dust')return fail('能見度受限，請等待恢復',409);
   const activated=await q(db,`UPDATE sw_players SET scout_until=?,skill_used=1,last_seen=MAX(last_seen,?) WHERE id=? AND role='crew' AND specialty='scout' AND alive=1 AND skill_used=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND expert=1 AND meeting_until<=? AND NOT(sabotage_state='active' AND sabotage_type='blackout') AND NOT(COALESCE(event_type,'')='dust' AND event_until>?))`,now+SCOUT_MS,now,id,code,p.epoch,now,now).run();
   if(!activated.meta.changes)return fail('偵察技能已使用或環境限制',409);
  }else if(b.action==='signal'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||!p.quick_signals||!p.alive)return fail('目前不能傳送訊號',403);
   const kind=typeof b.kind==='string'&&Object.hasOwn(QUICK_SIGNALS,b.kind)?b.kind:null;
   if(!kind)return fail('未知的快捷訊號');
   const privateSignal=QUICK_SIGNALS[kind].wolf;if(privateSignal&&p.role!=='wolf')return fail('此訊號只限存活狼人',403);
   let target=null;if(kind==='focus'){
    target=typeof b.target==='string'?await q(db,'SELECT * FROM sw_players WHERE id=? AND room_code=?',b.target,code).first():null;
    if(!target||!target.alive||target.role!=='crew'||!aiOnline(target,now)||!lineVisible(p.x,p.y,target.x,target.y,null,roomSight(p,p,now)))return fail('只能標記視野內的存活目標',409);
   }
   const targetGuard=target?" AND EXISTS(SELECT 1 FROM sw_players t WHERE t.id=? AND t.room_code=? AND t.seq=? AND t.alive=1 AND t.role='crew' AND (t.is_bot=1 OR t.last_seen>=?))":'';
   const sent=await q(db,`UPDATE sw_players SET signal_kind=?,signal_at=?,signal_room=?,signal_target=?,signal_target_name=?,last_seen=MAX(last_seen,?) WHERE id=? AND alive=1 AND seq=? AND signal_at<=? AND (role='wolf' OR ?=0) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND epoch=? AND phase='playing' AND winner IS NULL AND quick_signals=1 AND meeting_until<=?)${targetGuard}`,kind,now,privateSignal?(tile(p.x,p.y)?.name||'星際環廊'):null,target?.id||null,target?.name||null,now,id,p.seq,now-SIGNAL_COOLDOWN,+privateSignal,code,p.epoch,now,...(target?[target.id,code,target.seq,now-ONLINE_MS]:[])).run();
   if(!sent.meta.changes)return fail('訊號冷卻中或目標已變更',409);
  }else if(b.action==='boost'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||!p.mobility||!p.alive)return fail('目前不能衝刺',403);
   const activated=await q(db,`UPDATE sw_players SET boost_from=?,boost_until=?,boost_ready_at=?,last_seen=MAX(last_seen,?) WHERE id=? AND alive=1 AND boost_ready_at<=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND epoch=? AND winner IS NULL AND meeting_until<=? AND mobility=1)`,now,now+BOOST_DURATION,now+BOOST_COOLDOWN,now,id,now,code,p.epoch,now).run();
   if(!activated.meta.changes)return fail('衝刺仍在冷卻',409,'cooldown');
  }else if(b.action==='ghost'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.winner||p.meeting_until>now||p.alive)return fail('只有探索中的幽靈可以收集星光',403);
   const node=GHOST_NODES.find(n=>n.id===b.node);
   if(!node||!lineVisible(p.x,p.y,node.x,node.y,null,1.35))return fail('請靠近星光碎片',409);
   const collected=await q(db,`UPDATE sw_players SET ghost_mask=ghost_mask|?,last_seen=MAX(last_seen,?) WHERE id=? AND alive=0 AND seq=? AND (ghost_mask&?)=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND epoch=? AND winner IS NULL AND meeting_until<=?)`,node.bit,now,id,p.seq,node.bit,code,p.epoch,now).run();
   if(!collected.meta.changes)return fail('星光已收集或狀態改變',409);
  }else if(b.action==='kill'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now)return fail('目前不能暗殺',409);
   if(p.role!=='wolf'||!p.alive)return fail('只有仍存活的狼人可以暗殺',403);
   if(p.kill_ready_at>now)return fail('暗殺技能冷卻中',409,'cooldown');
   const target=typeof b.target==='string'?await q(db,'SELECT * FROM sw_players WHERE id=? AND room_code=?',b.target,code).first():null;
   if(!target||!target.alive||target.role!=='crew'||(!target.is_bot&&target.last_seen<now-ONLINE_MS)||!lineVisible(p.x,p.y,target.x,target.y,null,KILL_RANGE))return fail('目標離開範圍或無法暗殺',409);
   const bodyId=crypto.randomUUID(),cabin=tile(target.x,target.y)?.name||'星際環廊';
   const witnesses=p.has_bots?await q(db,'SELECT * FROM sw_players WHERE room_code=? AND is_bot=1 AND alive=1 AND role=\'crew\'',code).all():{results:[]};
   // Insert body, mark victim, start cooldown atomically. Guard both positions against races.
   const [blocked,result]=await db.batch([
    shieldBlock(db,code,p.epoch,now,p,target,bodyId),
    q(db,`INSERT INTO sw_bodies(id,room_code,epoch,victim_id,name,color,x,y,cabin,created_at)
    SELECT ?,r.code,r.epoch,t.id,t.name,t.color,t.x,t.y,?,? FROM sw_rooms r JOIN sw_players k ON k.room_code=r.code JOIN sw_players t ON t.room_code=r.code
    WHERE r.code=? AND r.phase='playing' AND r.winner IS NULL AND r.epoch=? AND r.meeting_until<=? AND k.id=? AND k.role='wolf' AND k.alive=1 AND k.kill_ready_at<=? AND k.seq=? AND t.id=? AND t.role='crew' AND t.alive=1 AND t.seq=? AND t.shield_until<=? AND (t.shield_nonce IS NULL OR t.shield_nonce<>?) AND (t.is_bot=1 OR t.last_seen>=?)`,bodyId,cabin,now,code,p.epoch,now,id,now,p.seq,target.id,target.seq,now,bodyId,now-ONLINE_MS),
    q(db,`UPDATE sw_players SET alive=0,boost_until=0,seq=seq+1,moved_at=? WHERE id=? AND alive=1 AND EXISTS(SELECT 1 FROM sw_bodies WHERE id=?)`,now,target.id,bodyId),
    q(db,`UPDATE sw_players SET kill_ready_at=?,last_seen=MAX(last_seen,?),kills_done=kills_done+CASE WHEN EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) THEN 1 ELSE 0 END WHERE id=? AND (EXISTS(SELECT 1 FROM sw_bodies WHERE id=?) OR EXISTS(SELECT 1 FROM sw_players WHERE id=? AND shield_nonce=?))`,now+p.kill_ms,now,bodyId,id,bodyId,target.id,bodyId),
    ...witnessUpdates(db,witnesses.results,p,target,bodyId,now,p.sabotage_state==='active'&&p.sabotage_type==='blackout',p),
    winnerStatement(db,code,p.epoch,now)
   ]);if(blocked.meta.changes)return json(await snapshot(db,code,id,now,{blocked:true}));if(!result.meta.changes)return fail('目標狀態已改變，請重新選擇',409);
  }else if(b.action==='report'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now)return fail('目前不能通報',409);
   if(!p.alive)return fail('幽靈不能通報',403);
   const body=typeof b.bodyId==='string'?await q(db,'SELECT * FROM sw_bodies WHERE id=? AND room_code=? AND epoch=? AND reported_at=0',b.bodyId,code,p.epoch).first():null;
   if(!body||!lineVisible(p.x,p.y,body.x,body.y,null,REPORT_RANGE))return fail('須靠近尚未通報的失訊船員',409);
   const meetingId=crypto.randomUUID(),meetingMs=p.discuss_ms+p.vote_ms+RESULT_MS;
   const [result]=await db.batch([
    q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,meeting_until=?,meeting_discuss_until=?,meeting_vote_until=?,meeting_id=?,meeting_reporter=?,meeting_victim=?,meeting_room=?,meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL,sabotage_deadline=CASE WHEN sabotage_state='active' AND sabotage_deadline>? THEN sabotage_deadline+? ELSE sabotage_deadline END WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=? AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND alive=1 AND seq=?) AND EXISTS(SELECT 1 FROM sw_bodies WHERE id=? AND room_code=? AND epoch=? AND reported_at=0)`,now+meetingMs,now+p.discuss_ms,now+p.discuss_ms+p.vote_ms,meetingId,p.name,body.name,body.cabin,now,meetingMs,code,p.epoch,now,id,code,p.seq,body.id,code,p.epoch),
    q(db,`UPDATE sw_players SET reports_done=reports_done+1 WHERE id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,id,code,meetingId),
    q(db,`UPDATE sw_bodies SET reported_at=? WHERE room_code=? AND epoch=? AND reported_at=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now,code,p.epoch,code,meetingId),
    q(db,`UPDATE sw_players SET kill_ready_at=CASE WHEN role='wolf' AND alive=1 THEN MAX(kill_ready_at,?) ELSE kill_ready_at END,ai_goal=CASE WHEN is_bot=1 THEN '' ELSE ai_goal END,ai_work_at=CASE WHEN is_bot=1 THEN 0 ELSE ai_work_at END WHERE room_code=? AND ((role='wolf' AND alive=1) OR is_bot=1) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now+meetingMs+POST_MEETING_KILL_MS,code,code,meetingId)
   ]);if(!result.meta.changes)return fail('船員已通報或簡報已開始',409);
  }else if(b.action==='emergency'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||p.sabotage_state==='active')return fail('目前不能召集會議',409);
   if(!p.alive||p.emergency_used)return fail('每位存活玩家每局只能召集一次',403);
   const remote=b.remote===true;
   if(remote&&(!p.expert||p.role!=='crew'||p.specialty!=='comms'||activeSpaceEvent(p,now)==='comms'))return fail('目前不能遠端召集會議',403);
   if(!remote&&!lineVisible(p.x,p.y,SPAWN.x,SPAWN.y,null,1.4))return fail('請靠近中央大廳的會議終端',409);
   const mid=crypto.randomUUID(),meetingMs=p.discuss_ms+p.vote_ms+RESULT_MS,[used]=await db.batch([
    q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,meeting_until=?,meeting_discuss_until=?,meeting_vote_until=?,meeting_id=?,meeting_reporter=?,meeting_victim=NULL,meeting_room='中央大廳',meeting_resolved=0,meeting_outcome=NULL,meeting_ejected=NULL,meeting_tally=NULL WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=? AND sabotage_state<>'active' AND (?=0 OR (expert=1 AND NOT(COALESCE(event_type,'')='comms' AND event_until>?))) AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND alive=1 AND emergency_used=0 AND seq=? AND (?=0 OR (role='crew' AND specialty='comms')))`,now+meetingMs,now+p.discuss_ms,now+p.discuss_ms+p.vote_ms,mid,p.name,code,p.epoch,now,+remote,now,id,code,p.seq,+remote),
    q(db,`UPDATE sw_players SET emergency_used=1 WHERE id=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,id,code,mid),
    q(db,`UPDATE sw_bodies SET reported_at=? WHERE room_code=? AND epoch=? AND reported_at=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now,code,p.epoch,code,mid),
    q(db,`UPDATE sw_players SET kill_ready_at=CASE WHEN role='wolf' AND alive=1 THEN MAX(kill_ready_at,?) ELSE kill_ready_at END,ai_goal=CASE WHEN is_bot=1 THEN '' ELSE ai_goal END,ai_work_at=CASE WHEN is_bot=1 THEN 0 ELSE ai_work_at END WHERE room_code=? AND ((role='wolf' AND alive=1) OR is_bot=1) AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND meeting_id=?)`,now+meetingMs+POST_MEETING_KILL_MS,code,code,mid)
   ]);if(!used.meta.changes)return fail('會議終端已被使用或狀態改變',409);
  }else if(b.action==='chat'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_id!==b.meetingId||p.meeting_vote_until<=now||p.meeting_resolved)return fail('目前不在會議討論時間',409);
   if(!p.alive)return fail('幽靈不能參與公開討論',403);
   const text=typeof b.text==='string'?Array.from(b.text.trim().replace(/[\u0000-\u001f\u007f]/g,' ')).slice(0,160).join(''):'';
   if(!text)return fail('請輸入訊息');
   const write=q(db,`INSERT ${op?'OR IGNORE ':''}INTO sw_chat(id,room_code,epoch,meeting_id,sender_id,name,text,created_at)
   SELECT ?,r.code,r.epoch,r.meeting_id,p.id,p.name,?,? FROM sw_rooms r JOIN sw_players p ON p.room_code=r.code WHERE r.code=? AND r.phase='playing' AND r.winner IS NULL AND r.epoch=? AND r.meeting_id=? AND r.meeting_resolved=0 AND r.meeting_vote_until>? AND p.id=? AND p.alive=1 AND NOT EXISTS(SELECT 1 FROM sw_chat WHERE room_code=r.code AND epoch=r.epoch AND meeting_id=r.meeting_id AND sender_id=p.id AND created_at>?) AND (SELECT COUNT(*) FROM sw_chat WHERE room_code=r.code AND epoch=r.epoch AND meeting_id=r.meeting_id)<120${op?receiptAbsent:''}`,op?.entityId||crypto.randomUUID(),text,now,code,p.epoch,p.meeting_id,now,id,now-1000,...receiptArgs(op));
   const inserted=op?(await db.batch([write,receiptInsert(db,op,'chat')]))[0]:await write.run();
   if(op){const row=await receipt(db,op);if(row&&!receiptMatches(row,op))return fail('操作識別已使用',409,'request_conflict');if(!row)return fail('傳送太快、會議已結束或訊息額滿',409)}
   else if(!inserted.meta.changes)return fail('傳送太快、會議已結束或訊息額滿',409);
  }else if(b.action==='vote'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_id!==b.meetingId||p.meeting_discuss_until>now||p.meeting_vote_until<=now||p.meeting_resolved)return fail('目前不在投票時間',409);
   if(!p.alive)return fail('幽靈不能投票',403);
   const target=typeof b.target==='string'?b.target:'';
   if(!target||target===id)return fail('請選擇另一位存活玩家或棄權');
   const inserted=await q(db,`INSERT OR IGNORE INTO sw_votes(room_code,epoch,meeting_id,voter_id,target_id,created_at)
   SELECT r.code,r.epoch,r.meeting_id,p.id,?,? FROM sw_rooms r JOIN sw_players p ON p.room_code=r.code WHERE r.code=? AND r.phase='playing' AND r.winner IS NULL AND r.epoch=? AND r.meeting_id=? AND r.meeting_resolved=0 AND r.meeting_discuss_until<=? AND r.meeting_vote_until>? AND p.id=? AND p.alive=1 AND (?='skip' OR EXISTS(SELECT 1 FROM sw_players t WHERE t.room_code=r.code AND t.id=? AND t.alive=1))`,target,now,code,p.epoch,p.meeting_id,now,now,id,target,target).run();
   if(!inserted.meta.changes)return fail('已投票、目標無效或投票已截止',409);
  }else if(b.action==='sabotage'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now)return fail('目前不能發動破壞',409);
   if(p.role!=='wolf'||!p.alive)return fail('只有存活狼人能發動破壞',403);
   const type=typeof b.type==='string'&&Object.hasOwn(SABOTAGES,b.type)?b.type:null;
   if(!type)return fail('未知的破壞事件');
   if(p.sabotage_state==='active'||p.sabotage_ready_at>now)return fail('已有危機或破壞系統冷卻中',409,'cooldown');
   const sid=crypto.randomUUID(),result=await q(db,`UPDATE sw_rooms SET event_type=NULL,event_until=0,sabotage_id=?,sabotage_type=?,sabotage_state='active',sabotage_deadline=?,sabotage_mask=0,sabotage_result_at=0 WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=? AND sabotage_state<>'active' AND sabotage_ready_at<=? AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND role='wolf' AND alive=1)`,sid,type,now+SABOTAGES[type].duration,code,p.epoch,now,now,id,code).run();
   if(!result.meta.changes)return fail('破壞狀態已改變，請重試',409);
  }else if(b.action==='repair'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||p.sabotage_state!=='active'||p.sabotage_deadline<=now||b.sabotageId!==p.sabotage_id)return fail('這次危機已結束或暫停',409);
   if(p.role!=='crew'||!p.alive)return fail('只有存活船員可執行緊急維修',403);
   const config=SABOTAGES[p.sabotage_type],n=config?.nodes.find(n=>n.id===b.node);
   if(!n||!lineVisible(p.x,p.y,n.x,n.y,null,1.35))return fail('請先靠近指定緊急維修設備',409);
   const required=config.nodes.reduce((m,t)=>m|t.bit,0);
   const changed=await q(db,`UPDATE sw_rooms SET sabotage_mask=sabotage_mask|?,sabotage_state=CASE WHEN (sabotage_mask|?)=? THEN 'repaired' ELSE 'active' END,sabotage_ready_at=CASE WHEN (sabotage_mask|?)=? THEN ? ELSE sabotage_ready_at END,sabotage_result_at=CASE WHEN (sabotage_mask|?)=? THEN ? ELSE sabotage_result_at END WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=? AND sabotage_id=? AND sabotage_state='active' AND sabotage_deadline>? AND (sabotage_mask&?)=0 AND EXISTS(SELECT 1 FROM sw_players WHERE id=? AND room_code=? AND alive=1 AND role='crew' AND seq=?)`,n.bit,n.bit,required,n.bit,required,now+SABOTAGE_COOLDOWN,n.bit,required,now,code,p.epoch,now,p.sabotage_id,now,n.bit,id,code,p.seq).run();
   if(!changed.meta.changes)return fail('維修點已完成或危機已變更',409);
  }else if(b.action==='skill'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now||!p.advanced||!p.alive||p.role!=='crew'||p.specialty!=='medic'||p.skill_used)return fail('目前不能使用醫療技能',403);
   const target=typeof b.target==='string'&&b.target!==id?await q(db,'SELECT * FROM sw_players WHERE id=? AND room_code=?',b.target,code).first():null;
   if(!target||!target.alive||target.shield_until>now||(!target.is_bot&&target.last_seen<now-ONLINE_MS)||!lineVisible(p.x,p.y,target.x,target.y,null,2))return fail('請選擇附近仍存活的玩家',409);
   const [granted]=await db.batch(grantShield(db,code,p.epoch,now,p,target));if(!granted.meta.changes)return fail('技能狀態已改變',409);
  }else if(b.action==='hatch'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now)return fail('目前無法使用通道',409);
   if(!p.alive||(p.role!=='wolf'&&!(p.specialty==='engineer'&&p.role==='crew'&&p.skill_used<2)))return fail('沒有可用的通道次數',403);
   const h=hatches.find(t=>t.id===b.id&&t.room===b.room&&Math.hypot(t.x-p.x,t.y-p.y)<1.4&&lineVisible(p.x,p.y,t.x,t.y,null,1.4));
   if(!h)return fail('須靠近維修通道才能使用',409);
   const moved=await q(db,`UPDATE sw_players SET x=?,y=?,skill_used=skill_used+CASE WHEN role='crew' THEN 1 ELSE 0 END,seq=seq+1,last_seen=MAX(last_seen,?),moved_at=? WHERE id=? AND (role='wolf' OR (role='crew' AND specialty='engineer' AND skill_used<2)) AND alive=1 AND seq=? AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=?)`,h.dest.x,h.dest.y,now,now,id,p.seq,code,p.epoch,now).run();if(!moved.meta.changes)return fail('通道狀態已改變，請重試',409);
  }else if(b.action==='task'){
   if(p.phase!=='playing'||b.epoch!==p.epoch||p.meeting_until>now)return fail('目前無法完成任務',409);
   if(p.role==='wolf'&&!p.alive)return fail('淘汰的狼人不能執行偽裝任務',403);
   const index=tasks.findIndex(t=>t.type===b.type&&lineVisible(p.x,p.y,t.x,t.y,null,1.35));
   if(index<0)return fail('須在任務區域才能完成',409);
   const bit=1<<index;if(!(p.task_assignment&bit))return fail('這項任務不在你的清單中',403);
   if(p.task_mask&bit)return fail('這個任務已完成',409);
   const [updated]=await db.batch([q(db,`UPDATE sw_players SET task_mask=task_mask | ?,last_seen=MAX(last_seen,?) WHERE id=? AND (role='crew' OR (role='wolf' AND alive=1)) AND seq=? AND (task_assignment&?)<>0 AND (task_mask&?)=0 AND EXISTS(SELECT 1 FROM sw_rooms WHERE code=? AND phase='playing' AND winner IS NULL AND epoch=? AND meeting_until<=?)`,bit,now,id,p.seq,bit,bit,code,p.epoch,now),winnerStatement(db,code,p.epoch,now)]);if(!updated.meta.changes)return fail('任務狀態已改變，請重試',409);
  }else if(b.action==='leave'){
   await db.batch([
    q(db,'DELETE FROM sw_players WHERE id=?',id),
    winnerStatement(db,code,p.epoch,now),
    q(db,`UPDATE sw_rooms SET host_id=COALESCE((SELECT id FROM sw_players WHERE room_code=? AND is_bot=0 ORDER BY (last_seen>=?) DESC,slot LIMIT 1),host_id) WHERE code=? AND host_id=?`,code,now-ONLINE_MS,code,id),
    q(db,`DELETE FROM sw_rooms WHERE code=? AND NOT EXISTS(SELECT 1 FROM sw_players WHERE room_code=? AND is_bot=0)`,code,code)
   ]);return json({ok:true,left:true});
  }else return fail('未知的房間操作');
  const state=await snapshot(db,code,id,now,op?{confirmedRequest:op.requestId}:{});return state?json(state):fail('房間已結束',401,'session_expired');
 }catch(e){console.error('space room request failed',e?.message||String(e));return fail('連線伺服器暫時無法處理，請稍後重試',503,'server_error')}
 }};
}
