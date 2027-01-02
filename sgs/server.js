const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const rooms=new Map(); const completed=new Map();
const balance=require('./p2-stats').create();
function collect(r){if(!r.winner||!r.matchId||r.recorded)return;r.recorded=true;balance.finish(r);completed.set(r.matchId,{match:r.matchId,mode:r.players.some(p=>p.bot)?'mixed':'human',players:r.players.filter(p=>!p.bot).map(p=>({visitor:p.visitor,role:p.role,outcome:(r.winner==='主公與忠臣'?['主公','忠臣'].includes(p.role):p.role===r.winner)?'win':'loss'}))});}
function settlements(){for(const r of rooms.values())collect(r);return [...completed.values()]}
function acknowledge(ids){for(const id of ids)completed.delete(id)} const ROOM_TTL=6*60*60*1000; const ONLINE_MS=15000, HOST_MS=60000; const online=p=>p.bot||Date.now()-(p.lastSeen||0)<ONLINE_MS; function migrate(r){if(!r.started)return;const h=r.players.find(p=>p.id===r.host);if(h&&Date.now()-h.lastSeen>=HOST_MS){const next=r.players.find(p=>!p.bot&&online(p));if(next)r.host=next.id}} const token=()=>crypto.randomBytes(24).toString('hex');
const WAIT_GRACE121=Math.max(5,Math.min(1800,Number(process.env.PARTY_WAIT_GRACE_SECONDS)||180))*1000;
const expiredSeats121=new Map();
function retiredKey121(code,secret){return typeof secret==='string'&&secret?code+':'+crypto.createHash('sha256').update(secret).digest('hex'):null}
function retiredReason121(code,secret){const e=expiredSeats121.get(retiredKey121(code,secret));return e&&Date.now()-e.at<900000?e.reason:null}
function remember121(r,players,reason,now){for(const p of players){const key=retiredKey121(r.code,p.secret);if(key&&!p.bot)expiredSeats121.set(key,{reason,at:now})}while(expiredSeats121.size>4096)expiredSeats121.delete(expiredSeats121.keys().next().value)}
function pruneWaiting121(now=Date.now()){
 for(const [key,v] of expiredSeats121)if(now-v.at>900000)expiredSeats121.delete(key);
 for(const r of rooms.values()){
  if(r.started)continue;
  const gone=r.players.filter(p=>!p.bot&&now-p.lastSeen>=WAIT_GRACE121);
  const remaining=r.players.filter(p=>!gone.includes(p));
  if(!remaining.some(p=>!p.bot)){remember121(r,r.players,'waiting_expired',now);rooms.delete(r.code);continue}
  if(!gone.length)continue;
  remember121(r,gone,'seat_expired',now);r.players=remaining;const prev=r.host;
  if(!remaining.some(p=>p.id===prev&&!p.bot))r.host=remaining.find(p=>!p.bot).id;
  for(const p of remaining)p.ready=!!p.bot;
  r.revision=(r.revision||0)+1;r.waitEvent121={at:Math.floor(now/1000),message:'已釋放 '+gone.length+' 個逾時離線座位'+(r.host!==prev?'，房主已轉移':'')+'；請重新確認準備狀態。'};
 }
}
function fail(s,reason){const e=Error(s);e.roomStatus121=reason;throw e}
const heroes={曹操:[4,"魏","奸雄"],劉備:[4,"蜀","仁德"],孫權:[4,"吳","制衡"],關羽:[4,"蜀","武聖"],張飛:[4,"蜀","咆哮"],趙雲:[4,"蜀","龍膽"],諸葛亮:[3,"蜀","觀星、空城"],司馬懿:[3,"魏","反饋、鬼才"],許褚:[4,"魏","裸衣"],周瑜:[3,"吳","英姿、反間"],黃月英:[3,"蜀","集智、奇才"],呂蒙:[4,"吳","克己"],夏侯惇:[4,"魏","剛烈"],張遼:[4,"魏","突襲"],郭嘉:[3,"魏","天妒、遺計"],甄姬:[3,"魏","傾國、洛神"],馬超:[4,"蜀","馬術、鐵騎"],甘寧:[4,"吳","奇襲"],黃蓋:[4,"吳","苦肉"],大喬:[3,"吳","國色、流離"],陸遜:[3,"吳","謙遜、連營"],孫尚香:[3,"吳","結姻、梟姬"],華佗:[3,"群","急救、青囊"],呂布:[4,"群","無雙"],貂蟬:[3,"群","離間、閉月"]};
if(process.env.PW_EXPANSION12!=="off")Object.assign(heroes,require("./expansion12").heroes);
if(process.env.PW_EXPANSION13!=="off")Object.assign(heroes,require("./expansion13").heroes);
const rules15=require("./expansion15");
// Alpha only: keep new roster unavailable until client support is complete.
if(process.env.PW_EXPANSION15==="on")Object.assign(heroes,rules15.heroes);
const roles={4:['主公','忠臣','反賊','內奸'],5:['主公','忠臣','反賊','反賊','內奸'],6:['主公','忠臣','反賊','反賊','反賊','內奸'],7:['主公','忠臣','忠臣','反賊','反賊','反賊','內奸'],8:['主公','忠臣','忠臣','反賊','反賊','反賊','反賊','內奸']};
const basicSpec={殺:{'♠':[7,8,8,9,9,10,10],'♣':[2,3,4,5,6,7,8,8,9,9,10,10,11,11],'♥':[10,10,11],'♦':[6,7,8,9,10,13]},閃:{'♥':[2,2,13],'♦':[2,2,3,4,5,6,7,8,9,10,11,11]},桃:{'♥':[3,4,6,7,8,9,12],'♦':[12]}};
const equipment={雌雄雙股劍:['weapon',2,'♠',2],貫石斧:['weapon',3,'♦',5],諸葛連弩:['weapon',1,'♣',1],青釭劍:['weapon',2,'♠',6],青龍偃月刀:['weapon',3,'♠',5],丈八蛇矛:['weapon',3,'♠',12],方天畫戟:['weapon',4,'♦',12],麒麟弓:['weapon',5,'♥',5],八卦陣:['armor',0,'♠',2],仁王盾:['armor',0,'♣',2],赤兔:['minus',0,'♥',5],大宛:['minus',0,'♠',13],紫騂:['minus',0,'♦',13],的盧:['plus',0,'♣',5],絕影:['plus',0,'♠',5],爪黃飛電:['plus',0,'♥',13]};
const tricks={過河拆橋:6,順手牽羊:5,決鬥:3,無中生有:4,南蠻入侵:3,萬箭齊發:1,桃園結義:1,樂不思蜀:3,閃電:2,五穀豐登:2,借刀殺人:2,無懈可擊:3};
const makeDeck=()=>Object.entries(basicSpec).flatMap(([name,suits])=>Object.entries(suits).flatMap(([suit,ranks])=>ranks.map(rank=>({name,suit,rank})))).concat(Object.entries(equipment).map(([name,[slot,range,suit,rank]])=>({name,slot,range,suit,rank}))).concat(Object.entries(tricks).flatMap(([name,n])=>Array.from({length:n},(_,i)=>({name,suit:["♠","♥","♣","♦"][i%4],rank:i+1,trick:true}))));
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const core=require('./core')({fail,shuffle,makeDeck});
const ai13=require('./ai13');
const ai15=require('./ai15');
const draft=require('./ai-draft');
const endgame=require('./ai-endgame');
const c14=require('./cards14');
function reset(r){botPace12.delete(r);botFailures15.delete(r);collect(r);for(const k of Object.keys(r))if(!['code','capacity','players','host','revision','name','private','passwordHash','botDifficulty','settings'].includes(k))delete r[k];r.started=false;r.phase='lobby';for(const p of r.players){for(const k of Object.keys(p))if(!['id','secret','name','lastSeen','requests','skillReceipts13','visitor','avatar','bot'].includes(k))delete p[k];p.ready=!!p.bot}}
function setup(r){c14.resetVisual(r);if(settings(r).shuffle)shuffle(r.players);r.matchId=crypto.randomUUID();r.matchRevision=(r.revision||0)+1;balance.begin(r);r.visualOrder175=0;r.logOrder175=[];r.chainFx175=[];r.groupCastFx=[];r.groupCastSeq=0;r.skillFx164=[];r.skillSeq164=0;r.phase='lord';let rr=shuffle([...roles[r.capacity]]);r.players.forEach((p,i)=>{p.role=rr[i];p.hand=[];p.offers=[]});let lord=r.players.find(p=>p.role==='主公');r.lord=lord.id;let fixed=['曹操','劉備','孫權'];lord.offers=fixed.concat(shuffle(Object.keys(heroes).filter(h=>!fixed.includes(h))).slice(0,2));lord.offerRevision=(r.revision||0)+1;}
function select(r,p,h,manual=false){if(!['lord','select'].includes(r.phase)||p.hero||!p.offers.includes(h))fail('無效選將');balance.select(r,p,h,manual);p.hero=h;p.offers=[];delete p.offerRevision;p.hp=heroes[h][0]+(p.role==='主公'&&r.capacity>=5?1:0);if(r.phase==='lord'){if(p.id!==r.lord)fail('主公優先');/* The three guaranteed lord candidates are reserved for the lord offer only. Unchosen random candidates remain eligible for the ordinary draft. */let pool=shuffle(Object.keys(heroes).filter(x=>x!==h&&!['曹操','劉備','孫權'].includes(x)));if(pool.length<(r.players.length-1)*3)fail('普通武將池不足');for(let q of r.players)if(q!==p){q.offers=pool.splice(0,3);q.offerRevision=(r.revision||0)+1;}r.phase='select'}if(r.players.every(q=>q.hero)){core.start(r)}}
// Alpha 1.2: server-side pacing, private per-room schedule. Polls never
// reset or advance the schedule; no client acknowledgements are required.
const BOT_PACE12=Object.freeze({first:900,quiet:650,select:900,turn:1500,card:1900,combat:2600,death:3200,max:3600});
const botPace12=new WeakMap();
const botFailures15=new WeakMap();
function paceSnapshot12(r){
 return {match:r.matchId,phase:r.phase,turn:r.turn,logs:[...(r.logs||[])],seq:r.combatSeq||0,alive:r.players.filter(p=>p.alive!==false).length};
}
function paceLogs12(old,logs){
 for(let overlap=Math.min(old.length,logs.length);overlap>0;overlap--){
  if(logs.slice(-overlap).every((line,i)=>line===old[i]))return logs.slice(0,logs.length-overlap);
 }
 return logs.slice();
}
function paceDelay12(before,r,action){
 if(action==='start'||['lord','select'].includes(r.phase))return BOT_PACE12.select;
 const lines=paceLogs12(before.logs,r.logs||[]);
 const visible=lines.filter(line=>/摸牌|判定|勝利|陣亡|發動|閉月|流離|使用|裝備|響應|打出|恢復|點傷害|點體力/.test(line));
 const dramatic=visible.some(line=>/南蠻入侵|萬箭齊發|桃園結義|五穀豐登|決鬥|無懈可擊|閃電|點傷害|發動/.test(line));
 const fx=Math.max(0,(r.combatSeq||0)-before.seq);
 let delay=BOT_PACE12.quiet;
 if(r.players.filter(p=>p.alive!==false).length<before.alive||lines.some(line=>line.includes('陣亡')))delay=BOT_PACE12.death;
 else if(dramatic||fx)delay=BOT_PACE12.combat;
 else if(['play','skill','discard'].includes(action)||visible.some(line=>!/ 摸牌$/.test(line)))delay=BOT_PACE12.card;
 else if(before.turn!==r.turn||visible.length)delay=BOT_PACE12.turn;
 // Multiple public effects in a single atomic rules operation get extra time.
 return Math.min(BOT_PACE12.max,delay+Math.min(2,Math.max(0,visible.length-1))*350);
}
function paceAfter12(r,before,action,now=Date.now()){
 if(!r.started||r.winner){botPace12.delete(r);return}
 const prev=botPace12.get(r),delay=paceDelay12(before,r,action);
 botPace12.set(r,{match:r.matchId,due:Math.max(prev&&prev.match===r.matchId?prev.due:0,now+delay)});
}
function paceReady12(r,now=Date.now()){
 const prev=botPace12.get(r);
 if(!prev||prev.match!==r.matchId){botPace12.set(r,{match:r.matchId,due:now+BOT_PACE12.first});return false}
 return now>=prev.due;
}

