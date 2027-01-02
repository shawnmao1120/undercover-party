'use strict';
// Per-server, in-memory statistics. Completed aggregated seats only; no account/room details or persistent writes.
const VERSION='V2.0.3 Final';
const ROLES=['主公','忠臣','反賊','內奸'],MODES=['manual','automatic'],PLAY_MODES=['human','assisted','bot'],ALL=[...MODES,...PLAY_MODES,'pureHuman'];
const zero=()=>({offered:0,picked:0,wins:0});
function create(now=()=>Date.now()){
 const since=now(),rooms=new WeakMap();
 const newAggregate=()=>({totals:Object.fromEntries(ALL.map(m=>[m,0])),counts:new Map(),matches:0,duration:{under15:0,from15to30:0,from30to60:0,over60:0},composition:{pureHuman:0,assistedHuman:0,mixed:0}});
 const aggregate=newAggregate(),byCapacity=new Map([4,5,6,7,8].map(n=>[n,newAggregate()]));
 const state=room=>{let s=rooms.get(room);if(!s||s.match!==room.matchId){s={match:room.matchId,startedAt:now(),entries:new Map(),initial:new Map((room.players||[]).map(p=>[p,!!p.bot])),assisted:new Set(),done:false};rooms.set(room,s)}return s};
 function begin(room){if(room.matchId)state(room)}
 function bucket({counts},mode,role,hero){
  const key=[mode,role,hero].join('|');
  if(!counts.has(key))counts.set(key,zero());
  return counts.get(key);
 }
 function assist(room,player){
  if(!room.matchId||room.winner)return;
  const s=state(room);if(!s.done)s.assisted.add(player);
 }
 function select(room,player,hero,manual=false){
  if(!room.matchId||!ROLES.includes(player.role)||!Array.isArray(player.offers)||!player.offers.includes(hero))return;
  const s=state(room);
  if(s.done||s.entries.has(player))return;
  const initialBot=s.initial.has(player)?s.initial.get(player):!!player.bot;
  const mode=manual&&!player.bot&&!player.autoPlay?'manual':'automatic';
  if(!initialBot&&mode==='automatic')s.assisted.add(player);
  s.entries.set(player,{hero,role:player.role,offers:[...new Set(player.offers)],mode,initialBot});
 }
 function finish(room){
  const s=rooms.get(room);if(!s||s.match!==room.matchId||s.done||!room.winner)return false;
  s.done=true;
  const elapsed=Math.max(0,(now()-s.startedAt)/60000),length=elapsed<15?'under15':elapsed<30?'from15to30':elapsed<60?'from30to60':'over60';
  const controls=[...s.entries].map(([player,entry])=>({...entry,control:entry.initialBot?'bot':s.assisted.has(player)||player.bot||player.autoPlay?'assisted':'human'}));
  // A full-human result requires every original seat to have been human and to
  // finish without automatic selection, takeover, timeout or departure.
  const capacity=Number(room.capacity)||s.initial.size;
  const mixed=[...s.initial.values()].some(Boolean)||controls.some(e=>e.initialBot);
  const pure=!mixed&&capacity>=4&&capacity<=8&&s.initial.size===capacity&&controls.length===capacity&&controls.every(e=>e.control==='human')&&s.assisted.size===0;
  const composition=mixed?'mixed':pure?'pureHuman':'assistedHuman';
  for(const group of [aggregate,byCapacity.get(capacity)].filter(Boolean)){
   group.matches++;group.duration[length]++;group.composition[composition]++;
   for(const {hero,role,offers,mode,control} of controls){
    for(const m of [mode,control,...(pure?['pureHuman']:[])]){
     group.totals[m]++;
     for(const h of offers)bucket(group,m,role,h).offered++;
     const b=bucket(group,m,role,hero);b.picked++;
     if(room.winner==='主公與忠臣'?['主公','忠臣'].includes(role):room.winner===role)b.wins++;
    }
   }
  }
  s.entries.clear();s.initial.clear();s.assisted.clear();return true;
 }
 function snapshot(heroes,capacity=0){
  const {counts,matches,duration,composition,totals}=byCapacity.get(capacity)||aggregate;
  const rows=heroes.map(name=>({name,...Object.fromEntries(ALL.map(mode=>[mode,Object.fromEntries(ROLES.map(role=>[role,{...(counts.get([mode,role,name].join('|'))||zero())}]))]))}));
  const baselines=Object.fromEntries(ALL.map(mode=>[mode,Object.fromEntries(ROLES.map(role=>[role,rows.reduce((b,h)=>({picked:b.picked+h[mode][role].picked,wins:b.wins+h[mode][role].wins}),{picked:0,wins:0})]))]));
  return {version:VERSION,since,capacity,completedMatches:matches,duration:{...duration},composition:{...composition},selected:Object.fromEntries(MODES.map(m=>[m,totals[m]])),gameplay:Object.fromEntries(PLAY_MODES.map(m=>[m,totals[m]])),baselines,heroes:rows};
 }
 return {begin,select,assist,finish,snapshot};
}
module.exports={create,ROLES,MODES,PLAY_MODES,VERSION};