// Server-authoritative deadlines; one automatic operation per expired window.
const DEFAULTS={play:60,response:20,hero:30,discard:30,result:20,shuffle:true,cards14:false};
const OPTIONS={play:[30,45,60,90,120,180,0],response:[10,15,20,30,45,60],hero:[15,30,45,60,90],discard:[15,20,30,45,60],result:[10,15,20,30,60]};
function settings(r){return {...DEFAULTS,...r.settings}}
function settle(r){if(!r.winner)return false;let now=Date.now();if(!r.resultUntil){r.resultUntil=now+5000+settings(r).result*1000;collect(r)}for(const p of r.players)if(p.bot||now>=r.resultUntil)p.returned=true;if(r.players.every(p=>p.returned)){reset(r);r.revision=(r.revision||0)+1;return true}return false}
function clock(r,renew=false){if(!r.started||r.winner||r.phase==='finished'){delete r.deadline;settle(r);return}let cfg=settings(r),phase=r.phase,now=Date.now(),old=r.clockPhase,turn=r.clockTurn;let duration=(['lord','select'].includes(phase)?cfg.hero:phase==='play'?cfg.play:phase==='discard'?cfg.discard:cfg.response)*1000;
if(old==='play'&&phase!=='play'&&turn===r.turn)r.playLeft=r.deadline?Math.max(0,r.deadline-now):null;
if(turn!==r.turn)delete r.playLeft;
if(phase==='play'){if(old!=='play'||turn!==r.turn){let left=r.playLeft;delete r.playLeft;r.deadline=duration?now+(left??duration):undefined}else if(!r.deadline&&duration)r.deadline=now+duration;}
else if(phase!==old||turn!==r.turn||r.clockActor!==r.pending?.actor||renew&& !['lord','select','discard'].includes(phase))r.deadline=now+duration;
r.clockPhase=phase;r.clockTurn=r.turn;r.clockActor=r.pending?.actor;}
const draftHero=(r,p)=>draft.choose(p.offers,p.role,r.botDifficulty||'normal',r.capacity,heroes,n=>crypto.randomInt(n))||p.offers[0];
function expire(r,force=false){if(!r.started||r.winner){botPace12.delete(r);settle(r);return false}const before=paceSnapshot12(r);if(core.recoverDeadTurn(r)){r.revision=(r.revision||0)+1;clock(r,true);paceAfter12(r,before,'recover');return true}if(!force&&(!r.deadline||Date.now()<r.deadline))return false;
 let p=r.players.find(q=>q.id===(r.pending?.actor??r.turn));let a={action:'respond',cardId:null};
 if(r.phase==='lord'||r.phase==='select'){for(const q of r.players.filter(q=>!q.hero&&q.offers?.length))select(r,q,controlled(q)?draftHero(r,q):q.offers[0]);}
 else {if(!p?.alive)return false;
 if(r.phase==='play')a={action:'end'};
 else if(r.phase==='discard')a={action:'discard',cardIds:p.hand.slice(0,Math.max(0,p.hand.length-core.limit12(r,p))).map(c=>c.id)};
 else if(r.phase==='bow')a.slot=null;
 else if(r.phase==='harvest')a.cardId=r.harvest.cards[0]?.id;
 else if(r.phase==='yijiGive'){a.cardId=null;a.target=p.id;}
 else if(r.phase==='trickpick'){let t=r.players.find(q=>q.id===r.pending.target);if(t.hand.length)a.slot='hand';else if(t.judge.length){a.slot='judge';a.judgeId=t.judge[0].id}else a.slot=Object.keys(t.equip).find(k=>t.equip[k]);}
 balance.assist(r,p);core.action(r,p,a);}
 r.revision=(r.revision||0)+1;clock(r,true);paceAfter12(r,before,'timeout');return true;
}
const controlled=p=>p.bot||p.autoPlay||!online(p);
function botStep(r){
 if(!r.started||r.winner){botPace12.delete(r);return false}
 const before=paceSnapshot12(r);
 if(core.recoverDeadTurn(r)){r.revision=(r.revision||0)+1;clock(r,true);paceAfter12(r,before,'recover');return true}
 // Deadlines remain authoritative; paced bots do not extend them.
 if(r.deadline&&Date.now()>=r.deadline)return false;
 let p,kind;
 if(['lord','select'].includes(r.phase)){
  p=r.players.find(q=>controlled(q)&&!q.hero&&q.offers?.length);
  if(!p||!paceReady12(r))return false;
  kind='select';select(r,p,draftHero(r,p));
 }else{
  p=r.players.find(q=>q.id===(r.pending?.actor??r.turn)&&controlled(q)&&q.alive);
  if(!p||!paceReady12(r))return false;
  const a=botAction(r,p);kind=a.action;
  try{balance.assist(r,p);core.action(r,p,a)}catch(e){const d=botFailures15.get(r)||{};const k=[r.phase,a.action,a.skill||r.pending?.skillName||"-"].join("|");d[k]=(d[k]||0)+1;botFailures15.set(r,d);return expire(r,true)}
 }
 r.revision=(r.revision||0)+1;clock(r,true);paceAfter12(r,before,kind);return true;
}
// Infer allegiance only from public actions, never living opponents' roles.
function botRelations(r,p){
 const scores=new Map(r.players.map(q=>[q.id,q.id===r.lord?8:0]));
 const add=(id,n)=>scores.set(id,Math.max(-8,Math.min(8,(scores.get(id)||0)+n)));
 for(const line of [...(r.logs||[])].slice(-120).reverse()){
  const matches=[];
  for(const a of r.players)for(const b of r.players)if(a!==b){
   if(line===a.name+' 對 '+b.name+' 使用殺'||['決鬥','過河拆橋','順手牽羊'].some(n=>line===a.name+' 使用 '+n+' 對 '+b.name)||line===a.name+' 放置 樂不思蜀 至 '+b.name)matches.push([a,b]);
  }
  if(matches.length!==1)continue;
  const [a,b]=matches[0];if(a.id===r.lord)continue;
  if(b.id===r.lord)add(a.id,-4);else if(Math.abs(scores.get(b.id))>=2)add(a.id,-Math.sign(scores.get(b.id)));
 }
 // Public expansion events supplement the visible attack log, not hidden roles.
 for(const e of (r.skillFx164||[]).slice(-32)){
  const a=r.players.find(q=>q.id===e.source);if(!a||a.id===r.lord||!['互援','天兆','號軍','獻策','封路','旋鋒','亂策','威陣','狂戟','暴威','移陣','截糧','鐵騎令','破陣','花映','悍斬'].includes(e.name))continue;
  for(const id of e.targets||[]){if(id===a.id)continue;const positive=['互援','獻策','移陣','鐵騎令'].includes(e.name),targetScore=scores.get(id)||0;
   if(id===r.lord)add(a.id,positive?2:-3);else if(Math.abs(targetScore)>=3)add(a.id,(positive?1:-1)*Math.sign(targetScore));}
 }
 // New card casts are public; infer intent without reading any living opponent role.
 if(c14.enabled(r))for(const e of (r.cards14Fx||[]).slice(-16)){
  if(e.kind!=='cast'||!['斷糧奇襲','封關令','十面埋伏','破陣令','烈焰箭雨','分兵策'].includes(e.name)||e.source===r.lord)continue;
  const positive=e.name==='分兵策';
  for(const id of e.targets||[]){if(id===e.source)continue;if(id===r.lord)add(e.source,positive?1:-2);else if(Math.abs(scores.get(id)||0)>=3)add(e.source,(positive?1:-1)*Math.sign(scores.get(id)))}
 }
 const affinity=q=>{if(!q)return 0;if(q===p)return 10;if(q.alive!==false&&p.alive!==false&&r.players.filter(t=>t.alive).length===2)return -8;const v=q.alive===false?({主公:8,忠臣:8,反賊:-8,內奸:0}[q.role]||0):scores.get(q.id)||0;if(p.role==='反賊')return -v;if(p.role==='內奸'){if(q.id===r.lord)return r.players.filter(t=>t.alive).length>2?3:-8;return -Math.max(1,v<0?3:1);}return v;};
 return {affinity,enemy:q=>!!q&&q!==p&&affinity(q)<=0,ally:q=>affinity(q)>0};
}
function botAction(r,p){const difficulty=r.botDifficulty||'normal', hand=p.hand, x=r.pending||{}, live=r.players.filter(q=>q.alive), lord=r.lord;
 let aiPolicy,newPolicy15;const card=n=>{const cs=hand.filter(c=>c.name===n);return aiPolicy&&['無中生有','過河拆橋','順手牽羊','決鬥','桃園結義','南蠻入侵','萬箭齊發','五穀豐登','借刀殺人'].includes(n)?aiPolicy.trickColor(cs):cs[0]}, reply=(c,extra={})=>({action:'respond',cardId:c?.id??null,...extra}), play=(c,extra={})=>({action:'play',cardId:c.id,...extra});
 const relations=botRelations(r,p); const enemy=relations.enemy,late=endgame.active(r,live);
 const distance=q=>core.dist12(r,p,q);
 const slash=()=>{const slashes=hand.filter(c=>c.name==='殺');if(p.hero==='孫策'&&!rules15.used(r,p,'霸勇'))slashes.sort((a,b)=>Number(['♥','♦'].includes(b.suit))-Number(['♥','♦'].includes(a.suit)));return slashes[0]||hand.find(c=>p.hero==='趙雲'&&c.name==='閃'||p.hero==='關羽'&&['♥','♦'].includes(c.suit))};
 const slashReply=()=>{let c=slash();if(!c&&p.equip.weapon?.name==='丈八蛇矛'&&hand.length>=2)return reply(null,{cardIds:cheap().slice(0,2).map(c=>c.id)});return reply(c,c&&c.name!=='殺'?{as:'殺'}:{})};
 const ally=relations.ally;
 const value=c=>{let v=({桃:10,閃:7,無懈可擊:6,殺:4,無中生有:9}[c.name]||2);
 if(c14.enabled(r)&&difficulty!=='easy'){
  const extra={固守:6,整軍:4,逆轉軍機:p.hp===1?9:4,烈焰箭雨:6,十面埋伏:5,斷糧奇襲:4,封關令:3,破陣令:3,奇兵調度:3,分兵策:4};
  v=extra[c.name]??v;if(c.name==='固守'&&p.hp<=2)v+=4;
  if(c.slot&&Object.hasOwn(c14.equipment,c.name))v=(!p.equip[c.slot]?5:3)+(c.slot==='armor'&&p.hp<=2?2:0)
 }
 if(difficulty==='easy')return v;if(c.name==='桃'&&p.hp<=2)v+=5;if(c.name==='閃'&&p.hp<=2)v+=4;if(c.slot&&!p.equip[c.slot])v+=4;if(p.hero==='華佗'&&['♥','♦'].includes(c.suit))v=Math.max(v,8);return v;};
 const cheap=()=>[...hand].sort((a,b)=>value(a)-value(b));
 const policy12={difficulty,ally,affinity:relations.affinity,value};
 if(ai13.HEROES.has(p.hero)||core.ex13.prompts.has(x.skillName))aiPolicy=ai13.makePolicy(r,p,{difficulty,live,affinity:relations.affinity,ally,enemy,core,available:core.ex13.available(r,p),value});
 if(ai15.HEROES.has(p.hero)||rules15.prompts.has(x.skillName))newPolicy15=ai15.makePolicy(r,p,{difficulty,live,affinity:relations.affinity,ally,enemy,core,value});
 const threat=q=> (q.hp<=1?4:0)+(q.hand.length===0?2:0)+(q.equip.weapon?1:0);
 const roleUrgency=q=>{
  if(difficulty==='easy')return 0;
  if(p.role==='反賊'&&q.id===lord)return q.hp<=2?5:2;
  if(['主公','忠臣'].includes(p.role)&&relations.affinity(q)<-2)return 1.5;
  // A renegade cannot win while the lord dies with other opponents alive.
  if(p.role==='內奸'&&live.length>2&&q.id===lord)return -20;
  return 0;
 };
 const priority=q=>relations.affinity(q)*2+q.hp-(difficulty==='hard'?threat(q):0)-roleUrgency(q); const foes=live.filter(enemy).sort((a,b)=>difficulty==='easy'?0:priority(a)-priority(b));
 const male=q=>!['大喬','孫尚香','貂蟬','甄姬','黃月英','小喬'].includes(q.hero);
 const skill=(name,ids=[],target)=>({action:'skill',skill:name,cardIds:ids.map(c=>c.id),target:target?.id});
 if(r.phase==='guanxing'){let cards=x.guanxingCards;let rest=[...cards],top=[];for(const j of [...(p.judge||[])].reverse()){if(!rest.length)break;let safe=c=>j.name==='斷糧奇襲'?['♥','♦'].includes(c.suit):j.name==='封關令'?['♠','♣'].includes(c.suit):j.name==='樂不思蜀'?c.suit==='♥':j.name==='閃電'?!(c.suit==='♠'&&Number(c.rank)>=2&&Number(c.rank)<=9):true;let i=rest.findIndex(safe);top.push(rest.splice(i<0?0:i,1)[0])}let score=c=>value(c)+(c.name==='桃'&&p.hp<p.maxHp?5:0)+(c.name==='閃'&&!hand.some(h=>h.name==='閃')?3:0);rest.sort((a,b)=>score(b)-score(a));top.push(...rest.splice(0,2));return reply(null,{top:top.map(c=>c.id),bottom:rest.map(c=>c.id)})}if(r.phase==='counter'){const t=live.find(q=>q.id===x.target), c=card('無懈可擊');if(!t||!c)return reply(null);const beneficial=['無中生有','桃園結義','五穀豐登','逆轉軍機','分兵策','奇兵調度'].includes(x.card?.name);const want=beneficial?ally(t):enemy(t)&&relations.affinity(t)<0;const oppose=beneficial?relations.affinity(t)<0:ally(t);return reply((x.counterCount%2?want:oppose)?c:null);}
 if(r.phase==='judgeSkill'){const t=live.find(q=>q.id===x.target), j=x.judgeCard; if(!t||!j||difficulty==='easy')return reply(null);const label=x.judgeLabel;const good=c=>label==='斷糧奇襲'?['♥','♦'].includes(c.suit):label==='封關令'?['♠','♣'].includes(c.suit):label==='閃電'?!(c.suit==='♠'&&c.rank>=2&&c.rank<=9):label==='剛烈'?c.suit!=='♥':label==='樂不思蜀'?c.suit==='♥':label==='天兆'?['♥','♦'].includes(c.suit):['八卦陣','鐵騎'].includes(label)?['♥','♦'].includes(c.suit):label==='洛神'?['♠','♣'].includes(c.suit):null;const desired=ally(t)?true:relations.affinity(t)<0?false:null;if(desired===null||good(j)===null||good(j)===desired)return reply(null);return reply(cheap().find(c=>good(c)===desired&&value(c)<=4));}
 if(r.phase==='fanjian')return reply(null,{suit:['♠','♥','♣','♦'][crypto.randomInt(4)]});
 if(r.phase==='exp12'){let opts=x.expOptions12||[];
 if(rules15.prompts.has(x.skillName))return newPolicy15.respond();

 if(c14.prompts.has(x.skillName)){
  if(!opts.length)return reply(null);
  if(x.skillName==='赤鳳弓')return {action:'respond',accept:true};
  const available=cheap().filter(c=>opts.some(o=>o.cardId===c.id)),pick=available[0],name=x.skillName;
  if(difficulty!=='easy'){
   if(['雷霆戰戟','銀風刀'].includes(name)&&pick&&value(pick)>=7&&p.hp>1)return reply(null);
   if(name==='寒鐵護心'&&pick&&value(pick)>=7&&p.hp>2&&x.card?.name!=='閃電')return reply(null);
   if(name==='十面埋伏'&&p.hp>1&&(available.length<2||value(available[0])+value(available[1])>=(p.hp===2?15:9)))return reply(null);
   if(['奇兵調度','銀風刀棄牌','鎮岳槌'].includes(name)){
    const slot=opts.filter(o=>o.slot&&p.equip[o.slot]).sort((a,b)=>value(p.equip[a.slot])-value(p.equip[b.slot]))[0];
    if(slot&&(!pick||p.hero==='孫尚香'||(p.hero==='凌統'&&!core.ex13.used(r,p,'旋鋒','round'))||value(p.equip[slot.slot])+2<value(pick)))return {action:'respond',...slot}
   }
  }
  if(difficulty==='easy'&&name==='十面埋伏'&&p.hp>2&&hand.length<4)return reply(null);
  return pick?reply(pick):{action:'respond',...opts[0]}
 }
 if(core.ex13.prompts.has(x.skillName))return aiPolicy.respond();
 if(x.skillName==='天兆棄牌')return reply(cheap()[0]||null);if(x.skillName==='雷引'){const q=foes.find(q=>opts.some(o=>o.target===q.id));return q?{action:'respond',target:q.id}:reply(null)}if(x.skillName==='號軍'){const choice=core.exp.propose(r,p,'commandReply',{...policy12,sourcePlayer:live.find(q=>q.id===x.source)});return {action:'respond',cardId:choice?.cardId??null};}let ev={鎮關:'incoming',浴戰:'afterDamage',雙戟:'dodge',穿雲:'hit',破兵:'hit'}[x.skillName],other=live.find(q=>q.id===x.target);let candidate=core.exp.propose(r,p,ev,{...policy12,sourcePlayer:live.find(q=>q.id===x.source),target:x.target,targetPlayer:other,distance:x.expToken12?.distance});if(candidate){let choice=opts.find(o=>(candidate.cardId===undefined||candidate.cardId===o.cardId)&&(candidate.slot===undefined||candidate.slot===o.slot)&&(candidate.target===undefined||candidate.target===o.target)&&(x.skillName!=='穿雲'||o.accept===true));if(choice)return {action:'respond',...choice}}return reply(null);}
 if(r.phase==='play'){
  let c=card('桃');if(c&&p.hp<p.maxHp)return play(c);c=hand.find(c=>c.slot&&!p.equip[c.slot]);if(c)return play(c);c=card('無中生有');if(c)return play(c);
  if(late){const better=endgame.upgrade(r,p,foes,core);if(better)return play(better)}
  const choice15=newPolicy15?.active();if(choice15)return choice15;
 if(c14.enabled(r)){
  const costOK=c=>hand.some(k=>k!==c&&(difficulty==='easy'||value(k)<=(p.hp<=2?5:6)||c.name==='逆轉軍機'&&p.hp===1));
  for(const n of ['整軍','逆轉軍機']){c=card(n);if(c&&costOK(c)&&!c14.used(r,n))return play(c)}
  for(const n of ['斷糧奇襲','封關令','十面埋伏','破陣令','烈焰箭雨','奇兵調度','分兵策']){
   c=card(n);if(!c)continue;
   const q=foes.find(q=>c14.delayed.has(n)?!q.judge.some(k=>k.name===n):n==='破陣令'?q.equip.armor&&!c14.armorOff(r,q)&&(difficulty==='easy'||(core.canSlash12(r,p)&&slash()&&core.legal(r,p,q.id))||hand.some(k=>['烈焰箭雨','十面埋伏','決鬥'].includes(k.name))):!['奇兵調度','分兵策'].includes(n));
   if(q)return play(c,n==='烈焰箭雨'?{targets:foes.slice(0,2).map(q=>q.id)}:{target:q.id});
   if(n==='奇兵調度'){const aq=live.filter(q=>q!==p&&ally(q)).sort((a,b)=>a.hand.length-b.hand.length)[0];if(aq)return play(c,{target:aq.id})}
   if(n==='分兵策'&&costOK(c)&&!c14.used(r,n)){const allyQ=live.filter(q=>q!==p&&ally(q)).sort((a,b)=>a.hand.length-b.hand.length||a.hp-b.hp)[0];if(allyQ)return play(c,{target:allyQ.id})}
  }
 }
 if(difficulty!=='easy'&&p.hero==='周瑜'&&!p.skills['反間']&&hand.length>=2&&foes.some(q=>q.hp<=2))return skill('反間',[],foes.find(q=>q.hp<=2));
 const newSkill=aiPolicy?.active();if(newSkill)return newSkill;
 const proposed=core.exp.propose(r,p,'play',policy12);if(proposed)return {action:'skill',...proposed};
 const injured=live.find(q=>ally(q)&&q.hp<q.maxHp);
 if(difficulty!=='easy'&&p.hero==='孫尚香'&&!p.skills['結姻']&&hand.length>=2){
  const cost=cheap().slice(0,2),total=cost.reduce((n,c)=>n+value(c),0);
  const q=live.filter(q=>q!==p&&ally(q)&&male(q)&&q.hp<q.maxHp).sort((a,b)=>a.hp-b.hp||relations.affinity(b)-relations.affinity(a))[0];
  if(q&&(p.hp<p.maxHp||q.hp<=2)&&total<=(p.hp<p.maxHp&&q.hp<=2?13:8))return skill('結姻',cost,q);
 }
 if(difficulty!=='easy'&&p.hero==='貂蟬'&&!p.skills['離間']&&hand.length){
  const paid=cheap()[0],candidates=foes.filter(male),pairs=[];
  // Use only public hand counts and inferred hostile affiliation. No forced ally duel.
  for(const victim of candidates)for(const source of candidates)if(victim!==source&&!(victim.hero==='諸葛亮'&&!victim.hand.length)){
   const score=3+(victim.hp===1?3:0)+Math.max(0,3-victim.hand.length)+Math.min(3,source.hand.length*.45)-value(paid)*.8+Math.max(0,-relations.affinity(victim))*.2;
   pairs.push({victim,source,score});
  }
  pairs.sort((a,b)=>b.score-a.score);
  if(pairs[0]?.score>(p.hp<=2?4:2)&&value(paid)<=(p.hp<=2?4:6)){const {victim,source}=pairs[0];return {...skill('離間',[paid],source),victim:victim.id}}
 }
 if(p.hero==='華佗'&&!p.skills['青囊']&&injured&&hand.length){
  const target=difficulty==='easy'?injured:live.filter(q=>ally(q)&&q.hp<q.maxHp).sort((a,b)=>a.hp-b.hp||Number(b===p)-Number(a===p))[0],paid=cheap()[0];
  if(difficulty==='easy'||value(paid)<=(target.hp<=1?8:5)||target===p&&p.hp<=1&&paid.name!=='桃')return skill('青囊',[paid],target);
 }
 if(p.hero==='孫權'&&!p.skills['制衡']&&cheap().some(c=>value(c)<=2))return skill('制衡',cheap().filter(c=>value(c)<=2));
 if(p.hero==='黃蓋'&&p.hp>2&&hand.length<3)return skill('苦肉');
 if(p.hero==='劉備'&&p.hp<p.maxHp&&(p.skills['仁德']||0)<2&&hand.length>=3){let q=live.find(q=>q!==p&&ally(q));if(q)return skill('仁德',cheap().slice(0,2),q);}
 c=card('桃園結義');if(c&&injured&&!foes.some(q=>q.hp<q.maxHp))return play(c);
 for(const n of ['過河拆橋','順手牽羊','樂不思蜀','決鬥']){c=card(n);if(!c)continue;let q=late&&n==='決鬥'?endgame.duelTarget(p,foes):foes.find(q=>n==='樂不思蜀'?q.hero!=='陸遜'&&!q.judge.some(k=>k.name===n):n==='決鬥'?!(q.hero==='諸葛亮'&&!q.hand.length): (q.hand.length||(!late&&q.judge.length)||Object.values(q.equip).some(Boolean))&&(n!=='順手牽羊'||q.hero!=='陸遜'&&(p.hero==='黃月英'||distance(q)<=1)));if(q)return play(c,{target:q.id});}
 if(difficulty==='easy'&&live.length===2&&foes.length===1){for(const n of ['南蠻入侵','萬箭齊發']){c=card(n);if(c)return play(c);}}
 if(difficulty!=='easy'){
 c=card('借刀殺人');if(c){for(const q of live.filter(q=>q!==p&&q.equip.weapon)){const victim=foes.find(t=>t!==q&&!(t.hero==='諸葛亮'&&!t.hand.length)&&core.legal(r,q,t.id));if(victim)return play(c,{target:q.id,victim:victim.id});}}
 for(const n of ['南蠻入侵','萬箭齊發']){c=card(n);if(c&&foes.length>live.filter(q=>q!==p&&ally(q)).length)return play(c);}
 c=card('五穀豐登');if(c&&hand.length<=(late&&live.length===2&&p.hp>=3?1:3))return play(c);
 for(const [hero,n,test] of [['甘寧','過河拆橋',c=>['♠','♣'].includes(c.suit)],['大喬','樂不思蜀',c=>c.suit==='♦']]){if(p.hero!==hero)continue;c=cheap().find(c=>value(c)<=2&&test(c));let q=foes.find(q=>n==='樂不思蜀'?q.hero!=='陸遜'&&!q.judge.some(k=>k.name===n):q.hand.length||q.judge.length||Object.keys(q.equip).length);if(c&&q)return play(c,{as:n,target:q.id});}
 }
 c=slash();const blocked=(q,k)=>p.equip.weapon?.name!=='青釭劍'&&!c14.armorOff(r,q)&&q.equip.armor?.name==='仁王盾'&&['♠','♣'].includes(k?.suit);const slashPriority=(q,k=c)=>priority(q)-(aiPolicy?.preferredSlash(q)||0)-(newPolicy15?.preferredSlash(q,k)??ai15.recoverySlashBonus(r,p,q,k))-(p.hero==='黃忠'&&distance(q)>=2&&!core.exp.state(r).turnFlags[p.id+':穿雲']&&q.hp>=2?3:0)-(p.hero==='夏侯淵'&&core.exp.bypassDistance(r,p)&&distance(q)>(p.equip.weapon?.range||1)?2:0)-(p.hero==='魏延'&&p.hp<=2&&q.hp<=2?2:0);let targets=live.filter(q=>enemy(q)&&core.legal(r,p,q.id)).sort((a,b)=>difficulty==='easy'?0:slashPriority(a)-slashPriority(b));let t=targets.find(q=>!blocked(q,c));if(!t&&c){let red=hand.find(k=>['♥','♦'].includes(k.suit)&&(k.name==='殺'||p.hero==='關羽'||p.hero==='趙雲'&&k.name==='閃'));if(red&&targets.length){c=red;t=targets[0];}}if(c&&difficulty!=='easy'&&(p.hero==='孫策'||targets.some(q=>q.hero==='華雄'&&p.hp<p.maxHp&&!rules15.used(r,q,'恃勇','round')))){
 const options=targets.flatMap(q=>hand.filter(k=>k.name==='殺'&&!blocked(q,k)).map(k=>({q,k,score:slashPriority(q,k)}))).sort((a,b)=>a.score-b.score);
 if(options.length){t=options[0].q;c=options[0].k}
 }if(t&&c&&core.canSlash12(r,p))return play(c,{target:t.id,...(c.name==='殺'?{}:{as:'殺'})});if(t&&!c&&p.equip.weapon?.name==='丈八蛇矛'&&hand.length>=2&&!r.used)return {action:'play',cardIds:cheap().slice(0,2).map(c=>c.id),target:t.id};if(t&&!c&&difficulty!=='easy'&&p.hero==='劉備'&&p.role==='主公'&&!p.skills?.激將失敗&&(!r.used||p.equip.weapon?.name==='諸葛連弩')&&live.some(q=>q!==p&&ally(q)&&['關羽','張飛','趙雲','諸葛亮','馬超','黃月英','黃忠','魏延','龐統','馬岱','姜維','法正'].includes(q.hero)))return skill('激將',[],t);return {action:'end'};}
 if(r.phase==='lordAssist'){let q=live.find(q=>q.id===x.source);if(!ally(q))return reply(null);let c=card(x.assistNeed)||hand.find(c=>x.assistNeed==='殺'&&(p.hero==='關羽'&&['♥','♦'].includes(c.suit)||p.hero==='趙雲'&&c.name==='閃')||x.assistNeed==='閃'&&(p.hero==='甄姬'&&['♠','♣'].includes(c.suit)||p.hero==='趙雲'&&c.name==='殺'));if(!c&&x.assistNeed==='殺'&&p.equip.weapon?.name==='丈八蛇矛'&&hand.length>=2)return reply(null,{cardIds:cheap().slice(0,2).map(c=>c.id)});return reply(c,c&&c.name!==x.assistNeed?{as:x.assistNeed}:{});}
 if(r.phase==='discard'){const base=newPolicy15?newPolicy15.cost:aiPolicy?aiPolicy.cost:value;return {action:'discard',cardIds:(late?endgame.discardOrder(p,base):[...hand].sort((a,b)=>base(a)-base(b))).slice(0,Math.max(0,hand.length-core.limit12(r,p))).map(c=>c.id)};}
 if(r.phase==='dodge'||r.phase==='group'&&['萬箭齊發','烈焰箭雨'].includes(x.card?.name)){if(!x.armorUsed&&!c14.armorOff(r,p)&&p.equip.armor?.name==='八卦陣'&&(r.phase==='group'||live.find(q=>q.id===x.source)?.equip.weapon?.name!=='青釭劍'))return reply(null,{armor:true});let c=card('閃')||hand.find(c=>p.hero==='趙雲'&&c.name==='殺'||p.hero==='甄姬'&&['♠','♣'].includes(c.suit));if(!c&&p.hero==='曹操'&&p.role==='主公'&&!x.lordAsked&&live.some(q=>q!==p&&['司馬懿','夏侯惇','張遼','許褚','郭嘉','甄姬','曹仁','夏侯淵','典韋','荀彧','張郃','徐晃'].includes(q.hero)))return reply(null,{lordSkill:true});return reply(c,c&&c.name!=='閃'?{as:'閃'}:{});}
 if(['borrow','follow'].includes(r.phase)){const t=live.find(q=>q.id===x.target);if(!t||t===p||!core.legal(r,p,t.id)||ally(t)||!p.equip.weapon)return reply(null);
  if(difficulty!=='easy'&&p.equip.weapon?.name!=='青釭劍'&&!c14.armorOff(r,t)&&t.equip.armor?.name==='仁王盾'){
   const red=hand.find(k=>['♥','♦'].includes(k.suit)&&(k.name==='殺'||p.hero==='關羽'||p.hero==='趙雲'&&k.name==='閃'));
   if(red)return reply(red,red.name==='殺'?{}:{as:'殺'});
   // A forced attack may still preserve the weapon; do not change its game rule.
  }
 }
 if(['duel','borrow','follow','group'].includes(r.phase)){const a=slashReply();if(a.cardId===null&&!a.cardIds&&p.hero==='劉備'&&p.role==='主公'&&!x.lordAsked&&(r.phase==='duel'||r.phase==='group'&&x.card?.name==='南蠻入侵')&&live.some(q=>q!==p&&['關羽','張飛','趙雲','諸葛亮','馬超','黃月英','黃忠','魏延','龐統','馬岱','姜維','法正'].includes(q.hero)))return reply(null,{lordSkill:true});return a;}
 if(r.phase==='rescue'){let t=live.find(q=>q.id===x.target);if(!t||!ally(t))return reply(null);let c=card('桃');if(c)return reply(c);c=p.hero==='華佗'&&p.id!==r.turn&&hand.find(c=>['♥','♦'].includes(c.suit));return c?reply(c,{as:'桃'}):reply(null);}
 if(r.phase==='tuxi'){let targets=foes.filter(q=>q.hand.length).slice(0,2).map(q=>q.id);return targets.length>=1?reply(null,{cardId:-1,targets}):reply(null);}
 if(r.phase==='damageSkill'){let src=live.find(q=>q.id===x.source);if(x.skillName==='奸雄')return reply(null,{cardId:-1});if(x.skillName==='反饋'&&src){let slot=Object.keys(src.equip).find(k=>src.equip[k])||(src.hand.length?'hand':null);if(slot)return reply(null,{cardId:-1,slot});}return reply(null);}
 if(r.phase==='swordOffer')return reply(null,{cardId:enemy(live.find(q=>q.id===x.target))&&!!slash()?-1:null});
 if(r.phase==='swordPay')return reply(hand.length>2?cheap()[0]:null);
 if(r.phase==='axe'&&hand.length>=2&&enemy(live.find(q=>q.id===x.target))){let t=live.find(q=>q.id===x.target),cost=cheap().slice(0,2);if(difficulty==='easy'||t.hp<=1||cost.reduce((n,c)=>n+value(c),0)<=8)return reply(null,{cardIds:cost.map(c=>c.id)});}
 if(r.phase==='gangliePay'&&hand.length>=2&&p.hp<=2)return reply(null,{cardId:-1,cardIds:cheap().slice(0,2).map(c=>c.id)});
 if(r.phase==='liuli'){let opt=core.liuliOptions(r,p).find(o=>o.targets.some(id=>foes.some(q=>q.id===id)));if(opt)return reply(null,{cardId:opt.cardId??null,slot:opt.slot,target:opt.targets.find(id=>foes.some(q=>q.id===id))});}

 if(r.phase==='harvest'){
  const pool=r.harvest.cards;
  if(difficulty==='easy')return reply(pool.find(c=>c.name==='桃')||pool[0]);
  const score=c=>value(c)+(c.name==='桃'&&p.hp<p.maxHp?4:0)+(c.name==='閃'&&!hand.some(k=>k.name==='閃')?3:0)+(c.slot&&!p.equip[c.slot]?2:0);
  return reply([...pool].sort((a,b)=>score(b)-score(a))[0]);
 }
 if(r.phase==='yijiGive'){let c=x.yijiCards[0];let q=difficulty==='hard'&&hand.length>=2?live.filter(q=>q!==p&&ally(q)&&relations.affinity(q)>=3&&(q.hp<=2||q.hand.length===0)).sort((a,b)=>a.hp-b.hp||a.hand.length-b.hand.length)[0]:null;return reply(c,{target:(q||p).id});}
 if(r.phase==='trickpick'){let t=r.players.find(q=>q.id===x.target);if(late){const choice=endgame.trickSlot(r,p,t,{core,enemy});if(choice)return reply(null,choice)}if(difficulty==='hard'&&t.equip.weapon?.name==='諸葛連弩')return reply(null,{slot:'weapon'});if(difficulty==='hard'&&t.equip.armor)return reply(null,{slot:'armor'});if(t.equip.armor?.name==='仁王盾'&&enemy(t))return reply(null,{slot:'armor'});if(live.length===2&&enemy(t)&&t.equip.plus)return reply(null,{slot:'plus'});return reply(null,t.hand.length?{slot:'hand'}:t.judge.length?{slot:'judge',judgeId:t.judge[0].id}:{slot:Object.keys(t.equip).find(k=>t.equip[k])});}
 if(r.phase==='bow'){let t=live.find(q=>q.id===x.target);return reply(null,{slot:t&&enemy(t)?(['plus','minus'].find(k=>t.equip[k])||null):null});}
 if(r.phase==='naked')return reply(null,{cardId:foes.some(q=>distance(q)<=(p.equip.weapon?.range||1))&&slash()?-1:null});
 if(['lianying','tiandu','luoshen','ganglie','yiji','tieqi'].includes(r.phase))return {action:'respond',cardId:-1};
 return reply(null);
}
function sweep(){pruneWaiting121();if(Date.now()-lastEntrySweepRc14>=30000){entryPrune112();lastEntrySweepRc14=Date.now()}for(const r of rooms.values())try{if(r.players.filter(p=>!p.bot).every(p=>Date.now()-p.lastSeen>ROOM_TTL)){collect(r);rooms.delete(r.code);continue}if(r.winner)settle(r);else if(!botStep(r))expire(r)}catch(e){console.error('Timeout settlement failed',r.code,e.message);try{expire(r)}catch(err){console.error('Fallback settlement failed',r.code,err.message)}}}
function actionContext123(r,p){const sig=JSON.stringify([r.roomId117??=crypto.randomBytes(12).toString('hex'),r.matchId||'',r.winner?'finished':r.started?'active':'lobby',r.host,r.players.map(q=>[q.id,!!q.bot])]);if(r.actionCtx123?.sig!==sig)r.actionCtx123={sig,token:crypto.randomBytes(12).toString('hex')};return r.actionCtx123.token}
function view(r,p){let lobby=!!(r.winner&&p.returned);return {actionContext123:actionContext123(r,p),autoControlRevision:p.autoControlRevision||0,roomId117:!r.started?r.roomId117:undefined,waiting121:!r.started?{grace:WAIT_GRACE121/1000,event:r.waitEvent121&&Date.now()/1000-r.waitEvent121.at<60?r.waitEvent121:null}:undefined,private:!!r.private,settings:settings(r),resultUntil:r.resultUntil,matchId:r.matchId,revision:r.revision||0,deadline:r.deadline,serverNow:Date.now(),code:r.code,name:r.name,capacity:r.capacity,botDifficulty:r.botDifficulty||'normal',started:r.started&&!lobby,phase:lobby?'lobby':r.phase||'lobby',me:p.id,host:r.host,lord:r.lord,turn:r.turn,slashUsed:!!r.used,exp12:{roundUsed:p.hero==="張角"?!!r.expansion12?.roundFlags?.[p.id+":雷引"]:undefined,slashAllowed:core.canSlash12(r,p),distanceFree:r.turn===p.id&&core.exp.bypassDistance(r,p),attackRange:core.range13(r,p),handLimit:r.phase==="discard"&&r.turn===p.id?core.limit12(r,p):p.hp,used:r.expansion12?.turnFlags?Object.keys(r.expansion12.turnFlags).filter(k=>k.startsWith(p.id+":")).map(k=>k.slice(p.id.length+1)):[]},exp13:{active:core.ex13.available(r,p),roads:core.ex13.roads(r)},exp15:{active:core.ex15.available(r,p),options:core.ex15.options(r,p),status:rules15.status(r,p)},cards14:{enabled:c14.enabled(r),used:Object.keys(r.cards14Flags||{}).filter(k=>r.cards14Flags[k]===true),sealPass:!!r.cards14Flags?.sealPass,armorOff:r.cards14Flags?.armorOff||[],weaponUsed:Object.keys(r.cards14Flags?.weapon?.[p.id]||{}),armorUsed:Object.keys(r.cards14ArmorUsed?.[p.id]||{})},skipPlay:!!r.skipPlay,naked:!!r.naked,winner:lobby?undefined:r.winner,result:r.winner?r.players.map(q=>({id:q.id,won:r.winner==='主公與忠臣'?['主公','忠臣'].includes(q.role):q.role===r.winner})):undefined,logs:r.logs,logOrder175:r.logOrder175||[],chainFx175:r.chainFx175||[],combatFx:r.combatFx||[],groupCastFx:r.groupCastFx||[],skillFx164:r.skillFx164||[],cards14Fx:r.started&&!lobby&&c14.enabled(r)?r.cards14Fx||[]:[],pending:r.pending?{expOptions12:r.phase==="exp12"&&r.pending.actor===p.id?r.pending.expOptions12:undefined,liuliOptions:r.phase==='liuli'&&r.pending.actor===p.id?core.liuliOptions(r,p):undefined,guanxingCards:r.pending.actor===p.id?r.pending.guanxingCards:undefined,actor:r.pending.actor,assistNeed:r.pending.assistNeed,lordAsked:r.pending.lordAsked,source:r.pending.source??r.counter?.source,lastCaster:r.counter?.lastCaster,skillName:r.pending.skillName,judgeCard:r.pending.judgeCard,yijiCards:r.pending.actor===p.id?r.pending.yijiCards:undefined,target:r.pending.target,counterCount:r.pending.counterCount,armorUsed:r.pending.armorUsed,cardName:r.pending.card?.name}:null,pool:r.harvest?.cards||[],harvestPublic:!lobby&&!r.winner&&r.harvestPublic?{...r.harvestPublic,cards:r.harvestPublic.cards.map(c=>({...c})),order:[...r.harvestPublic.order],skipped:r.harvestPublic.skipped.map(x=>({...x}))}:null,role:p.role,offers:(p.offers||[]).map(h=>({name:h,hp:heroes[h][0]+(p.role==='主公'&&r.capacity>=5?1:0),faction:heroes[h][1],skill:heroes[h][2]+(p.role==='主公'?({孫權:'、救援',曹操:'、護駕',劉備:'、激將'}[h]||''):'')})),skills:p.skills||{},hand:p.hand||[],deckCount:r.deck?.length,discardCount:r.discard?.length,players:r.players.map(q=>({id:q.id,name:q.name,bot:!!q.bot,autoPlay:!!(r.started&&!r.winner&&q.alive!==false&&q.autoPlay),autoControlled:!!(r.started&&!r.winner&&!q.bot&&q.alive!==false&&(q.autoPlay||!online(q))),avatar:q.avatar,online:online(q),holdSeconds121:!r.started&&!q.bot&&!online(q)?Math.max(0,Math.floor((WAIT_GRACE121-(Date.now()-q.lastSeen))/1000)):undefined,ready:lobby?!!q.bot:q.ready,settling:!!(r.winner&&!q.bot&&!q.returned),role:q.id===p.id||q.id===r.lord||q.alive===false||r.winner?q.role:undefined,hero:q.hero,hp:q.hp,maxHp:q.maxHp,alive:q.alive,faction:q.hero?heroes[q.hero][1]:undefined,judge:q.judge||[],equip:q.equip||{},handCount:q.hand?.length||0,...(r.started&&!lobby&&!r.winner&&q.alive&&q.hero?{attackRange:core.range13(r,q),distanceFromMe:q!==p&&p.alive?core.dist12(r,p,q):undefined,wind:rules15.publicStatus(r,q)}:{})}))}}
const entryReceipts112=new Map();let lastEntrySweepRc14=0;
function entryKey112(a){return typeof a.visitor==='string'&&/^[a-fA-F0-9-]{36}$/.test(a.visitor)&&typeof a.entryId==='string'&&/^[a-f0-9]{32}$/.test(a.entryId)?a.visitor.toLowerCase()+':'+a.entryId:null}
function entryPrune112(){const now=Date.now();for(const [k,v] of entryReceipts112)if(now-v.at>600000)entryReceipts112.delete(k);while(entryReceipts112.size>4096)entryReceipts112.delete(entryReceipts112.keys().next().value)}
const skillActions13=new Set(['獻策','封路','亂策','移陣','截糧','鐵騎令']);
function isSkillAction13(r,a){return a.action==='skill'&&skillActions13.has(a.skill)||a.action==='respond'&&r.phase==='exp12'&&(core.ex13.prompts.has(r.pending?.skillName)||rules15.prompts.has(r.pending?.skillName))}
function receiptSignature13(a){
 const parts=Object.keys(a).filter(k=>!['code','secret','avatar','visitor','requestId'].includes(k)).sort().map(k=>[k,a[k]]);
 return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
// Hero offers are immutable while other players select. Accept only revisions
// from the lifetime of this particular offer; reset preserves room revision.
function currentOfferRevision(r,p,a){
 return a.action==='select'&&r.started&&!r.winner&&['lord','select'].includes(r.phase)&&
  !p.hero&&!p.autoPlay&&Array.isArray(p.offers)&&p.offers.includes(a.hero)&&
  Number.isInteger(p.offerRevision)&&Number.isInteger(a.revision)&&
  a.revision>=p.offerRevision&&a.revision<(r.revision||0);
}
function act(a){
 pruneWaiting121();let entryKey=null;
 if(['create','join','resume_entry'].includes(a.action)){
  entryKey=entryKey112(a);if(a.action==='resume_entry'&&!entryKey)fail('無效連線紀錄');
  if(entryKey){entryPrune112();const receipt=entryReceipts112.get(entryKey);
   if(receipt){const room=rooms.get(receipt.code),player=room?.players.find(p=>!p.bot&&p.secret===receipt.secret);if(!player)fail('房間不存在',retiredReason121(receipt.code,receipt.secret));player.lastSeen=Date.now();migrate(room);expire(room);return {...view(room,player),secret:player.secret}}
   if(a.action==='resume_entry')return {entryNotFound:true}
  }
 }
 if(a.action==='balanceStats'){const n=a.capacity??0;if(![0,4,5,6,7,8].includes(n))fail('無效統計人數');return balance.snapshot(Object.keys(heroes),n);}
 if(a.action==='list')return {rooms:[...rooms.values()].filter(r=>r.players.length).map(r=>({code:r.code,game:'sgs',name:r.name||'三國殺',private:!!r.private,host:r.players.find(p=>p.id===r.host)?.name||'',count:r.players.length,capacity:r.capacity,phase:r.winner?'end':r.started?'play':'lobby',roomId117:r.roomId117??=crypto.randomBytes(12).toString('hex')}))};let r,p;if(a.action==='create'){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));let capacity=Number(a.capacity);if(!Number.isInteger(capacity)||capacity<4||capacity>8)fail('人數須為4至8');if(!String(a.name||'').trim())fail('請輸入暱稱');if(a.private&&!String(a.password||'').trim())fail('請設定密碼');r={code,capacity,roomId117:crypto.randomBytes(12).toString('hex'),players:[],started:false,name:String(a.roomName||'三國殺').slice(0,40),private:!!a.private,passwordHash:a.private?crypto.createHash('sha256').update(String(a.password)).digest('hex'):null};rooms.set(code,r)}else{r=rooms.get(String(a.code||'').toUpperCase());if(!r)fail('房間不存在',retiredReason121(String(a.code||'').toUpperCase(),a.secret))}
if(['create','join'].includes(a.action)){if(a.action==='join'&&a.roomId117!==undefined&&a.roomId117!==r.roomId117)fail('房間已變更，請重新選擇房間');if(a.action==='join'&&a.joinMode117==='spectate')fail('此遊戲不支援觀戰');if(a.action==='join'&&r.private&&crypto.createHash('sha256').update(String(a.password||'')).digest('hex')!==r.passwordHash)fail('房間密碼錯誤');if(a.action==='join'&&typeof a.visitor==='string'&&/^[a-fA-F0-9-]{36}$/.test(a.visitor)){const old=r.players.find(p=>!p.bot&&p.visitor===a.visitor.toLowerCase());if(old){if(a.secret&&old.secret===a.secret){old.lastSeen=Date.now();return {...view(r,old),secret:old.secret}}fail('已有座位，請使用原瀏覽器重新連線')}}
if(r.started||r.players.length>=r.capacity)fail('房間已滿或已開始');let name=String(a.name||'').trim().slice(0,24);if(!name)fail('請輸入暱稱');p={id:token().slice(0,12),secret:token(),name,avatar:typeof a.avatar==='string'&&/^pw(?:[0-9]|[1-5][0-9])f[0-7]$/.test(a.avatar)?a.avatar:'pw0f0',visitor:typeof a.visitor==='string'&&/^[a-fA-F0-9-]{36}$/.test(a.visitor)?a.visitor.toLowerCase():undefined,ready:false,lastSeen:Date.now()};r.players.push(p);r.revision=(r.revision||0)+1;if(!r.host)r.host=p.id;if(entryKey){entryReceipts112.set(entryKey,{code:r.code,secret:p.secret,at:Date.now()});while(entryReceipts112.size>4096)entryReceipts112.delete(entryReceipts112.keys().next().value)};return {...view(r,p),secret:p.secret}}
p=r.players.find(p=>!p.bot&&p.secret===a.secret);if(!p)fail('無效房間憑證',retiredReason121(r.code,a.secret));p.lastSeen=Date.now();migrate(r);if(a.action!=='state'&&typeof a.requestId==='string'&&p.requests?.includes(a.requestId)){
 const prior=p.skillReceipts13?.get(a.requestId);
 if(prior&&prior!==receiptSignature13(a))fail('重複請求內容不同，請重新同步');
 // Exact replays return current state without applying any skill twice, even after phase/match changed.
 if(expire(r)){}return view(r,p);
 }if(a.action!=='autoPlay'&&expire(r)&&!['state','leave'].includes(a.action))fail('操作已超時，請重新確認');if(['leave','close_room','reset'].includes(a.action)&&a.actionContext123!==undefined&&a.actionContext123!==actionContext123(r,p))fail('房間狀態已變更，請重新確認操作');const guarded13=isSkillAction13(r,a)||(a.action==='respond'&&r.phase==='exp12'&&c14.prompts.has(r.pending?.skillName))||(a.action==='play'&&p.hand?.some(c=>c.id===a.cardId&&Object.hasOwn(c14.names,c.name)));
 if(guarded13&&(!Number.isInteger(a.revision)||typeof a.requestId!=='string'||!(/^[a-zA-Z0-9_-]{8,96}$/.test(a.requestId))))fail('技能操作需要最新狀態，請重新同步');
 if(!['state','leave','autoPlay','reset'].includes(a.action)&&a.revision!==undefined&&a.revision!==(r.revision||0)&&!currentOfferRevision(r,p,a))fail('操作已過期，請重新確認');if(p.autoPlay&&['skill','play','respond','discard','end','select'].includes(a.action))fail('請先取消電腦代打');const paceBefore12=paceSnapshot12(r);switch(a.action){case 'autoPlay':if(!r.started||r.winner||p.alive===false||typeof a.enabled!=='boolean')fail('目前無法切換代打');if((a.matchId!==undefined&&a.matchId!==r.matchId)||(Number.isInteger(a.revision)&&a.revision<r.matchRevision)||(a.autoControlRevision!==undefined&&a.autoControlRevision!==(p.autoControlRevision||0)))fail('代打狀態已更新，請重新確認');if(!!p.autoPlay!==a.enabled){p.autoPlay=a.enabled;p.autoControlRevision=(p.autoControlRevision||0)+1;if(a.enabled)balance.assist(r,p)}break;case 'state':break;case 'botDifficulty':if(r.started||p.id!==r.host||!['easy','normal','hard'].includes(a.difficulty))fail('無法調整電腦難度');r.botDifficulty=a.difficulty;break;case 'addBot':case 'fillBots':case 'removeBot':{if(r.started||p.id!==r.host)fail('僅房主可於等待房間調整電腦');if(a.action==='removeBot'){let q=r.players.find(q=>q.bot&&q.id===a.target);if(!q)fail('找不到電腦');r.players=r.players.filter(x=>x!==q)}else{if(r.players.length>=r.capacity)fail('房間已滿');do{let n=1;while(r.players.some(q=>q.name==='電腦 '+n))n++;r.players.push({id:token().slice(0,12),bot:true,name:'電腦 '+n,ready:true,lastSeen:Date.now()})}while(a.action==='fillBots'&&r.players.length<r.capacity)}break;}case 'reset':if(!r.winner)fail('尚未結算');p.returned=true;settle(r);break;case 'settings':if(r.started||p.id!==r.host)fail('僅房主可於開局前設定');{let next=settings(r);for(const [k,v] of Object.entries(a.settings||{})){if(['shuffle','cards14'].includes(k)?typeof v!=='boolean':!OPTIONS[k]?.includes(v))fail('無效設定');next[k]=v}r.settings=next;}break;case 'skill':case 'play':case 'respond':case 'discard':case 'end':core.action(r,p,a);break;case 'capacity':{let n=Number(a.capacity);if(r.started||p.id!==r.host||!Number.isInteger(n)||n<4||n>8||n<r.players.length)fail('無法調整房間人數');r.capacity=n;break}case 'ready':if(r.started)fail('已開始');p.ready=!p.ready;break;case 'start':if(!r.started&&r.players.some(q=>!q.bot&&q!==p&&Date.now()-q.lastSeen>=30000))fail('仍有玩家離線，請等待重新連線或移除離線座位');if(p.id!==r.host||r.started||r.players.length!==r.capacity||!r.players.every(x=>x.ready))fail('須滿員且全員準備，由房主開始');r.started=true;setup(r);break;case 'select':select(r,p,a.hero,true);break;case 'close_room':if(r.started||p.id!==r.host||r.players.some(q=>q.settling))fail('無法解散');remember121(r,r.players,'room_dissolved',Date.now());rooms.delete(r.code);return {};case 'leave':if(r.started&&r.phase!=='finished'){balance.assist(r,p);p.bot=true;p.secret=undefined;p.visitor=undefined;p.ready=true;}else if(r.started){collect(r);p.bot=true;p.secret=undefined;p.visitor=undefined;p.returned=true;settle(r);}else r.players=r.players.filter(x=>x!==p);if(!r.players.some(q=>!q.bot)){collect(r);rooms.delete(r.code);}else{if(r.host===p.id)r.host=r.players.find(q=>!q.bot).id;r.revision=(r.revision||0)+1;}return {};default:fail('未知操作')}if(a.action!=='state'){if(typeof a.requestId==='string'){(p.requests??=[]).push(a.requestId);
 // RC1: ordinary actions also bind their receipt to the exact payload.
 (p.skillReceipts13??=new Map()).set(a.requestId,receiptSignature13(a));
 if(p.requests.length>256){const old=p.requests.shift();p.skillReceipts13?.delete(old)}}r.revision=(r.revision||0)+1;if(a.action!=='autoPlay')clock(r,true);if(['start','select','skill','play','respond','discard','end'].includes(a.action))paceAfter12(r,paceBefore12,a.action);else if(a.action==='autoPlay'&&a.enabled)paceAfter12(r,paceBefore12,'takeover');}return view(r,p)}
const server=http.createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');if(req.method==='POST'&&['/api','/sgs/api'].includes(req.url)){try{let b='';for await(const c of req){b+=c;if(b.length>8192)fail('請求過大')}let v=act(JSON.parse(b));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}catch(e){res.statusCode=400;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:e.message,roomStatus121:e.roomStatus121}))}return}const routes={'/':'index.html','/practice.html':'practice.html','/art.js':'art.js','/lobby':'lobby.html','/sgs/':'index.html','/sgs/practice.html':'practice.html','/sgs/art.js':'art.js'};let f=Object.hasOwn(routes,req.url)?routes[req.url]:null;if(!f){res.statusCode=404;return res.end()}res.setHeader('Content-Type',f==='art.js'?'text/javascript; charset=utf-8':'text/html; charset=utf-8');fs.createReadStream(path.join(__dirname,f)).pipe(res)});if(require.main===module){setInterval(sweep,1000).unref();server.listen(process.env.PORT||3000,'0.0.0.0');}// Internal test diagnostic, never exposed through HTTP.
function audit(code){const r=rooms.get(code);if(!r?.deck)fail('No active deck');const cards=[...r.deck,...r.discard,...r.players.flatMap(p=>[...p.hand,...Object.values(p.equip),...p.judge]),...(r.attackCards||[]),...(r.activeTrick?[r.activeTrick]:[]),...(r.harvest?.cards||[]),...(['judgeSkill','tiandu'].includes(r.phase)&&r.pending?.judgeCard?[r.pending.judgeCard]:[]),...(r.pending?.yijiCards||[])];if(r.resolvingJudge)cards.push(r.resolvingJudge);const ids=cards.map(c=>c.id);const total=makeDeck().length+(c14.enabled(r)?c14.deck().length:0);if(ids.length!==total||new Set(ids).size!==total||ids.some(id=>!Number.isInteger(id)||id<0||id>=total))fail(`Card conservation: ${ids.length}/${total}, unique ${new Set(ids).size}, phase ${r.phase}`);return total}
// Private bridge data only. Never part of an HTTP game view.
const chatIds=new WeakMap();
function presence(){
 return Array.from(rooms.values(),r=>{
  if(!chatIds.has(r))chatIds.set(r,crypto.randomUUID());
  return {code:r.code,game:'sgs',name:r.name,capacity:r.capacity,count:r.players.length,
   room_id117:r.roomId117??=crypto.randomBytes(12).toString('hex'),password:r.private,phase:r.winner?'end':r.started?'playing':'lobby',chat_id:chatIds.get(r),
   players:r.players.filter(p=>!p.bot&&p.visitor&&p.secret).map(p=>({
    visitor:p.visitor,name:p.name,avatar:p.avatar,alive:p.alive!==false,
    proof:crypto.createHash('sha256').update(p.secret).digest('hex')
   }))};
 })
}
function botDiagnostics(code){const r=rooms.get(code);return {...(r&&botFailures15.get(r)||{})}}
module.exports={presence,server,act,expire,sweep,audit,settlements,acknowledge,botRelations,botAction,botDiagnostics};

