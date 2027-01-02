'use strict';
const $=id=>document.getElementById(id), canvas=$('world'), ctx=canvas.getContext('2d'), mini=$('mini'), portrait=$('portrait');
// V1.1.0 REMAKE — a single shared coordinate model for browser and authoritative Worker.
const W=84,H=53,TW=45,TH=23, SIGHT=6.6, SPAWN={x:41.5,y:27.5};
const REMAKE_SPAWNS=[[41.5,27.5],[41.5,25.5],[40.5,28.5],[42.5,28.5],[40.5,25.5],[42.5,25.5],[39.5,29.5],[43.5,29.5],[39.5,24.5],[43.5,24.5],[40.5,30.5],[42.5,30.5],[41.5,24.5],[41.5,29.5],[41.5,30.5]];
const rooms=[
 {name:'駕駛艙',short:'駕駛',x:77,y:20,w:6,h:13,c:'#65c9f6',kind:'bridge',trim:1},
 {name:'通訊室',short:'通訊',x:65,y:29,w:9,h:7,c:'#a5b8f0',kind:'comms'},
 {name:'導航室',short:'導航',x:64,y:40,w:10,h:7,c:'#78bdfb',kind:'bridge',trim:1},
 {name:'醫療室',short:'醫療',x:21,y:20,w:10,h:12,c:'#9be9df',kind:'med'},
 {name:'氧氣室',short:'氧氣',x:65,y:20,w:9,h:6,c:'#93dd9d',kind:'oxygen'},
 {name:'觀測站',short:'觀測',x:45,y:40,w:13,h:9,c:'#c3b6eb',kind:'observation',trim:1},
 {name:'生活艙',short:'生活',x:51,y:20,w:8,h:12,c:'#e9b28b',kind:'quarters'},
 {name:'電力室',short:'電力',x:31,y:2,w:10,h:11,c:'#f4ca70',kind:'power',trim:1},
 {name:'中央大廳',short:'大廳',x:34,y:20,w:14,h:13,c:'#72ded9',kind:'hall',trim:3},
 {name:'監控室',short:'監控',x:65,y:9,w:9,h:7,c:'#7fbcec',kind:'security',trim:1},
 {name:'實驗室',short:'實驗',x:55,y:4,w:9,h:10,c:'#c0a3f3',kind:'lab',trim:1},
 {name:'倉庫',short:'倉庫',x:43,y:3,w:10,h:10,c:'#e3b67f',kind:'storage'},
 {name:'引擎室',short:'引擎',x:3,y:20,w:11,h:12,c:'#8ec7e6',kind:'engine',trim:1},
 {name:'反應爐',short:'反應',x:19,y:3,w:10,h:10,c:'#f1b66b',kind:'reactor',trim:1},
 {name:'冷卻室',short:'冷卻',x:4,y:6,w:11,h:10,c:'#79d9e4',kind:'coolant',trim:1},
 {name:'維修工坊',short:'維修',x:4,y:34,w:11,h:8,c:'#eab77c',kind:'workshop',trim:1},
 {name:'貨運艙',short:'貨運',x:25,y:41,w:16,h:10,c:'#cfac83',kind:'storage',trim:1},
 {name:'機庫',short:'機庫',x:7,y:44,w:14,h:7,c:'#adc9dd',kind:'hangar',trim:1}
];
const grid=Array.from({length:H},()=>Array(W).fill(null));
const corridor={name:'星際環廊',short:'環廊',c:'#8aa9ba',kind:'corridor'};
const service={name:'維修連絡廊',short:'連絡',c:'#8db1c5',kind:'service'};
function fill(x,y,w,h,r,emptyOnly=false){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(grid[j]&&i>=0&&i<W&&(!emptyOnly||!grid[j][i]))grid[j][i]=r}
function corridorRect(x,y,w,h,r=corridor){fill(x,y,w,h,r,true)}
// Chamfered chambers create a real stepped hull outline and central octagonal hub.
for(const r of rooms)for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){
 if(Math.min(x,r.w-1-x)+Math.min(y,r.h-1-y)<(r.trim||0))continue;
 grid[r.y+y][r.x+x]=r;
}
// Main ring, with stepped corners; independent interior cross links and bow bypass.
for(const q of [[19,15,42,3],[19,35,42,3],[15,18,3,17],[60,18,3,17],[17,16,5,3],[17,18,3,2],[58,16,4,3],[58,18,4,2],[15,33,5,3],[17,35,5,3],[58,33,5,3],[58,35,5,3],[31,18,3,17],[48,18,3,17],[18,24,43,3],[40,17,3,4],[40,32,3,4]])corridorRect(...q);
// Twin doors where practical; distinct side connectors create chase alternatives rather than cul-de-sacs.
for(const q of [[22,13,3,3],[25,13,3,3],[34,13,3,3],[37,13,3,3],[46,13,3,3],[49,13,3,3],[58,14,3,2],
 [24,18,3,3],[24,31,3,5],[54,18,3,3],[54,31,3,5],
 [14,10,4,3],[16,12,3,7],[8,16,3,3],[8,17,10,3],
 [13,23,3,3],[13,28,3,3],[14,36,4,3],[14,39,4,3],[17,37,3,7],[9,41,3,4],
 [29,37,3,5],[36,37,3,5],[48,37,3,4],[54,37,3,4],
 [60,16,16,3],[62,22,4,3],[62,30,4,3],[62,26,14,3],[60,36,16,3],[74,17,3,22],[75,22,3,3],[75,29,3,3],
 [67,15,3,2],[67,38,3,3],[70,38,3,3]])corridorRect(...q);
const tacticalPaths=[
 {x:29,y:7,w:2,h:2,a:'反應爐',b:'電力室'},
 {x:41,y:7,w:2,h:2,a:'電力室',b:'倉庫'},
 {x:53,y:8,w:2,h:2,a:'倉庫',b:'實驗室'},
 {x:41,y:45,w:4,h:2,a:'貨運艙',b:'觀測站'},
 {x:60,y:26,w:5,h:3,a:'星際環廊',b:'艦首連絡廊'}
];
for(const p of tacticalPaths)corridorRect(p.x,p.y,p.w,p.h,service);
function tile(x,y){return grid[Math.floor(y)]?.[Math.floor(x)]??null}
const props=[];
function prop(x,y,type,color,room){props.push({x,y,type,color,room})}
for(const r of rooms){
 const {x,y,w,h,c,kind}=r,l=x+1.6,rt=x+w-1.6,t=y+1.7,b=y+h-1.7;
 const kinds={hall:['plant','bench','bench','plant'],bridge:['console','console','screen','bench'],comms:['console','screen','screen','bench'],security:['screen','console','cabinet','bench'],med:['bed','bed','cabinet','console'],oxygen:['plant','plant','tank','tank'],engine:['reactor','reactor','console','tank'],reactor:['reactor','reactor','console','tank'],power:['cabinet','cabinet','console','tank'],storage:['crate','crate','crate','crate'],observation:['screen','plant','bench','console'],quarters:['bed','bed','table','plant'],lab:['tank','console','table','cabinet'],coolant:['tank','tank','reactor','console'],workshop:['cabinet','console','crate','bench'],hangar:['crate','console','crate','tank']};
 const p=kinds[kind]||kinds.storage;[[l,t],[rt,t],[l,b],[rt,b]].forEach(([a,b],i)=>{if(tile(a,b)===r)prop(a,b,p[i],c,r)});
 if(['storage','workshop','reactor','lab','power','comms'].includes(kind))prop(x+1.65,y+h/2,kind==='storage'?'crate':kind==='reactor'?'tank':'cabinet',c,r);
}
const tacticalCover=[{x:69.5,y:13.5,room:9},{x:25.5,y:23.5,room:3},{x:60.5,y:11.5,room:10},{x:11.5,y:37.5,room:15}];
for(const p of tacticalCover){const r=rooms[p.room];prop(p.x,p.y,'cover',r.c,r)}
// Centre hologram and the engine/shuttle silhouettes have genuine collision footprints.
prop(41.5,22.5,'hologram',rooms[8].c,rooms[8]);
prop(12.5,47.5,'shuttle',rooms[17].c,rooms[17]);
// Extra room furnishings: each placed on checked walkable land; collisions are shared.
for(const [i,x,y,type] of [
 [8,37.5,21.5,'plant'],[8,45.5,21.5,'plant'],[8,37.5,31.5,'bench'],[8,45.5,31.5,'bench'],
 [8,36.5,28.5,'bench'],[8,46.5,28.5,'bench'],
 [0,78.5,26.5,'console'],[1,71.5,34.5,'dish'],[2,68.5,41.5,'navigation'],
 [3,23.5,28.5,'bed'],[3,27.5,30.5,'medPod'],[4,67.5,22.5,'plant'],[4,71.5,23.5,'plant'],
 [5,51.5,42.5,'navigation'],[5,54.5,46.5,'bench'],[6,54.5,22.5,'table'],[6,56.5,29.5,'plant'],
 [7,36.5,4.5,'powerRack'],[7,38.5,9.5,'powerRack'],[9,67.5,12.5,'screen'],
 [10,57.5,10.5,'medPod'],[11,46.5,10.5,'crate'],[11,50.5,5.5,'crate'],
 [12,8.5,22.5,'engineCore'],[12,8.5,29.5,'reactor'],[13,26.5,7.5,'powerRack'],
 [14,8.5,7.5,'tank'],[14,12.5,11.5,'tank'],
 [15,7.5,37.5,'robotArm'],[16,29.5,46.5,'crate'],[16,37.5,46.5,'crate'],[17,17.5,47.5,'crate']
]){const r=rooms[i]; if(tile(x,y)===r)prop(x,y,type,r.c,r)}

const propBuckets=Array.from({length:H},()=>Array.from({length:W},()=>[]));
for(const p of props)for(let y=Math.floor(p.y-.75);y<=Math.floor(p.y+.75);y++)for(let x=Math.floor(p.x-.75);x<=Math.floor(p.x+.75);x++)if(propBuckets[y]?.[x])propBuckets[y][x].push(p);
function nearbyProps(x,y){return propBuckets[Math.floor(y)]?.[Math.floor(x)]||[]}
const hatchPairs=[
 [{x:80.5,y:28.5,room:'駕駛艙'},{x:24.5,y:10.5,room:'反應爐'}],
 [{x:69.5,y:44.5,room:'導航室'},{x:10.5,y:39.5,room:'維修工坊'}],
 [{x:69.5,y:24.5,room:'氧氣室'},{x:33.5,y:48.5,room:'貨運艙'}]
];
const hatches=hatchPairs.flatMap((pair,i)=>pair.map((p,j)=>({...p,id:i+1,dest:pair[1-j],type:'hatch',name:'維修通道 '+(i+1),symbol:'⇄'})));
const tasks=[
 {name:'校準星際導航',room:'駕駛艙',x:80.5,y:24.5,type:'nav',symbol:'⌖',puzzle:'sequence'},
 {name:'恢復電力供應',room:'電力室',x:36.5,y:6.5,type:'power',symbol:'ϟ',puzzle:'switch'},
 {name:'穩定反應爐',room:'反應爐',x:24.5,y:7.5,type:'reactor',symbol:'✧',puzzle:'gauge'},
 {name:'破解通訊頻道',room:'通訊室',x:69.5,y:32.5,type:'comms',symbol:'≋',puzzle:'sequence'},
 {name:'校準生命掃描',room:'醫療室',x:26.5,y:27.5,type:'med',symbol:'✚',puzzle:'gauge'},
 {name:'調整循環過濾器',room:'氧氣室',x:69.5,y:22.5,type:'oxygen',symbol:'◉',puzzle:'switch'},
 {name:'核對貨艙標籤',room:'貨運艙',x:33.5,y:44.5,type:'cargo',symbol:'▣',puzzle:'match'},
 {name:'平衡冷卻壓力',room:'冷卻室',x:9.5,y:12.5,type:'coolant',symbol:'❄',puzzle:'gauge'},
 {name:'重新啟動引擎',room:'引擎室',x:8.5,y:25.5,type:'engine',symbol:'↻',puzzle:'sequence'},
 {name:'整理補給模組',room:'倉庫',x:48.5,y:7.5,type:'storage',symbol:'□',puzzle:'match'}
].map(t=>({...t,done:false}));
// Public equipment condition is solely an aggregate of real crew tasks still unfinished.
const STATION_MASK=(1<<tasks.length)-1;
function stationFaultMask(members,assignmentKey='task_assignment',doneKey='task_mask'){
 let mask=0;for(const p of members)if(p.role==='crew')mask|=(Number(p[assignmentKey])||0)&~(Number(p[doneKey])||0);
 return mask&STATION_MASK;
}
const GHOST_NODES=[{id:'north',name:'艦首星光',room:'駕駛艙',x:80.5,y:28.5},{id:'east',name:'生態區星光',room:'氧氣室',x:69.5,y:24.5},{id:'south',name:'貨運星光',room:'貨運艙',x:33.5,y:48.5}].map((n,i)=>({...n,type:'ghost',bit:1<<i}));
const ghostCount=mask=>GHOST_NODES.reduce((n,t)=>n+!!(mask&t.bit),0);
const TASK_GROUPS=[[0,3],[1,4],[2,7,8],[5,6,9]];
const TASK_MASKS=TASK_GROUPS.reduce((masks,group)=>masks.flatMap(mask=>group.map(i=>mask|(1<<i))),[0]);
const MONITOR_TERMINAL={name:'艙室監視終端',type:'monitor',x:70.5,y:11.5,room:'監控室'};
const MONITOR_ZONES=[{name:'中央大廳',...SPAWN},{name:'電力室',x:36.5,y:6.5},{name:'氧氣室',x:69.5,y:22.5},{name:'貨運艙',x:33.5,y:44.5}];
const MONITOR_RADIUS=3.2;
const SABOTAGE_COOLDOWN=35000, SABOTAGE_INITIAL=25000, BLACKOUT_SIGHT=2.7;
const SABOTAGES={
 blackout:{name:'電力故障',icon:'ϟ',description:'縮小存活船員的視野，趁黑暗行動。',duration:60000,nodes:[{id:'breaker',bit:1,x:36.5,y:9.5,room:'電力室',name:'緊急配電盤',type:'repair'}]},
 oxygen:{name:'氧氣危機',icon:'◉',description:'氧氣供應中斷，船員必須重啟循環泵。',duration:60000,nodes:[{id:'pump',bit:1,x:70.5,y:23.5,room:'氧氣室',name:'氧氣循環泵',type:'repair'}]},
 reactor:{name:'反應爐警報',icon:'✧',description:'兩個分離的系統需要完成維修。',duration:75000,nodes:[{id:'core',bit:1,x:24.5,y:5.5,room:'反應爐',name:'核心穩定器',type:'repair'},{id:'coolant',bit:2,x:9.5,y:9.5,room:'冷卻室',name:'冷卻調節器',type:'repair'}]}
};
// Cosmetic whitelist is also injected into the Worker; outfits never affect geometry.
const OUTFITS={classic:{name:'經典頭盔',icon:'✦'},bunny:{name:'月兔耳朵',icon:'♡'},bear:{name:'小熊頭盔',icon:'●'},cat:{name:'星貓耳朵',icon:'▲'},star:{name:'星星天線',icon:'★'},crown:{name:'星球皇冠',icon:'♛'},sprout:{name:'綠芽探險家',icon:'✿'},comet:{name:'彗星護目鏡',icon:'◇'}};
// Validated cosmetics, shared by client and server. Cosmetics never change geometry, sight or role.
const DEFAULT_LOOK='00000000';
const LOOK_PATTERN=/^[0-7][0-7][0-5][0-5][0-3][0-4][0-5][0-3]$/;
function validLook(value){return typeof value==='string'&&LOOK_PATTERN.test(value)?value:DEFAULT_LOOK}
function botLook(i){i=Math.abs(Math.floor(Number(i)||0));return ''+(i%8)+((i*3)%8)+(i%6)+((i*5)%6)+(i%4)+(i%5)+((i*7)%6)+(i%4)}
const HAIR_TINTS=['#38313f','#765040','#b94a43','#d99c53','#bbb9cd','#3a416e','#70456e','#5b846c'];
const SKIN_TINTS=['#f0c8aa','#e6a782','#c88b6b','#a97555','#8d583d','#f3d4c7'];
const EYE_TINTS=['#6b4c35','#426d8f','#527c66','#6c546d','#987849','#3b465b'];
const LOOK_FIELDS=[['髮型',['自然短髮','蓬鬆捲髮','側分短髮','尖翹髮','及肩短髮','馬尾','雙丸子頭','星際碎髮']],['髮色',['墨黑','栗棕','珊瑚紅','暖金','銀白','星海藍','葡萄紫','薄荷綠']],['膚色',['蜜桃','暖膚','小麥','暖棕','深棕','淺膚']],['眼神',['溫柔','清澈','開朗','沉著','眨眼','靈動']],['臉型',['圓臉','蛋型','柔和寬臉','小巧臉']],['臉部飾品',['無飾品','圓框眼鏡','金屬髮夾','雀斑','星星髮飾']],['胸前徽章',['星芒','菱形','星環','十字','三角','月牙']],['太空服材質',['星艦標準','珍珠銀','古銅探索','暗夜合金']]];
const SPECIALTIES={none:{name:'船員',info:''},engineer:{name:'工程師',info:'每局可使用兩次維修通道，但沒有暗殺或破壞能力。'},medic:{name:'醫療師',info:'每局可替一位附近玩家提供 20 秒護盾，抵擋一次暗殺。'},scout:{name:'偵察員',info:'每局一次，12 秒擴大視野；仍受牆壁、停電與星塵限制。'},comms:{name:'通訊員',info:'每局可從遠處召集一次緊急會議，與終端共用次數；危機及通訊干擾時不可遠端使用。'}};
const SPACE_EVENTS={dust:{name:'星塵風暴',info:'全艦存活玩家視野縮小',duration:15000},comms:{name:'通訊干擾',info:'監控系統暫時離線',duration:15000}};
const DUST_SIGHT=4.2,SCOUT_SIGHT=8.4,SCOUT_MS=12000;
const QUICK_SIGNALS={follow:{label:'跟我來',wolf:false},help:{label:'需要協助',wolf:false},watch:{label:'注意附近',wolf:false},rally:{label:'集合',wolf:true},split:{label:'分頭行動',wolf:true},focus:{label:'鎖定目標',wolf:true}};
const SIGNAL_MS=7000,SIGNAL_COOLDOWN=3000;
const WALK_SPEED=3.7,BOOST_SPEED=5.0,BOOST_DURATION=2200,BOOST_COOLDOWN=18000;
// Recommended tempos are explicit presets, not a hidden change to classic/manual rooms.
function normalRoomSight(count){return count>=11?5.4:count>=7?6:SIGHT}
const FOUR_WOLF_OPENING_MS=30000;
function maxWolfSeats(count){return count>=15?4:Math.min(3,Math.max(1,Math.floor((count-1)/2)))}
function recommendedTempo(count,practice=false){const n=Math.max(4,Math.min(15,Math.floor(Number(count)||4))),tier=n>=11?2:n>=7?1:0;
 const kill=n===4||n===15?40:n===6?20:30, wolves=n===15?4:practice?tier+1:0;
 return practice?{wolves,discuss:[12,16,20][tier],vote:[18,22,28][tier],kill}:{wolves,discuss:[25,35,45][tier],vote:[15,25,35][tier],kill}}
// V1.0.10 optional exploration-friendly preset. Classic and prior scaling remain unchanged.
function explorationTempo(count){const n=Math.max(4,Math.min(15,Math.floor(Number(count)||4))),tier=n>=11?2:n>=7?1:0;
 return {wolves:n>=13?3:n>=9?2:1,discuss:[25,35,45][tier],vote:n>=11?35:25,kill:[7,8,11,12].includes(n)?30:40}}
// V1.0.10 optional experiment: use a middle tempo for crowded rooms, never alter manual settings.
function trialTempo(count){const n=Math.max(4,Math.min(15,Math.floor(Number(count)||4)));
 return {wolves:n>=11?3:n>=7?2:1,discuss:n>=11?45:35,vote:n>=11?35:25,kill:n===4||[7,8,11,12].includes(n)?40:30}}
function spreadTargets(targets,claimed){const free=targets.filter(t=>!claimed.has(t.id));return free.length?free:targets}
function observedWolfRisk(p,target,crew,canObserve,canWitness=canObserve){return crew.reduce((sum,w)=>sum+(w.id!==target.id&&w.id!==p.id&&canObserve(p,w)&&canWitness(w,p)&&canWitness(w,target)?1:0),0)}
function chooseWolfStrike(p,crew,canObserve,canWitness,closeEnough){const candidates=crew.filter(t=>closeEnough(p,t)&&canObserve(p,t));
 return candidates.map(t=>({t,risk:observedWolfRisk(p,t,crew,canObserve,canWitness),distance:Math.hypot(p.x-t.x,p.y-t.y)})).sort((a,b)=>a.risk-b.risk||a.distance-b.distance)[0]?.t}
// V1.0.7 shared decisions: stable personalities independent of secret faction.
const AI_PROFILES=[{task:0,crowd:-.8,trust:.9,risk:3},{task:1,crowd:.8,trust:1.05,risk:5},{task:2,crowd:0,trust:1,risk:4}];
function botProfile(p){return AI_PROFILES[(Number(p.slot)||0)%AI_PROFILES.length]}
function botTaskChoice(p,assigned,visible){
 const profile=botProfile(p),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const score=t=>dist(p,t)+profile.crowd*visible.filter(q=>q.id!==p.id&&dist(q,t)<2.8).length+((tasks.findIndex(a=>a.type===t.type)+profile.task*3)%5)*.65;
 return assigned.slice().sort((a,b)=>score(a)-score(b))[0];
}
// Leave a fresh incident by a locally reachable route. No hidden player location used.
function botDisengage(p,incident,visible,accessible){
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),points=[];
 for(const radius of [3,4.5])for(let i=0;i<8;i++){
  const a=i*Math.PI/4,t={x:Math.floor(p.x+Math.cos(a)*radius)+.5,y:Math.floor(p.y+Math.sin(a)*radius)+.5};
  if(isFree(t.x,t.y)&&accessible(p,t)&&dist(t,incident)>dist(p,incident)+1.3)points.push(t);
 }
 const score=t=>dist(t,incident)-.25*dist(p,t)-.45*visible.filter(q=>dist(q,t)<2.5).length;
 return points.sort((a,b)=>score(b)-score(a))[0]||null;
}
const aiWitnessText=name=>'我目擊 '+name+' 造成失訊，請留意。';
// Only actually published bot messages count as verified structured-format observations.
// Humans remain free to discuss; a matching typed sentence does not become a verified clue.
function botPublicClaims(candidates,chat){
 const living=new Map(candidates.map(t=>[t.id,t])),counts=new Map(),speakers=new Set();
 for(const c of chat){
  const speaker=living.get(c.sender_id);
  if(!speaker||!(speaker.is_bot||speaker.human===false)||speakers.has(speaker.id))continue;
  const targets=candidates.filter(t=>t.id!==speaker.id&&c.text===aiWitnessText(t.name)&&candidates.filter(q=>q.name===t.name).length===1);
  if(targets.length!==1)continue;
  speakers.add(speaker.id);
  const target=targets[0],set=counts.get(target.id)||new Set();set.add(speaker.id);counts.set(target.id,set);
 }
 return counts;
}
function botBallot(p,candidates,direct,claims,accuracy,random=Math.random){
 const options=candidates.filter(t=>t.id!==p.id&&t.alive),ranked=options.map(t=>({t,n:claims.get(t.id)?.size||0})).filter(o=>o.n>0).sort((a,b)=>b.n-a.n);
 if(p.role==='wolf'){
  const rivals=options.filter(t=>t.role==='crew'); // known to the wolf faction
  const publicRivals=ranked.filter(o=>o.t.role==='crew');
  if(publicRivals[0]&&(!publicRivals[1]||publicRivals[0].n>publicRivals[1].n))return publicRivals[0].t;
  const accusedAllies=[p,...options.filter(t=>t.role==='wolf')];
  const accusers=rivals.filter(t=>accusedAllies.some(ally=>claims.get(ally.id)?.has(t.id))).sort((a,b)=>a.slot-b.slot);
  if(accusers.length&&random()<.8)return accusers[0]; // coordinate on actual public accusations against the known team
  return rivals[Math.floor(random()*rivals.length)]||null;
 }
 if(direct&&options.some(t=>t.id===direct.id)&&random()<Math.min(1,accuracy+.16))return direct;
 const top=ranked[0],unique=top&&(!ranked[1]||top.n>ranked[1].n);
 if(unique&&random()<Math.min(.98,accuracy*botProfile(p).trust*(top.n>=2?1.2:.72)))return top.t;
 // Contradictory or missing evidence is not grounds for a confident accusation.
 return !ranked.length&&!direct&&random()<(1-accuracy)*.22?options[Math.floor(random()*options.length)]||null:null;
}
const colors=['#54c8df','#f78db5','#f5c462','#8ce0b0','#b0a2fb','#ff9878','#e6eef6','#71a7f4'];
const player={...SPAWN,color:colors[0],outfit:'classic',name:'星星船員',moving:false,face:1,look:DEFAULT_LOOK};
const npcs=REMAKE_SPAWNS.slice(1,9).map(([x,y],i)=>({x,y,color:colors[(i+1)%colors.length],name:['桃桃','橘子','小芽','星雲','柚柚','雪球','阿藍','布丁'][i],face:1,moving:false,route:[],wait:i*.7,look:botLook(i+1)}));
let lastRender=-Infinity;const framePacer=new RemakeMotion.FramePacer();
let sw=innerWidth,sh=innerHeight,dpr=1,zoom=1,landscapeHUD=false,camera={x:0,y:0},pressed=new Set(),joy={x:0,y:0,id:null},last=0,clock=0,paused=false,near=null,toastTimer,stars=[];
let worldTap=null;
let sound=true, audio=null, autoRoute=[], visionEnabled=true, taskAssignment=TASK_MASKS[0],signalEffects=[],modalVersion=0;
function assignedTasks(){return tasks.filter((t,i)=>taskAssignment&(1<<i))}
function resetSoloTasks(){taskAssignment=TASK_MASKS[Math.floor(Math.random()*TASK_MASKS.length)];tasks.forEach(t=>t.done=false)}
// Preferences are local to the player's device, room colors remain assigned by the server.
const PREF_KEY='party-space-prefs-remake-beta1';
const prefDefaults={look:DEFAULT_LOOK,outfit:'classic',color:colors[0],sound:true,music:true,sfxVolume:20,musicVolume:20,quality:'auto',compactHUD:true,radarCollapsed:false,reducedMotion:false,fxQuality:'auto',ambientSound:true,ambientVolume:35};
function validOutfit(v){return typeof v==='string'&&Object.hasOwn(OUTFITS,v)?v:'classic'}
function pct(v,d){return typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,Math.round(v))):d}
function readPreferences(){let value={};try{value=JSON.parse(globalThis.localStorage?.getItem(PREF_KEY)||'{}')||{}}catch{}
 return {look:validLook(value.look),outfit:validOutfit(value.outfit),color:colors.includes(value.color)?value.color:prefDefaults.color,sound:typeof value.sound==='boolean'?value.sound:true,music:typeof value.music==='boolean'?value.music:true,sfxVolume:pct(value.sfxVolume,20),musicVolume:pct(value.musicVolume,20),quality:['auto','high','low'].includes(value.quality)?value.quality:'auto',compactHUD:typeof value.compactHUD==='boolean'?value.compactHUD:true,radarCollapsed:value.radarCollapsed===true,reducedMotion:value.reducedMotion===true,fxQuality:['auto','high','low'].includes(value.fxQuality)?value.fxQuality:'auto',ambientSound:value.ambientSound!==false,ambientVolume:pct(value.ambientVolume,35)};
}
let prefs=readPreferences();sound=prefs.sound;player.outfit=prefs.outfit;player.color=prefs.color;player.look=validLook(prefs.look);
function savePreferences(changes={}){Object.assign(prefs,changes);sound=prefs.sound;try{globalThis.localStorage?.setItem(PREF_KEY,JSON.stringify(prefs))}catch{}}
function restoreSoloLook(){player.outfit=prefs.outfit;player.color=prefs.color;player.look=validLook(prefs.look)}
const motionQuery=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const motionReduced=()=>prefs.reducedMotion||!!motionQuery?.matches;
function motionPreference(){$('game').classList.toggle?.('reduceMotion',motionReduced())}
function lowQuality(){return prefs.quality==='low'||prefs.quality==='auto'&&(sw<740||sh<500)}
let musicBus=null,effectBus=null,musicNext=0,musicStep=0,audioUnlocked=false;
const musicVoices=new Set();
function audioVolumes(){if(!audio||!musicBus||!effectBus)return;const t=audio.currentTime;try{musicBus.gain.setTargetAtTime(prefs.music&&!document.hidden?prefs.musicVolume/100*.42:0,t,.055);effectBus.gain.setTargetAtTime(prefs.sound?prefs.sfxVolume/100*.65:0,t,.035)}catch{}}
function unlockAudio(){if(audioUnlocked&&audio?.state==='running')return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio??=new AC();if(!musicBus){musicBus=audio.createGain();effectBus=audio.createGain();musicBus.connect(audio.destination);effectBus.connect(audio.destination);musicBus.gain.value=0;effectBus.gain.value=0;audioVolumes()}audioUnlocked=true;if(audio.state==='suspended')audio.resume()?.catch?.(()=>{});musicNext=0}catch{}}
function tone(freq,when,len,volume,bus,type='sine',endFreq=null){if(!audio||!bus)return;try{const osc=audio.createOscillator(),gain=audio.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,when);if(endFreq)osc.frequency.exponentialRampToValueAtTime(endFreq,when+len);gain.gain.setValueAtTime(.0001,when);gain.gain.linearRampToValueAtTime(volume,when+Math.min(.05,len/4));gain.gain.exponentialRampToValueAtTime(.0001,when+len);osc.connect(gain);gain.connect(bus);if(bus===musicBus){musicVoices.add(osc);osc.onended=()=>musicVoices.delete(osc)}osc.start(when);osc.stop(when+len+.025)}catch{}}
function stopMusic(){for(const osc of musicVoices)try{osc.stop()}catch{}musicVoices.clear();musicNext=0}
function musicUpdate(){if(!audioUnlocked||!audio||!musicBus||!prefs.music||prefs.musicVolume===0||document.hidden||audio.state!=='running')return;const t=audio.currentTime;if(musicNext>t+.18)return;if(musicNext<t-.15)musicNext=t+.03;
 // Original four-chord ambient score, soft pad + spaced starlight motif. No external recordings.
 const chords=[[130.8128,164.8138,195.9977,246.9417],[110,130.8128,164.8138,195.9977],[87.307,130.8128,174.614,220],[98,146.832,195.998,246.942]],motif=[2,3,1,2,0,2,3,1],ch=chords[Math.floor(musicStep/8)%chords.length],step=musicStep%8;
 if(step===0){ch.slice(0,3).forEach((f,i)=>tone(f,musicNext,3.4,.025,musicBus,'sine'));tone(ch[0]/2,musicNext,3.3,.032,musicBus,'sine');tone(48,musicNext,3.5,.018,musicBus,'sine');tone(72,musicNext+.12,3.2,.009,musicBus,'triangle')}
 if(step%2===0||step===5)tone(ch[motif[step]]*2,musicNext,.65,.045,musicBus,'sine');musicStep++;musicNext+=.46;
}
function beep(freq=480){if(!prefs.sound||prefs.sfxVolume===0||document.hidden)return;unlockAudio();if(audio)tone(freq,audio.currentTime,.16,.22,effectBus,'sine')}
function cue(kind){if(kind==='task')setActorPose('celebrate',.65);if(!prefs.sound||prefs.sfxVolume===0||document.hidden)return;unlockAudio();if(!audio)return;const t=audio.currentTime,patterns={task:[[440,.14],[587,.14],[784,.29]],kill:[[220,.18,95],[125,.28,55]],lost:[[392,.17],[293,.18],[196,.35]],alarm:[[330,.24],[494,.24],[330,.24],[494,.28]],alarm_blackout:[[220,.22,95],[150,.24,60]],alarm_oxygen:[[520,.19],[400,.19],[290,.30]],alarm_reactor:[[150,.18],[320,.18],[150,.18],[320,.36]],meeting:[[294,.16],[440,.16],[587,.22],[440,.36]],repair:[[392,.14],[523,.16],[659,.3]],win:[[392,.15],[494,.15],[587,.18],[784,.33],[988,.42]],lose:[[392,.23],[330,.23],[247,.52]]};let at=t;for(const [f,len,end] of patterns[kind]||[]){tone(f,at,len,.24,effectBus,kind.startsWith('alarm')?'triangle':'sine',end);at+=len*.85}}

function iso(x,y){return [(x-y)*TW,(x+y)*TH]}
function poly(g,pts,fill,stroke,width=1){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}}
function ell(g,x,y,rx,ry,fill,stroke,w=1){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke()}}
function rr(g,x,y,w,h,r,fill,stroke){g.beginPath();g.roundRect(x,y,w,h,r);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=1.25;g.stroke()}}
function shade(hex,m){return '#'+hex.slice(1).match(/../g).map(v=>Math.min(255,Math.round(parseInt(v,16)*m)).toString(16).padStart(2,'0')).join('')}
function gradient(g,x,y,h,top,bottom){const d=g.createLinearGradient(x,y,x,y+h);d.addColorStop(0,top);d.addColorStop(1,bottom);return d}
function box(g,x,y,w,d,h,c,top){const a=iso(x-w/2,y-d/2),b=iso(x+w/2,y-d/2),q=iso(x+w/2,y+d/2),e=iso(x-w/2,y+d/2);const up=p=>[p[0],p[1]-h];poly(g,[a,b,q,e],'#06121b80');poly(g,[up(e),up(q),q,e],shade(c,.55),'#112536');poly(g,[up(b),up(q),q,b],shade(c,.77),'#112536');poly(g,[up(a),up(b),up(q),up(e)],top||shade(c,1.2),'#7da9bf65')}
function starPath(g,x,y,r,fill,stroke){const pts=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.47:r;return [x+Math.cos(a)*k,y+Math.sin(a)*k]});poly(g,pts,fill,stroke,1.1)}
function drawHeadwear(g,outfit,c){switch(validOutfit(outfit)){
 case 'bunny':for(const [x,rot] of [[-12,-.17],[12,.17]]){g.save();g.translate(x,-65);g.rotate(rot);rr(g,-7,-28,14,29,7,'#e8f7ff','#3d627c');rr(g,-3.7,-24,7.4,19,4,'#f6a7c8');g.restore()}break;
 case 'bear':for(const x of [-20,20]){ell(g,x,-68,11,11,'#c8a98b','#5d5867',1.5);ell(g,x,-68,6.5,6.5,'#ffe1b8')}break;
 case 'cat':for(const x of [-18,18]){poly(g,[[x-10,-67],[x-6,-87],[x+10,-70]],'#d5eaf7','#3b5b78',1.7);poly(g,[[x-5,-71],[x-4,-80],[x+4,-72]],'#f7aec5')}break;
 case 'star':rr(g,-2,-86,4,16,2,'#8ec9db','#3b607a');starPath(g,0,-88,11,'#ffe58e','#b57b46');break;
 case 'crown':poly(g,[[-19,-72],[-21,-89],[-9,-84],[0,-94],[9,-84],[21,-89],[19,-72]],'#ffd374','#b48043',1.5);for(const x of [-12,0,12])ell(g,x,-80,3.3,3.5,x===0?'#aaf6ed':'#fff0b2');break;
 case 'sprout':g.strokeStyle='#6de2b7';g.lineWidth=4;g.beginPath();g.moveTo(0,-70);g.lineTo(0,-84);g.stroke();g.save();g.translate(-6,-86);g.rotate(-.72);ell(g,0,0,7,12,'#92e7a6','#387d69',1.2);g.restore();g.save();g.translate(8,-88);g.rotate(.76);ell(g,0,0,6,11,'#b5f5b0','#387d69',1.2);g.restore();break;
 case 'comet':poly(g,[[-22,-70],[-14,-83],[14,-83],[23,-70]],'#283951','#78e6f2',1.4);rr(g,-13,-80,26,9,3,gradient(g,0,-80,9,'#f9bdff','#7d7fde'),'#dceaff');break;
 }}
function astronaut(g,x,y,c,phase=0,move=false,face=1,scale=1,outfit='classic',look=DEFAULT_LOOK,pose='idle',motion=null){
 if(globalThis.RemakeArt?.astronautSprite(g,x,y,c,phase,move,face,scale,outfit,look,pose,motion))return;
 const a=validLook(look).split('').map(Number),[hair,hairTint,skin,eyes,faceShape,accessory,emblem,suit]=a;
 const hairColor=HAIR_TINTS[hairTint],skinColor=SKIN_TINTS[skin],iris=EYE_TINTS[eyes],animate=!motionReduced(),weight=animate?(motion?.weight??(move?1:0)):0,stride=Math.sin(motion?.phase??phase*13)*weight,breathe=animate?Math.sin(phase*2.4)*(1-weight):0,bounce=stride*stride*(3+2*(motion?.runMix??0))+breathe*.6;
 const side=(animate?(motion?.face??face):face)<0?-1:1,ink='#17273a',trim=shade(c,.67),shine=shade(c,1.24),metal=suit===1?'#e7e6e1':suit===2?'#c7a77a':suit===3?'#505d78':'#cadce7';
 g.save();g.translate(x,y);g.scale(scale,scale);ell(g,0,0,24-bounce*.42,8-bounce*.13,'#0008');g.translate(0,-bounce);g.scale(side*(animate?(motion?.turnScale??1):1),1);
 // Backpack, articulation, cushioned boots and arm swing.
 rr(g,-21,-47,13,33,5,gradient(g,0,-47,33,shade(c,.75),'#263448'),ink);rr(g,-22,-43,4,23,2,'#9ee7ef','#527686');rr(g,-21,-37,3,5,1,'#ffe4a1');
 const step=stride*5;
 for(const [xx,dy] of [[-9,step],[10,-step]]){
  rr(g,xx-6.5,-26+dy,13,22,5,gradient(g,0,-26+dy,22,shine,trim),ink);
  rr(g,xx-8,-13+dy,17,14,5,gradient(g,0,-13+dy,14,metal,shade(metal,.65)),ink);
  rr(g,xx-8,-4+dy,17,5,2,'#293948','#1a2533');rr(g,xx-5,-5+dy,10,2,1,shade(c,1.35));
 }
 for(const [xx,rot] of [[-17,stride*.38],[16,-stride*.38]]){
  g.save();g.translate(xx,-42);g.rotate(rot+(xx<0?.18:-.23)+breathe*.02+(pose==='celebrate'?(xx<0?1.5:-1.5):pose==='working'?(xx<0?.35:-.55):pose==='strike'?(xx<0?.15:-.95):0));
  rr(g,-7,-3,14,24,7,gradient(g,0,-3,24,shine,trim),ink);rr(g,-7,9,14,5,2,metal,ink);ell(g,0,20,6.7,7,gradient(g,0,13,14,'#67758a','#253040'),ink);g.restore();
 }
 rr(g,-17,-48,34,37,12,gradient(g,0,-48,37,shine,trim),ink);
 // Seam lines and chest plate distinguish selectable suit variants.
 poly(g,[[-14,-44],[-9,-42],[-8,-19],[-13,-16]],metal,'#ffffff18');
 poly(g,[[14,-44],[9,-42],[8,-19],[13,-16]],metal,'#ffffff18');
 rr(g,-14,-20,29,6,3,'#41404d','#242733');rr(g,-4,-21,9,8,2,'#cfaa75','#544c45');rr(g,-2,-19,5,4,1,'#7b6049');
 rr(g,-8,-38,16,14,5,'#26364b','#576e83');
 const ecolor='#c7fff2';
 if(emblem===0)starPath(g,0,-31,5.1,ecolor,'#7298ad');
 else if(emblem===1)poly(g,[[0,-36],[5,-31],[0,-26],[-5,-31]],null,ecolor,1.8);
 else if(emblem===2)ell(g,0,-31,4.6,4.6,null,ecolor,2);
 else if(emblem===3){rr(g,-1,-36,3,10,1,ecolor);rr(g,-5,-32,11,3,1,ecolor)}
 else if(emblem===4)poly(g,[[0,-36],[5,-27],[-5,-27]],null,ecolor,1.5);
 else{ell(g,0,-31,4,5,ecolor);ell(g,2,-33,4,5,'#26364b')}
 if(pose==='working'){rr(g,10,-31,20,12,3,'#397e96c9','#b5f9f2');rr(g,13,-28,14,2,1,'#b9fff3');rr(g,13,-24,10,1.5,1,'#6ce7e9')};
 rr(g,-14,-46,28,6,3,metal,ink);rr(g,-10,-46,20,2.5,1,'#e9fcff');
 g.translate(stride*.7,0);
 // Bespoke face and hair shapes within a transparent, metallic-rimmed bubble.
 drawHeadwear(g,outfit,c);
 ell(g,0,-64,30,29,gradient(g,0,-92,58,'#d8f8ff','#50718e'),ink,2);
 ell(g,0,-65,26.7,25.5,gradient(g,0,-90,51,'#283f5d','#52788b'),'#bed9e5',1.3);
 for(const k of [-1,1]){ell(g,k*28,-65,5.1,8.8,gradient(g,0,-74,18,'#cfb9a5','#725c54'),ink,1.2);ell(g,k*28,-65,2.7,5.6,'#8df7ec','#4f7e8d',1)}
 const fw=[18.5,18,20,17.3][faceShape],fh=[19,21,17,20][faceShape],fx=2;
 if(hair===4||hair===6)ell(g,-11,-59,12,19,hairColor,ink,.8);
 ell(g,fx,-66,fw,fh,gradient(g,0,-86,40,shade(skinColor,1.12),skinColor),'#4a3a3d',.75);
 ell(g,-16,-64,3.2,5,skinColor,ink,.65);ell(g,19,-64,3.2,5,skinColor,ink,.65);
 // Eight genuinely different hair silhouettes and variable strands.
 const hairShade=shade(hairColor,.75),hairLight=shade(hairColor,1.36);
 const hairShapes=[
 [[-18,-70],[-22,-80],[-17,-87],[-8,-91],[0,-88],[8,-92],[17,-85],[22,-76],[13,-75],[6,-79],[-1,-71],[-7,-81],[-14,-74]],
 [[-20,-72],[-19,-86],[-9,-88],[-5,-92],[4,-86],[16,-89],[23,-79],[14,-72],[8,-76],[2,-71],[-5,-78],[-11,-72]],
 [[-20,-68],[-22,-79],[-18,-86],[-8,-91],[5,-90],[14,-86],[20,-76],[17,-69],[13,-82],[8,-79],[0,-73],[-9,-72]],
 [[-19,-74],[-17,-89],[-8,-85],[-2,-94],[4,-86],[11,-91],[13,-81],[22,-83],[18,-73],[9,-80],[2,-73],[-6,-81],[-12,-73]],
 [[-20,-61],[-21,-80],[-15,-87],[-5,-91],[9,-90],[20,-80],[21,-62],[16,-63],[12,-77],[6,-73],[-2,-77],[-11,-72],[-14,-61]],
 [[-19,-73],[-18,-83],[-9,-88],[2,-89],[15,-85],[21,-78],[16,-73],[9,-77],[3,-76],[-6,-75],[-12,-72]],
 [[-20,-68],[-21,-82],[-13,-91],[3,-92],[16,-87],[23,-77],[17,-70],[10,-80],[2,-75],[-6,-80],[-13,-70]],
 [[-20,-70],[-21,-83],[-14,-87],[-7,-92],[1,-88],[10,-92],[19,-84],[22,-74],[12,-73],[7,-80],[-2,-70],[-10,-77]]
 ];
 poly(g,hairShapes[hair],gradient(g,0,-92,25,hairLight,hairShade),ink,1.1);
 if(hair===1||hair===5)for(const [hx,hy] of [[-13,-83],[-5,-87],[4,-88],[12,-84]])ell(g,hx,hy,6.2,4.4,hairColor,hairShade,.8);
 if(hair===6){ell(g,-15,-49,5,9,hairShade,ink,.8);ell(g,-15,-55,4,5,hairColor);rr(g,-18,-47,6,3,1,'#edc48a')}
 for(let i=0;i<3;i++){const sx=-12+i*8;poly(g,[[sx,-85+i%2*2],[sx+4,-87],[sx+8,-83],[sx+1,-82]],hairLight+'88')}
 const blink=animate&&((phase+2.4)%4.7)<.13,eyeY=-65;
 for(const xx of [-7,10]){
  g.strokeStyle=hairShade;g.lineWidth=1.5;g.lineCap='round';g.beginPath();g.moveTo(xx-4,eyeY-7);g.quadraticCurveTo(xx,eyeY-9+(eyes===3?2:0),xx+4,eyeY-7+(eyes===3?2:0));g.stroke();
  if(blink){rr(g,xx-4,eyeY,8,1.6,1,ink);continue}
  if(eyes===4&&xx===10){g.strokeStyle=ink;g.lineWidth=2;g.beginPath();g.moveTo(xx-4,eyeY+1);g.quadraticCurveTo(xx,eyeY-4,xx+4,eyeY+1);g.stroke();continue}
  ell(g,xx,eyeY,4.6,eyes===3?4.2:5.6,'#fff8ed',ink,.7);ell(g,xx+.7,eyeY+.6,3.5,eyes===3?3.8:4.8,iris,ink,.65);ell(g,xx+1.1,eyeY+.8,1.5,2.3,'#1d2330');ell(g,xx-.3,eyeY-1.7,1.25,1.5,'#fff');
 }
 ell(g,-10,-57,3.8,1.9,'#ff9a9690');ell(g,13,-57,3.8,1.9,'#ff9a9690');
 ell(g,2,-59,.9,1.1,shade(skinColor,.83));
 if(eyes===2||eyes===4){ell(g,3,-54,4,2.8,'#7a4350');ell(g,3,-53,2.2,1,'#ed9a95')}else if(eyes!==3){g.strokeStyle='#985d58';g.lineWidth=1.4;g.beginPath();g.moveTo(-1,-54);g.quadraticCurveTo(3,-50.2,7,-54);g.stroke()}else rr(g,0,-54,6,1.2,.6,'#865b56');
 if(accessory===1){for(const ex of [-7,10])ell(g,ex,-65,7,7,null,'#352e43',1.6);rr(g,0,-67,3,1.6,1,'#352e43')}
 if(accessory===2){rr(g,-16,-80,11,3,1.3,'#f2c77e','#947843');rr(g,-16,-76,8,2,1,'#e9e8dc')}
 if(accessory===3)for(let j=0;j<5;j++){const ex=j<3?-10+j*2.4:9+j*.8;ell(g,ex,-59+(j%2),.8,.8,'#ad795a')}
 if(accessory===4){starPath(g,-16,-79,4.3,'#fff3b6','#bc977a')}
 // Visor glass reflections and lower seal.
 ell(g,-12,-84,7,2.1,'#ffffffc5');ell(g,-20,-78,2,4.8,'#bff6fd99');ell(g,19,-81,3.1,1.5,'#ffffff77');
 g.strokeStyle='#e2faff8a';g.lineWidth=1.2;g.beginPath();g.arc(0,-65,25.1,.13,1.04);g.stroke();rr(g,-10,-39,20,2,1,'#e5f9ff');
 g.restore();
}
function basePropDraw(p,g=ctx){const {x,y,type,color:c}=p;const [sx,sy]=iso(x,y);
if(type==='cover'){box(g,x,y,1.32,1.32,12,'#40556b');g.save();g.translate(sx,sy);rr(g,-23,-59,46,43,7,gradient(g,0,-59,43,'#6a8399','#263d54'),'#b4ccdc');rr(g,-18,-53,36,7,3,shade(c,1.1));for(let i=0;i<3;i++)rr(g,-16,-41+i*6,32,2,1,'#abcddd55');rr(g,-24,-22,48,8,3,'#2b445d','#8caabc');g.restore();return}
if(type==='table'){box(g,x,y,1.45,1.45,12,'#566b83');box(g,x,y,1.6,1.6,20,c);ell(g,sx,sy-22,12,6,'#163f5c','#a4f7ff');ell(g,sx,sy-23,5,2.5,'#e8ffff');return}
if(type==='bench'){box(g,x,y,1.25,.8,20,'#4a6480',shade(c,.8));return}
if(type==='console'||type==='screen'||type==='cabinet'){box(g,x,y,1.35,1.05,type==='cabinet'?39:27,'#4e6a84');g.save();g.translate(sx,sy);const h=type==='cabinet'?36:30;rr(g,-26,-h-18,52,23,5,'#10263d','#8aabc3');rr(g,-21,-h-14,42,14,3,gradient(g,0,-h-14,14,shade(c,1.25),shade(c,.64)));for(let i=0;i<4;i++)rr(g,-17+i*10,-h-10,7,5,1,'#162d46b0');rr(g,-15,-h+8,10,3,1,'#89ffdb');rr(g,0,-h+8,6,3,1,'#ffc66c');g.restore();return}
if(type==='bed'){box(g,x,y,1.4,1.6,15,'#6e8290');box(g,x,y,1.2,1.4,23,'#d0e4ec','#e7fbff');box(g,x+.18,y+.25,1.05,.65,26,c);return}
if(type==='reactor'||type==='tank'){box(g,x,y,1.32,1.32,12,'#536d89');g.save();g.translate(sx,sy);const h=type==='reactor'?58:46;rr(g,-24,-h,48,h-10,11,gradient(g,0,-h,h,shade(c,1.2),shade(c,.35)),'#b4deed');g.fillStyle='#c7fbff66';g.fillRect(-14,-h+10,5,h-25);ell(g,0,-h,24,10,shade(c,1.3),'#b2d5e4');ell(g,0,-h,13,5,'#17405e','#7df3e3');ell(g,0,-h,6,3,'#dafff2');rr(g,-25,-21,50,9,3,'#354b64','#9fbac9');g.restore();return}
if(type==='plant'){box(g,x,y,1,.95,14,'#617a85');g.save();g.translate(sx,sy-13);for(let i=0;i<7;i++){g.save();g.rotate((i-3)*.28);ell(g,0,-17-Math.sin(i)*4,7,20,gradient(g,0,-40,40,'#a2f3bd','#2d9e85'),'#72d1a6');g.restore()}g.restore();return}
box(g,x,y,1.3,1.3,30,'#9c795d');box(g,x,y,1.33,1.33,32,'#bc9473');g.save();g.translate(sx,sy);poly(g,[[-23,-21],[0,-10],[23,-21],[23,-27],[0,-16],[-23,-27]],'#493b44');g.restore()}
function propDraw(p,g=ctx,damage=false){
 if(globalThis.RemakeArt?.prop(p,g,damage))return;
 const [sx,sy]=iso(p.x,p.y),c=p.color;
 if(['engineCore','powerRack','robotArm','medPod','dish','navigation'].includes(p.type)){
  box(g,p.x,p.y,1.36,1.36,12,'#516c7b',shade(c,.78));g.save();g.translate(sx,sy);
  if(p.type==='engineCore'){
   rr(g,-27,-64,54,46,10,gradient(g,0,-64,46,'#8298a8','#35485c'),'#aac7d5');
   for(let i=0;i<3;i++){ell(g,-12+i*11,-45,17,19,null,i===2?'#a7fcff':'#6a8b9f',5)}
   ell(g,13,-44,14,16,gradient(g,0,-60,32,'#dcffff','#45a4d9'),'#b8f4ff',2);ell(g,13,-44,9,11,'#c8ffff','#6bf2e9');
   rr(g,-25,-26,50,9,3,'#586e78','#99aeb3');
  }else if(p.type==='powerRack'){
   rr(g,-25,-66,50,48,5,'#34465b','#9eb6c0');
   for(const x of [-15,0,15]){rr(g,x-5,-60,10,36,5,gradient(g,0,-60,36,'#ffedaf','#b96b30'),'#e1bc83');rr(g,x-6,-60,12,4,2,'#83674a');rr(g,x-6,-26,12,4,2,'#83674a')}
  }else if(p.type==='robotArm'){
   ell(g,0,-17,25,9,'#526578','#849ea9');rr(g,-8,-35,15,19,4,'#d7a95f','#715735');
   g.strokeStyle='#ebbd68';g.lineWidth=9;g.lineCap='round';g.beginPath();g.moveTo(0,-28);g.lineTo(-11,-52);g.lineTo(12,-65);g.lineTo(24,-51);g.stroke();
   for(const [x,y] of [[0,-28],[-11,-52],[12,-65]])ell(g,x,y,5,5,'#657884','#e6d79e',1.3);rr(g,20,-51,9,12,2,'#4a5b70');
  }else if(p.type==='medPod'){
   rr(g,-25,-47,50,30,13,'#d8ebe7','#91cbd3');rr(g,-21,-43,42,19,9,gradient(g,0,-43,19,'#c3ffef','#4caab6'),'#e3fbff');ell(g,-11,-33,7,7,'#e4dfcc','#77b5bb');rr(g,0,-34,16,6,3,'#e5f4e5');
  }else if(p.type==='dish'){
   rr(g,-4,-47,9,31,4,'#bac6ce','#4f6c80');g.save();g.translate(0,-48);g.rotate(-.6);
   ell(g,0,0,25,10,'#cedde4','#8db3c5',2);g.strokeStyle='#526e87';g.lineWidth=1.5;g.beginPath();g.moveTo(-20,0);g.lineTo(0,-16);g.lineTo(20,0);g.stroke();ell(g,0,-16,4,4,'#9bfff0');g.restore();
  }else{
   ell(g,0,-25,24,11,'#142f4c','#9ff0f0',2);ell(g,0,-29,18,7,'#42769f','#74cedf');g.strokeStyle='#dfd2a3';g.lineWidth=1.8;g.beginPath();g.arc(0,-46,17,0,Math.PI*2);g.stroke();ell(g,0,-46,12,17,null,'#96e8f4',1.5);ell(g,0,-46,16,7,null,'#b7f1e9',1.3);ell(g,0,-46,3,3,'#e7fff9');
  }
  g.restore();return;
 }
 if(p.type==='hologram'){
  box(g,p.x,p.y,1.25,1.25,15,'#345c72');g.save();g.translate(sx,sy);
  ell(g,0,-18,28,12,'#21495e','#d7c6a4',2.3);ell(g,0,-20,20,9,'#183f55','#9ef9ee',2);ell(g,0,-22,13,6,'#65f9ed','#d5ffff',1.3);
  poly(g,[[-29,-66],[-11,-82],[18,-78],[38,-63],[12,-55],[-10,-58]],'#58dce65c','#d0fff6',1.6);
  poly(g,[[-15,-62],[-4,-75],[18,-67],[25,-58],[8,-57]],'#b2ffef54','#9afff4',1.4);
  poly(g,[[-8,-54],[-3,-62],[9,-59],[9,-51]],'#a8fff177','#9cfff4');
  for(let i=0;i<4;i++)ell(g,0,-32-i*8,18+i*2,5+i,null,'#80eafe33',1);
  g.restore();return
 }
 if(p.type==='shuttle'){
  box(g,p.x,p.y,1.35,1.35,8,'#475b68');g.save();g.translate(sx,sy);
  poly(g,[[-29,-23],[-10,-47],[14,-55],[30,-31],[13,-16],[-10,-13]],'#dde4e8','#405776',2);
  poly(g,[[-23,-22],[-2,-34],[-3,-12]],'#96b8ca','#486477');poly(g,[[18,-31],[29,-18],[9,-15]],'#a6b9c5','#486477');
  poly(g,[[-7,-37],[11,-48],[20,-34],[5,-30]],'#30547a','#97e9fb',1.4);rr(g,-11,-21,13,8,3,'#7ccccc','#374759');
  for(const x of [-6,4])ell(g,x,-13,4,3,'#92ffff','#375f7e');g.restore();return
 }
 basePropDraw(p,g);g.save();g.translate(sx,sy);
 if(['reactor','tank'].includes(p.type)){
  const h=p.type==='reactor'?58:46;
  for(const x of [-19,19])rr(g,x-2,-h+5,4,h-26,1,'#bfd5d5','#3d6275');
  for(const y of [-h+13,-h+27])rr(g,-23,y,46,3,1,'#a5b6c0','#385567');
  rr(g,-12,-h+12,24,h-27,6,'#62e7f53d','#b2f5ff65');ell(g,0,-h+17,5,8,'#dcffffa0');
 }else if(['console','screen','cabinet'].includes(p.type)){
  const h=p.type==='cabinet'?36:30;
  rr(g,-21,-h-14,42,14,3,'#112f50','#83e6ec');
  for(let i=0;i<5;i++)rr(g,-18+i*8,-h-12,6,2+(i*3)%8,1,i%2?'#97f5e8':'#62bffa');
  for(let i=0;i<4;i++)ell(g,-16+i*10,-h+8,1.7,1.2,i===0?'#fbd58c':'#68e3dd');
 }else if(p.type==='bed'){rr(g,-19,-37,20,13,4,'#f7fbef','#83a7b8');rr(g,0,-33,17,4,1,'#80eddf');}
 else if(p.type==='crate'){rr(g,-8,-29,16,7,2,'#bbd2d9','#424d55');rr(g,-5,-28,10,2,1,'#39505f');}
 else if(p.type==='plant'){ell(g,-6,-35,2.3,3.5,'#e7c39d');ell(g,8,-30,2.3,3.3,'#f8df9f')}
 g.restore()
}
// Reuse static equipment art; visibility and animated overlays still draw per object.
const propSprites=new Map(),PROP_W=180,PROP_H=150,PROP_Y=105;
function cachedPropDraw(p,damage=false){const rs=lowQuality()?1:1.5,key=p.type+'|'+p.room?.kind+'|'+p.color+'|'+rs+'|'+(damage?1:0);let sprite=propSprites.get(key);
 if(!sprite){sprite=document.createElement('canvas');sprite.width=PROP_W*rs;sprite.height=PROP_H*rs;const g=sprite.getContext('2d');g.scale(rs,rs);g.translate(PROP_W/2,PROP_Y);propDraw({...p,x:0,y:0},g,damage);propSprites.set(key,sprite);if(propSprites.size>(lowQuality()?44:56))propSprites.delete(propSprites.keys().next().value)}
 else{propSprites.delete(key);propSprites.set(key,sprite)}
 const [x,y]=iso(p.x,p.y);ctx.drawImage(sprite,x-PROP_W/2,y-PROP_Y,PROP_W,PROP_H)
}
function gHoloPulse(g,t){const f=(t*.35)%1;ell(g,0,-24-f*38,16+f*8,5+f*3,null,'#a9fff0',1.4);for(let i=0;i<4;i++)ell(g,-8+i*5,-27-((f+i/4)%1)*34,1.5,1.5,'#d9fffd')}
function propMotion(p){if(lowQuality()||motionReduced()||globalThis.RemakeArt?.hasProp(p))return;const [x,y]=iso(p.x,p.y),t=clock+p.x*.31+p.y*.23,pulse=.5+.5*Math.sin(t*2.1);ctx.save();ctx.translate(x,y);
 if(['reactor','tank'].includes(p.type)){const h=p.type==='reactor'?58:46;ctx.globalAlpha=.22+pulse*.24;ell(ctx,0,-h,16+pulse*3,6+pulse*1.5,null,'#aaf4f0',1.4);for(let i=0;i<3;i++){const f=(t*.23+i/3)%1;ell(ctx,-9+i*9,-15-f*(h-22),1.2,1.8,'#def8ff')}}
 else if(['console','screen','cabinet'].includes(p.type)){const h=p.type==='cabinet'?36:30;ctx.globalAlpha=.7;for(let i=0;i<4;i++)rr(ctx,-17+i*10,-h-11,6,2+((Math.floor(t*2.5+i*2)%4)),1,i===Math.floor(t*2)%4?'#e5ffff':'#86f4cc');ctx.globalAlpha=.2+pulse*.35;rr(ctx,-20,-h-12+(t*7)%10,40,1.5,1,'#e3ffff')}
 else if(p.type==='hologram'){ctx.globalAlpha=.25+pulse*.3;gHoloPulse(ctx,t);}
 else if(p.type==='table'){ctx.globalAlpha=.18+pulse*.32;ell(ctx,0,-22,15+pulse*4,7+pulse*2,null,'#9df6f7',1.2)}
 ctx.restore()}
function inBounds(x,y,b,pad=100){if(!b)return true;const [a,c]=iso(x,y);return a>b.left-pad&&a<b.left+b.w+pad&&c>b.top-pad&&c<b.top+b.h+pad}
function mixColor(a,b,t){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')}
function hullPath(g,vertices,fill,stroke,w=1,offset=0){poly(g,vertices.map(([x,y])=>{const p=iso(x,y);return [p[0],p[1]+offset]}),fill,stroke,w)}
const hullOutline=[[.2,8],[4.5,3.8],[18,.5],[38,-.1],[57,1.5],[66,6],[76,13],[85,21],[85,31],[77,42],[64,49],[42,53.1],[15,53.1],[3,44],[.2,34]];
function paintHull(g){
 // Outside the walkable grid: darker exterior plating, separated from navigable floor.
 hullPath(g,hullOutline,'#101e32','#1a3446',3,20);
 hullPath(g,hullOutline,'#294e60','#76a9b7',3);
 const inside=hullOutline.map(([x,y])=>[41+(x-41)*.97,26+(y-26)*.95]);hullPath(g,inside,'#132638','#365e73',2.4);
 const inner=hullOutline.map(([x,y])=>[41+(x-41)*.94,26+(y-26)*.92]);hullPath(g,inner,'#101b2a','#698b9a',1.5);
 for(const y of [11,22,30,42]){
  if(globalThis.RemakeArt?.hasExteriorPod()){
   // Exterior nacelle attaches to the vessel with a beveled structural pylon;
   // these parts sit outside the navigable deck, which is painted afterwards.
   const mount=[[-2.7,y-.62],[2.3,y-.72],[2.8,y+.55],[-2.1,y+.78]];
   hullPath(g,mount,'#24394b','#142638',2,13);hullPath(g,mount,'#526b78','#a7bac0',1.5,2);
   hullPath(g,[[-2.3,y-.40],[2.2,y-.5],[2.35,y+.22],[-1.85,y+.44]],'#253e50','#7d969e',1.4,0);
   for(const k of [-1.1,.05,1.2])hullPath(g,[[k,y-.57],[k+.16,y-.57],[k+.16,y+.45],[k,y+.45]],'#c19a68','#dcc19a',.7,-1);
   globalThis.RemakeArt.exteriorPod(g,...iso(-1.8,y));continue;
  }
  const pts=[[-1.8,y-2], [1.5,y-2.6],[3,y-1.8],[3,y+1.8],[1.5,y+2.6],[-1.8,y+2]];
  hullPath(g,pts,'#506e7a','#263949',2,12);hullPath(g,pts,'#6b9eae','#b2cbd4',1.4);
  const [x,sy]=iso(-1.8,y);g.save();g.translate(x,sy);g.rotate(-.48);const glow=gradient(g,0,-17,34,'#337eaa','#b2f8ff');rr(g,-15,-17,30,34,9,glow,'#b0f4f7');rr(g,-13,-12,7,24,3,'#e8ffff','#7bc8dc');g.restore();
 }
 // Segmented outer armor and copper locking plates.
 for(let i=0;i<hullOutline.length;i++){
  const a=hullOutline[i],b=hullOutline[(i+1)%hullOutline.length];const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.max(1,Math.floor(Math.hypot(dx,dy)/3.5));
  for(let j=0;j<n;j++){let t=(j+.5)/n,x=a[0]+dx*t,y=a[1]+dy*t;const [px,py]=iso(x,y);if(j%2===0)ell(g,px,py,3,2,'#d7c19c','#423d36');}
  const A=iso(a[0]+dx*.28,a[1]+dy*.28),B=iso(a[0]+dx*.72,a[1]+dy*.72);g.strokeStyle=i%2?'#77c5cf':'#ccae83';g.lineWidth=4;g.beginPath();g.moveTo(...A);g.lineTo(...B);g.stroke();
 }
}
function drawFloor(g,bounds){
 const ctx=g||canvas.getContext('2d');paintHull(ctx);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const r=grid[y][x];if(!r||!inBounds(x+.5,y+.5,bounds))continue;
  const a=iso(x,y),b=iso(x+1,y),c=iso(x+1,y+1),d=iso(x,y+1),[cx,cy]=iso(x+.5,y+.5);
  if(!tile(x,y+1))poly(ctx,[d,c,[c[0],c[1]+16],[d[0],d[1]+16]],'#314c5c','#6c889a');
  if(!tile(x+1,y))poly(ctx,[b,c,[c[0],c[1]+16],[b[0],b[1]+16]],'#213b52','#648696');
  const isCorr=r===corridor||r===service,light=((x+y)%2===0);
  const base=isCorr?(r===service?'#5f7287':'#70838f'):mixColor(r.c,'#405160',.61);
  poly(ctx,[a,b,c,d],shade(base,light?1.05:.96),'#243b4d8c',1);
  const textured=globalThis.RemakeArt?.deck(ctx,r,x,y);
  // Beveled panel seams, inset screws and direction guides.
  if(!lowQuality()&&!textured){
   poly(ctx,[[cx-18,cy],[cx,cy-8],[cx+18,cy],[cx,cy+8]],null,'#d8e5e418',.9);
   if((x+y)%3===0)ell(ctx,cx-14,cy,1.7,1,'#b7cdd1','#637581',.7);
  }
  if(isCorr){
   const horizontal=tile(x-1,y)?.kind===r.kind&&tile(x+1,y)?.kind===r.kind;
   const vertical=tile(x,y-1)?.kind===r.kind&&tile(x,y+1)?.kind===r.kind;
   if((horizontal&&(x%6===0)&&(y%3===1))||(vertical&&(y%6===0)&&(x%3===1))){
    const q=horizontal?[[x+.2,y+.33],[x+.55,y+.5],[x+.2,y+.67],[x+.38,y+.67],[x+.73,y+.5],[x+.38,y+.33]]:[[x+.33,y+.2],[x+.5,y+.55],[x+.67,y+.2],[x+.67,y+.38],[x+.5,y+.73],[x+.33,y+.38]];
    poly(ctx,q.map(([i,j])=>iso(i,j)),'#b7f8eeab');
   }
   // Lit floor strips frame real boundaries; no invisible decorative barriers.
   for(const [dx,dy,e,f] of [[0,-1,a,b],[1,0,b,c],[0,1,d,c],[-1,0,a,d]]){
    if(tile(x+dx,y+dy))continue;
    ctx.strokeStyle='#d9c394';ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(f[0],f[1]);ctx.stroke();
   }
  }else{
   const neighbors=[[0,-1,a,b],[1,0,b,c],[0,1,d,c],[-1,0,a,d]];
   for(const [dx,dy,e,f] of neighbors){const v=tile(x+dx,y+dy);if(v&&v!==r&&(v===corridor||v===service)){
    ctx.strokeStyle=r.c+'b0';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(f[0],f[1]);ctx.stroke();
   }}
  }
 }
 // Engraved octagonal central hub medallion; artwork only, shared walkable footprint stays unchanged.
 const center=SPAWN,cp=iso(center.x,center.y);
 if(inBounds(center.x,center.y,bounds,350)){const points=Array.from({length:40},(_,i)=>iso(center.x+3.78*Math.cos(i*Math.PI/20),center.y+3.78*Math.sin(i*Math.PI/20)));poly(ctx,points,'#173e5050');for(let i=0;i<24;i++){const a=i*Math.PI/12,b=a+.06;poly(ctx,[iso(center.x+4.04*Math.cos(a),center.y+4.04*Math.sin(a)),iso(center.x+4.32*Math.cos(a),center.y+4.32*Math.sin(a)),iso(center.x+4.32*Math.cos(b),center.y+4.32*Math.sin(b)),iso(center.x+4.04*Math.cos(b),center.y+4.04*Math.sin(b))],i%3===0?'#d1fbffbb':'#18b0b77a')}}
 for(const [rad,col,w] of [[4.55,'#142b38',24],[4.45,'#bd985edc',4],[4.22,'#5cebd9bc',5],[4.05,'#091b27b8',15],[3.86,'#c6a86e9c',2],[3.57,'#7ac9cf77',2]]){
  if(!inBounds(center.x,center.y,bounds,350))continue;
  poly(ctx,Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return iso(center.x+rad*Math.cos(a),center.y+rad*Math.sin(a))}),null,col,w)
 }
 for(const p of tacticalPaths){if(!inBounds(p.x+p.w/2,p.y+p.h/2,bounds,150))continue;const mid=p.y+p.h/2;for(const y of [mid-.72,mid+.72])poly(ctx,[[p.x+.15,y],[p.x+p.w-.15,y],[p.x+p.w-.15,y+.1],[p.x+.15,y+.1]].map(([x,y])=>iso(x,y)),'#b5f7edb0')}
 for(const r of rooms){
  if(r.kind==='bridge'&&inBounds(r.x+r.w/2,r.y+r.h/2,bounds,340)){for(const x of [r.x+1.23,r.x+r.w-1.23]){const a=iso(x,r.y+1.8),b=iso(x,r.y+r.h-1.8);ctx.strokeStyle='#102737';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.strokeStyle='#49c8d695';ctx.lineWidth=2.2;ctx.stroke()}}
  globalThis.RemakeImmersion?.decorate(ctx,r,bounds);const [x,y]=iso(r.x+r.w/2,r.y+r.h/2+.3);if(!inBounds(r.x+r.w/2,r.y+r.h/2,bounds,160))continue;
  ctx.font='bold 15px system-ui';ctx.textAlign='center';const width=ctx.measureText(r.name).width;
  rr(ctx,x-width/2-9,y-15,width+18,22,5,'#162b3b9c',r.c+'66');ctx.fillStyle='#f1f9fa';ctx.fillText(r.name,x,y);
 }
}
const backWalls=[],frontWalls=[];
for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(tile(x,y)){
 if(!tile(x,y-1))backWalls.push({x,y,dir:'n'});if(!tile(x-1,y))backWalls.push({x,y,dir:'w'});
 if(!tile(x,y+1))frontWalls.push({x,y,dir:'s'});if(!tile(x+1,y))frontWalls.push({x,y,dir:'e'});
}
function wall(w,front=false,g){const ctx=g||canvas.getContext("2d");let {x,y,dir}=w, a,b;const r=tile(x,y);
 if(dir==='n'){a=iso(x,y);b=iso(x+1,y)}else if(dir==='w'){a=iso(x,y);b=iso(x,y+1)}else if(dir==='s'){a=iso(x,y+1);b=iso(x+1,y+1)}else{a=iso(x+1,y);b=iso(x+1,y+1)}
 const h=front?12:54;const aa=[a[0],a[1]-h],bb=[b[0],b[1]-h];
 poly(ctx,[a,b,bb,aa],front?'#526d7a':'#426478','#7797a6',1.3);
 globalThis.RemakeArt?.wallTexture(ctx,r,a,b,h,front);
 const A0=[aa[0],aa[1]-3],B0=[bb[0],bb[1]-3];poly(ctx,[aa,bb,B0,A0],'#b79a69','#eed5a0',.7);
 ctx.strokeStyle=front?'#bcc3bc':r.c+'dd';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...aa);ctx.lineTo(...bb);ctx.stroke();
 if(!front&&['bridge','observation','security','oxygen','lab'].includes(r.kind)){
  const A=[a[0]*.88+b[0]*.12,a[1]*.88+b[1]*.12-47],B=[a[0]*.12+b[0]*.88,a[1]*.12+b[1]*.88-47];const C=[B[0],B[1]+34],D=[A[0],A[1]+34];
  poly(ctx,[A,B,C,D],gradient(ctx,A[0],A[1],35,r.kind==='oxygen'?'#437b75':'#293f79','#101b35'),'#93c8daaa',1.4);
  for(let j=0;j<3;j++){const t=.18+j*.26,px=A[0]*(1-t)+B[0]*t,py=A[1]*(1-t)+B[1]*t;ell(ctx,px,py+5+(j%2)*6,1.4,1.1,'#edeeffcf')}
 }
 if(!front){if((x+y)%5===0){poly(ctx,[[a[0]*.85+b[0]*.15,a[1]*.85+b[1]*.15-29],[a[0]*.15+b[0]*.85,a[1]*.15+b[1]*.85-29],[a[0]*.15+b[0]*.85,a[1]*.15+b[1]*.85-17],[a[0]*.85+b[0]*.15,a[1]*.85+b[1]*.15-17]],gradient(ctx,a[0],a[1]-30,14,'#426b8e','#11293e'),r.c+'a0',.8)}const l=[a[0]*.8+b[0]*.2,a[1]*.8+b[1]*.2-12],rrr=[a[0]*.2+b[0]*.8,a[1]*.2+b[1]*.8-12];ctx.strokeStyle='#9bd4ec35';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...l);ctx.lineTo(...rrr);ctx.stroke();if((x+y)%4===0){ctx.strokeStyle='#80e5e6';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(a[0]*.6+b[0]*.4,a[1]*.6+b[1]*.4-25);ctx.lineTo(a[0]*.3+b[0]*.7,a[1]*.3+b[1]*.7-25);ctx.stroke()}}
}
function marker(t){const [x,y]=iso(t.x,t.y);ell(ctx,x,y,23,11,t.done?'#6ce5bc30':'#f5d56b25',t.done?'#6ce5bc70':'#f5d56b',1.5);if(t.done)return;let f=motionReduced()?0:Math.sin(clock*3)*3;ctx.save();ctx.translate(x,y-30+f);poly(ctx,[[0,-13],[13,-4],[13,6],[0,14],[-13,6],[-13,-4]],'#173953','#f8da88',2);ctx.font='bold 19px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffdf82';ctx.fillText(t.symbol,0,6);ctx.restore()}
function playerDraw(p,isMe,damage=null){const [x,y]=iso(p.x,p.y);ctx.save();globalThis.RemakeJourney?.ground(ctx,x,y,{ghost:p.ghost,dark:!!damage?.blackout,low:lowQuality(),color:tile(p.x,p.y)?.c||'#9fdde3'});if(p.ghost)ctx.globalAlpha=.48;const wolf=isMe?p.wolf:p.ally;const ring=wolf?'#ff8393':'#7df5dc';
 if(isMe||wolf){ell(ctx,x,y,31,15,wolf?'#ff657526':'#79f4dc17',ring,2);ell(ctx,x,y,25,11,null,ring+'80',1)}
 const phase=clock+RemakeActing.seed(p.id??p.name),motion=globalThis.RemakePresentation?.motion(p,isMe),stage=isMe?globalThis.RemakeImmersion?.active():null;
 const alarm=isMe&&!p.ghost?globalThis.RemakeJourney?.current(clock):null;
 const pose=p.ghost?'ghost':isMe?(p.activity==='working'&&paused?'working':p.poseUntil>clock?p.pose:alarm?'alert':'idle'):'idle';
 const acting={...motion,actionTime:pose==='working'?Math.max(0,clock-(stage?.startedAt??clock)):pose==='ghost'?1:pose==='alert'?alarm.age:Math.max(0,clock-(p.poseAt??clock)),workPulse:stage?Math.max(0,1-(clock-stage.pulseAt)/.55):0,workMode:stage?.mode,workStyle:stage?.puzzle};
 if(pose==='strike'&&p.poseFace){acting.face=p.poseFace;acting.turnScale=1;acting.lean=0}
 // Private task only: aim the visual rig toward the genuine machine, without changing
 // the player's authoritative facing or location. Never draw a connection through a wall.
 const target=pose==='working'&&stage?.target&&Math.hypot(stage.target.x-p.x,stage.target.y-p.y)<=2.65&&lineVisible(p.x,p.y,stage.target.x,stage.target.y,stage.target,2.65)?stage.target:null;
 if(target){const [tx,ty]=iso(target.x,target.y);acting.face=tx>=x?1:-1;acting.turnScale=1;acting.lean=0}

 const ghost=p.ghost?RemakeActing.ghost(phase,motionReduced()):null;
 if(ghost&&ghost.trail>0){ctx.save();ctx.globalAlpha*=ghost.trail;ell(ctx,x,y+1,23,8,'#b5ecff35','#b7efff',1);ell(ctx,x,y-ghost.hover*.4,17,5,null,'#b7efff',1);ctx.restore()}
 astronaut(ctx,x,y-(ghost?.hover??0),p.color,phase,motion?.moving??p.moving,(target?acting.face:p.face),isMe?1.00:.89,p.outfit,p.look,pose,acting);
 if(target){const [tx,ty]=iso(target.x,target.y);globalThis.RemakeJourney?.link(ctx,x+acting.face*30,y-37,tx,ty-44,acting.workPulse,stage.mode,motionReduced())}
 if(alarm&&pose==='alert')globalThis.RemakeJourney?.alert(ctx,x+42,y,alarm.type,alarm.strength,motionReduced());
 if(isMe&&pose==='strike')globalThis.RemakePresentation?.strikeWorld(ctx,x,y,p.poseFace||p.face,player.poseUntil-clock);
 ctx.font=isMe?'bold 13px system-ui':'12px system-ui';ctx.textAlign='center';const label=p.name+(p.ally?' · 狼人':p.ghost?' · 幽靈':'');const width=ctx.measureText(label).width+18;rr(ctx,x-width/2,y-115,width,21,9,wolf?'#54253ae8':isMe?'#0a3346de':'#091b2bc9',isMe?ring+'80':null);ctx.fillStyle=wolf?'#ffc4cf':isMe?'#b8ffe9':'#e5f6ff';ctx.fillText(label,x,y-100);if(isMe)poly(ctx,[[x-5,y-119],[x+5,y-119],[x,y-125]],ring);ctx.restore()
}
function bodyDraw(b){const [x,y]=iso(b.x,b.y),age=Number.isFinite(b.visualAge)?b.visualAge:Number.isFinite(b.visualBornAt)?Math.max(0,clock-b.visualBornAt):9,f=RemakeActing.fall(age,motionReduced());
 ctx.save();ctx.translate(x,y);ell(ctx,0,2,35,13,'#030a148a');ctx.save();ctx.translate(0,-f.rise);ctx.rotate(f.angle);
 // Neutral, sealed visor: no cosmetic identity beyond the public suit color.
 rr(ctx,-11,-20,40,24,11,gradient(ctx,0,-20,24,shade(b.color,1.1),shade(b.color,.55)),'#20374c');rr(ctx,-2,-21,21,9,4,shade(b.color,.75),'#91b9ca');rr(ctx,18,-18,13,10,4,shade(b.color,.7),'#29475a');rr(ctx,18,-5,13,10,4,shade(b.color,.7),'#29475a');ell(ctx,-15,-11,21,19,gradient(ctx,0,-31,42,'#cfe9f4',shade(b.color,.64)),'#355775',1.5);ell(ctx,-15,-11,17,15,gradient(ctx,0,-26,32,'#b3d4df','#58758d'),'#9cb9c8');ctx.strokeStyle='#d9f2f2';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(-25,-7);ctx.lineTo(-19,-7);ctx.moveTo(-12,-7);ctx.lineTo(-6,-7);ctx.stroke();ctx.restore();
 if(f.impact>0){ctx.save();ctx.globalAlpha*=f.impact*.65;ell(ctx,0,1,33+f.impact*12,12+f.impact*5,null,'#ffca87',2);ctx.restore()}
 ell(ctx,0,2,37,16,null,'#ffcb7470',1.4);const bob=motionReduced()?0:Math.sin(clock*3)*2;poly(ctx,[[0,-57+bob],[14,-44+bob],[0,-31+bob],[-14,-44+bob]],'#623d2b','#f8d386',1.5);ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffde97';ctx.fillText('!',0,-38+bob);ctx.font='bold 12px system-ui';ctx.fillStyle='#ffdfb2';ctx.fillText(b.name+' · 失訊',0,26);ctx.restore();globalThis.RemakePresentation?.lostWorld(ctx,x,y)
}
function isFree(x,y){const radius=.18;for(const dx of [-radius,radius])for(const dy of [-radius,radius])if(!tile(x+dx,y+dy))return false;return !nearbyProps(x,y).some(p=>Math.abs(p.x-x)<.67&&Math.abs(p.y-y)<.67)}
function blocksSight(x,y,ignoreProp=null){if(!tile(x,y))return true;return nearbyProps(x,y).some(p=>p!==ignoreProp&&['cabinet','reactor','tank','screen','crate','cover','engineCore','powerRack','medPod'].includes(p.type)&&Math.abs(p.x-x)<.61&&Math.abs(p.y-y)<.61)}
function lineVisible(fromX,fromY,toX,toY,ignoreProp=null,radius=SIGHT){const dx=toX-fromX,dy=toY-fromY,d=Math.hypot(dx,dy);if(d>radius)return false;if(d<.18)return true;const steps=Math.ceil(d/.14);for(let i=1;i<=steps;i++){const f=i/steps;if(blocksSight(fromX+dx*f,fromY+dy*f,ignoreProp))return false}return true}
function currentSight(){return globalThis.SpaceNet?.sightRadius?.()??SIGHT}
function visible(p,ignoreProp=null){return !visionEnabled||lineVisible(player.x,player.y,p.x,p.y,ignoreProp,currentSight())}
let visibilityPoly=[],visionAnchor={x:-999,y:-999},lastSightRadius=0;
function refreshSight(){const radius=currentSight();if(radius===lastSightRadius&&Math.hypot(player.x-visionAnchor.x,player.y-visionAnchor.y)<.10&&visibilityPoly.length)return;lastSightRadius=radius;visionAnchor={x:player.x,y:player.y};visibilityPoly=[];for(let k=0;k<192;k++){const a=k*Math.PI*2/192,dx=Math.cos(a),dy=Math.sin(a);let d=.10;while(d<radius&&!blocksSight(player.x+dx*d,player.y+dy*d))d+=.10;d=Math.min(radius,Math.max(.12,d-.04));visibilityPoly.push(iso(player.x+dx*d,player.y+dy*d))}}
function drawFog(bounds){if(!visionEnabled)return;refreshSight();ctx.save();ctx.beginPath();ctx.rect(bounds.left-100,bounds.top-150,bounds.w+200,bounds.h+300);for(let i=0;i<visibilityPoly.length;i++){const p=visibilityPoly[i];i?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.closePath();ctx.fillStyle=currentSight()<=DUST_SIGHT?'rgba(1,5,16,.91)':'rgba(2,8,19,.66)';ctx.fill('evenodd');ctx.restore();globalThis.RemakePolish?.fog(ctx,visibilityPoly)}
function hatchDraw(h){const [x,y]=iso(h.x,h.y);const alpha=visible(h)?1:.3;ctx.save();ctx.globalAlpha=alpha;ell(ctx,x,y,27,13,'#14263d','#cb9df5',2);ell(ctx,x,y,20,9,'#263b51','#8b72bb');ctx.strokeStyle='#c7a6f0';ctx.lineWidth=1.5;for(let i=-10;i<=10;i+=5){ctx.beginPath();ctx.moveTo(x+i-5,y-5);ctx.lineTo(x+i+5,y+5);ctx.stroke()}ctx.fillStyle='#d8b7ff';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillText('⇄ '+h.id,x,y-17);ctx.restore()}
function setRoute(x,y){
 if(!isFree(x,y)){toast('這個位置無法通行');return}
 const path=SWNavigation.plan(player.x,player.y,x,y);if(path===null){toast('無法抵達這個位置');return}
 autoRoute=path;if(path.length)toast('已設定行走路線');
}
function move(p,dx,dy,trace=null){return SWNavigation.manual(p,dx,dy,trace)}
function findPath(sx,sy,tx,ty){return SWNavigation.plan(sx,sy,tx,ty)||[]}
function npcUpdate(dt){for(const p of npcs){
 p.moving=false;if(p.wait>0){p.wait-=dt;continue}
 if(!p.route.length){const r=rooms[Math.floor(Math.random()*rooms.length)],q=SWNavigation.roomPoint(r,Math.random());p.route=q?SWNavigation.plan(p.x,p.y,q.x,q.y)||[]:[];p.wait=.3+Math.random()*.8;continue}
 const step=SWNavigation.follow(p,p.route,dt*1.6);p.moving=step.moving;if(step.blocked){p.route=[];p.wait=.3}else if(!p.route.length)p.wait=1+Math.random()*2;
}}
$('cancelRoute').onclick=()=>{autoRoute=[];player.moving=false;toast('已取消導航')};
let skyCache=null;
let frameSample=null,perfStart=null,perfDraws=0,perfCost=0;
const perfNow=()=>globalThis.performance?.now?.()??0;
function resetPerf(){framePacer.reset();frameSample=null;perfStart=null;perfDraws=0;perfCost=0}
function noteDraw(now,cost){if(perfStart===null||now<perfStart){perfStart=now;perfDraws=0;perfCost=0;return}
 perfDraws++;perfCost+=Math.max(0,cost);if(now-perfStart>=2000){frameSample={fps:Math.round(1000*perfDraws/(now-perfStart)),drawMs:Math.round(perfCost/perfDraws*10)/10};perfStart=now;perfDraws=0;perfCost=0}
}
function resize(){lastRender=-Infinity;sw=canvas.clientWidth;sh=canvas.clientHeight;dpr=Math.min(devicePixelRatio||1,lowQuality()?1.25:2);canvas.width=Math.round(sw*dpr);canvas.height=Math.round(sh*dpr);skyCache=null;floorCache=null;cacheBounds=null;floorRegions.length=0;propSprites.clear();resetPerf();stars=Array.from({length:lowQuality()?95:200},()=>({x:Math.random()*sw,y:Math.random()*sh,s:Math.random()*1.6+.3,b:Math.random()}));}
function paintSky(ctx){if(globalThis.RemakeImmersion?.sky(ctx,sw,sh,stars))return;const g=ctx.createRadialGradient(sw*.55,sh*.5,10,sw*.55,sh*.5,Math.max(sw,sh)*.7);g.addColorStop(0,'#1e3550');g.addColorStop(.55,'#0b1e32');g.addColorStop(1,'#040c19');ctx.fillStyle=g;ctx.fillRect(0,0,sw,sh);for(const s of stars){ctx.globalAlpha=.35+s.b*.55;ell(ctx,s.x,s.y,s.s,s.s,'#d5ecff')}ctx.globalAlpha=1;const x=sw*.84,y=sh*.73,r=Math.min(sw,sh)*.18;const planet=ctx.createRadialGradient(x-r*.3,y-r*.45,0,x,y,r);planet.addColorStop(0,'#527ba8');planet.addColorStop(.54,'#244364');planet.addColorStop(1,'#101a39');ell(ctx,x,y,r,r,planet,'#5c8cb453',2);ctx.save();ctx.translate(x,y);ctx.rotate(-.36);ell(ctx,0,0,r*1.5,r*.36,null,'#6a9dca42',5);ell(ctx,0,0,r*1.28,r*.3,null,'#8bbbdf42',2);ctx.restore()}
function backdrop(){if(sw<=0||sh<=0)return;if(!skyCache){const rs=Math.min(1,Math.sqrt(1200000/(sw*sh)),4096/Math.max(sw,sh));skyCache=document.createElement('canvas');skyCache.width=Math.max(1,Math.floor(sw*rs));skyCache.height=Math.max(1,Math.floor(sh*rs));const g=skyCache.getContext('2d');g.scale(skyCache.width/sw,skyCache.height/sh);paintSky(g)}
 ctx.drawImage(skyCache,0,0,sw,sh);if(lowQuality()||motionReduced())return;
 const r=Math.min(sw,sh)*.18;for(let i=0;i<stars.length;i+=Math.ceil(stars.length/16)){const s=stars[i];if(Math.abs(s.x-sw*.84)<1.6*r&&Math.abs(s.y-sh*.73)<1.1*r)continue;ctx.globalAlpha=(.5+.5*Math.sin(clock*.6+s.x))*.27;ell(ctx,s.x,s.y,s.s,s.s,'#d5ecff')}ctx.globalAlpha=1
}
const mapCache=new Map();
function drawMap(g,cw,ch,labels=true){g.clearRect(0,0,cw,ch);const size=Math.min((cw-20)/W,(ch-18)/H),ox=(cw-W*size)/2,oy=(ch-H*size)/2;const key=cw+':'+ch+':'+labels;let base=mapCache.get(key);if(!base){base=document.createElement('canvas');base.width=cw;base.height=ch;const layer=base.getContext('2d');layer.fillStyle='#081524';layer.fillRect(0,0,cw,ch);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let r=grid[y][x];if(r){layer.fillStyle=r===corridor?'#70838f':r===service?'#7d90a8':shade(r.c,.62);layer.fillRect(ox+x*size,oy+y*size,size+.25,size+.25)}}for(const p of tacticalPaths){layer.fillStyle='#9ac5d6';layer.fillRect(ox+(p.x+.2)*size,oy+(p.y+.72)*size,(p.w-.4)*size,.55*size)}
for(const p of tacticalCover){layer.fillStyle='#26354c';layer.fillRect(ox+(p.x-.58)*size,oy+(p.y-.58)*size,1.16*size,1.16*size);if(labels){layer.strokeStyle='#b1c4d4';layer.lineWidth=.8;layer.strokeRect(ox+(p.x-.58)*size,oy+(p.y-.58)*size,1.16*size,1.16*size)}}
for(const r of rooms){layer.strokeStyle=r.c+'aa';layer.lineWidth=1;if(labels){layer.font='bold '+Math.max(8,Math.min(18,size*1.45))+'px system-ui';layer.textAlign='center';layer.fillStyle='#d7ecff';layer.fillText(r.short,ox+(r.x+r.w/2)*size,oy+(r.y+r.h/2+.3)*size)}}mapCache.set(key,base);if(mapCache.size>4)mapCache.delete(mapCache.keys().next().value)}g.drawImage(base,0,0);globalThis.RemakeDamage?.map(g,ox,oy,size,labels);
if(autoRoute.length){g.save();g.beginPath();g.moveTo(ox+player.x*size,oy+player.y*size);for(const [x,y] of autoRoute)g.lineTo(ox+x*size,oy+y*size);g.strokeStyle='#82f5dbb8';g.lineWidth=Math.max(1.2,Math.min(2.5,size*.22));g.stroke();g.restore()}
for(const h of ((!globalThis.SpaceNet?.active()||globalThis.SpaceNet.canHatch())?hatches:[])){ell(g,ox+h.x*size,oy+h.y*size,Math.max(1.8,size*.30),Math.max(1.8,size*.30),'#ba98f3')}for(const t of ((!globalThis.SpaceNet?.active()||globalThis.SpaceNet.canTask())?assignedTasks():[]))if(!t.done)ell(g,ox+t.x*size,oy+t.y*size,Math.max(2,size*.29),Math.max(2,size*.29),'#ffcf6a');for(const n of activeGhostNodes())ell(g,ox+n.x*size,oy+n.y*size,Math.max(2.5,size*.36),Math.max(2.5,size*.36),'#b9efff','#fff',.8);for(const n of globalThis.SpaceNet?.repairNodes?.()||[])ell(g,ox+n.x*size,oy+n.y*size,Math.max(4,size*.62),Math.max(4,size*.62),'#ff838e','#fff0c8',1.2);if(globalThis.SpaceNet?.terminalAvailable?.())ell(g,ox+SPAWN.x*size,oy+SPAWN.y*size,Math.max(3,size*.4),Math.max(3,size*.4),'#bed1ff','#879ef6',1.4);if(globalThis.SpaceNet?.monitorAvailable?.())ell(g,ox+MONITOR_TERMINAL.x*size,oy+MONITOR_TERMINAL.y*size,Math.max(3,size*.38),Math.max(3,size*.38),'#72d7ea','#d1f4ff',1.3);ell(g,ox+player.x*size,oy+player.y*size,Math.max(3.4,size*.48),Math.max(3.4,size*.48),'#91ffe1','#fff',1.2)}
function nearest(){if(globalThis.RemakeDamage?.state().preview)return null;const net=globalThis.SpaceNet,online=net?.active(),body=online?net.reportable():null;if(body)return body;const repair=online?net.repairable():null;if(repair)return repair;const terminal=online?net.terminalNearby():null;if(terminal)return terminal;const monitor=online?net.monitorNearby():null;if(monitor)return monitor;const ghost=activeGhostNodes().find(n=>lineVisible(player.x,player.y,n.x,n.y,null,1.35));if(ghost)return ghost;
 const taskOptions=!online||net.canTask()?assignedTasks().filter(t=>!t.done):[],hatchOptions=!online||net.canHatch()?hatches:[];
 return [...taskOptions,...hatchOptions].filter(t=>Math.hypot(t.x-player.x,t.y-player.y)<1.35&&lineVisible(player.x,player.y,t.x,t.y,null,1.35)).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]||null}
function updateHUD(){const list=assignedTasks(),count=list.filter(t=>t.done).length;$('fill').style.width=(list.length?count/list.length*100:0)+'%';$('taskCount').textContent=count+' / '+list.length+' 完成';$('taskList').innerHTML=list.map(t=>'<button class="task '+(t.done?'done':'')+'" id="task-'+t.type+'" '+(t.done?'disabled':'')+'><span class="check">'+(t.done?'✓':t.symbol)+'</span><span>'+t.name+'<small>'+t.room+'</small></span></button>').join('');for(const t of list)$('task-'+t.type).onclick=()=>{if(!t.done&&(!globalThis.SpaceNet?.active()||globalThis.SpaceNet.canTask()))setRoute(t.x,t.y)}}
let floorCache=null,cacheBounds=null,lastMap=-1,lastRoom='';const floorRegions=[];
function cachedFloor(bounds){const buffer=lowQuality()?180:240,quality=lowQuality();
 const usable=b=>b&&b.quality===quality&&bounds.left>=b.left+60&&bounds.top>=b.top+60&&bounds.left+bounds.w<=b.left+b.w-60&&bounds.top+bounds.h<=b.top+b.h-60&&Math.abs(bounds.w-b.viewW)<=40&&Math.abs(bounds.h-b.viewH)<=40;
 if(!floorCache||!usable(cacheBounds)){
  const old=floorRegions.findIndex(r=>usable(r.bounds));
  if(old>=0){const r=floorRegions.splice(old,1)[0];floorRegions.push(r);floorCache=r.canvas;cacheBounds=r.bounds}
  else{
   cacheBounds={left:bounds.left-buffer,top:bounds.top-buffer,w:bounds.w+buffer*2,h:bounds.h+buffer*2,viewW:bounds.w,viewH:bounds.h,quality};
   const b=cacheBounds,limit=quality?2:3;floorCache=floorRegions.length>=limit?floorRegions.shift().canvas:document.createElement('canvas');
   const rs=Math.min(1,4000/Math.max(b.w,b.h),Math.sqrt((quality?2500000:4800000)/(b.w*b.h)));
   floorCache.width=Math.ceil(b.w*rs);floorCache.height=Math.ceil(b.h*rs);const g=floorCache.getContext('2d');g.scale(rs,rs);g.translate(-b.left,-b.top);drawFloor(g,b);backWalls.filter(w=>inBounds(w.x,w.y,b)).forEach(w=>wall(w,false,g));frontWalls.filter(w=>inBounds(w.x,w.y,b)).forEach(w=>wall(w,true,g));
   floorRegions.push({canvas:floorCache,bounds:cacheBounds});
  }
 }
 const b=cacheBounds;ctx.drawImage(floorCache,b.left,b.top,b.w,b.h)
}
function emergencyMarker(n){const [x,y]=iso(n.x,n.y);const pulse=motionReduced()?1:1+Math.sin(clock*5)*.12;ctx.save();ell(ctx,x,y,27*pulse,13*pulse,'#d54d493c','#ff978b',2);poly(ctx,[[x,y-46],[x+15,y-33],[x,y-20],[x-15,y-33]],'#8a3947','#ffd1b1',1.5);ctx.fillStyle='#fff1d7';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText('!',x,y-27);ctx.restore()}
function signalEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderQuickSignals(list,now){const feed=$('quickSignalFeed'),visible=(list||[]).filter(s=>QUICK_SIGNALS[s.kind]&&s.at>now-SIGNAL_MS).slice(0,3);feed.hidden=!visible.length;const html=visible.map(s=>'<div class="signalLine '+(QUICK_SIGNALS[s.kind].wolf?'wolfSignal':'')+'"><strong>'+signalEscape(s.name)+'</strong> <span>'+signalEscape(QUICK_SIGNALS[s.kind].label+(s.target?'：'+s.target:'')+(s.cabin?' · '+s.cabin:''))+'</span></div>').join('');if(feed.innerHTML!==html)feed.innerHTML=html}
function showSignalDialog(wolf,targets,send){
 const plain=Object.entries(QUICK_SIGNALS).filter(([id,q])=>!q.wolf),secret=Object.entries(QUICK_SIGNALS).filter(([id,q])=>q.wolf&&id!=='focus');
 const button=([id,q])=>'<button class="netSecondary" id="signal-'+id+'">'+q.label+'</button>';
 show('快捷訊號','<p>公開訊號只供視野內附近玩家接收，持續 7 秒。</p><div class="signalGrid">'+plain.map(button).join('')+'</div>'+(wolf?'<div class="secretSignals"><strong>狼人私密頻道</strong><div class="signalGrid">'+secret.map(button).join('')+'</div><label>標記視野內目標<select id="signalTarget">'+targets.map(t=>'<option value="'+signalEscape(t.id)+'">'+signalEscape(t.name)+'</option>').join('')+'</select></label><button class="netPrimary" id="signal-focus" '+(!targets.length?'disabled':'')+'>鎖定目標</button></div>':''));
 for(const [kind] of [...plain,...(wolf?secret:[])])$('signal-'+kind).onclick=()=>send(kind);
 if(wolf)$('signal-focus').onclick=()=>{const target=$('signalTarget').value;if(target)return send('focus',target)};
}
// Optional afterlife activity: never modifies team tasks or win conditions.
function activeGhostNodes(){const mask=globalThis.SpaceNet?.ghostMask?.();return mask==null?[]:GHOST_NODES.filter(n=>!(mask&n.bit))}
let ghostHUDKey='';
function ghostHUD(){const net=globalThis.SpaceNet,mask=net?.ghostMask?.(),panel=$('ghostPanel');panel.hidden=mask==null;if(mask==null){ghostHUDKey='';return}
 const key=mask+':'+GHOST_NODES.map(n=>+lineVisible(player.x,player.y,n.x,n.y,null,1.35)).join('');
 if(ghostHUDKey===key)return;ghostHUDKey=key;$('ghostTitle').textContent='✧ 星光碎片 '+ghostCount(mask)+' / '+GHOST_NODES.length;
 $('ghostList').innerHTML=GHOST_NODES.map(n=>'<button class="task '+(mask&n.bit?'done':'')+'" id="ghost-'+n.id+'" '+(mask&n.bit?'disabled':'')+'><span class="check">'+(mask&n.bit?'✓':'✧')+'</span><span>'+n.name+'<small>'+n.room+' · '+(mask&n.bit?'已收集':lineVisible(player.x,player.y,n.x,n.y,null,1.35)?'點擊收集':'點擊前往')+'</small></span></button>').join('');
 for(const n of GHOST_NODES)$('ghost-'+n.id).onclick=()=>{if(mask&n.bit)return;if(lineVisible(player.x,player.y,n.x,n.y,null,1.35))return net.collectGhost(n);else setRoute(n.x,n.y)}
}
function ghostMarker(n){const [x,y]=iso(n.x,n.y);ell(ctx,x,y,17,8,'#91e7fa26','#b7ecff',1.5);ctx.save();ctx.translate(x,y-18);ctx.rotate(Math.PI/4);ctx.fillStyle='#b9efff';ctx.shadowColor='#96e7ff';ctx.shadowBlur=12;ctx.fillRect(-7,-7,14,14);ctx.restore();ctx.fillStyle='#d6f6ff';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillText('星光',x,y-34)}
function alarmEffect(type){const kind=['blackout','oxygen','reactor'].includes(type)?type:null;flashImpact(kind?'alarm-'+kind:'alarm');cue(kind?'alarm_'+kind:'alarm')}
// Device-local history; never writes identity or account information to the room.
const RECORD_KEY='space-wolves-records-remake-beta1';let recordsCache=null;
function roundRecords(){if(recordsCache)return recordsCache;try{const data=JSON.parse(localStorage.getItem(RECORD_KEY)||'[]');recordsCache=Array.isArray(data)?data.filter(r=>r&&typeof r.id==='string'&&r.stats&&['crew','wolf'].includes(r.role)&&['AI','多人'].includes(r.mode)).slice(0,100):[]}catch{recordsCache=[]}return recordsCache}
function personalResult(id,mode,role,won,stats){if(!stats){$('resultPersonal').textContent='';return}
 const clean=Object.fromEntries(['tasks','kills','reports','ghosts'].map(k=>[k,Math.max(0,Math.floor(Number(stats[k])||0))]));
 $('resultPersonal').textContent='你的表現　'+(role==='wolf'?'偽裝任務':'任務')+' '+clean.tasks+'　'+(role==='wolf'?'暗殺 '+clean.kills+'　':'')+'通報 '+clean.reports+'　星光 '+clean.ghosts+' / 3';
 const history=roundRecords();if(!history.some(r=>r.id===id)){history.unshift({id,mode,role,won:!!won,stats:clean});history.length=Math.min(history.length,100);try{localStorage.setItem(RECORD_KEY,JSON.stringify(history))}catch{}}
}
function showHistory(){const all=roundRecords(),summarize=mode=>{const a=all.filter(r=>r.mode===mode),wins=a.filter(r=>r.won).length;return mode+'：'+a.length+' 場 · '+wins+' 勝 · '+(a.length?Math.round(100*wins/a.length):0)+'% 勝率'};
 show('個人戰績','<div class="historyStats"><strong>'+summarize('多人')+'</strong><strong>'+summarize('AI')+'</strong></div><p>本裝置最近 100 場已完成對局，不跨裝置同步。</p>'+ (all.length?all.slice(0,12).map(r=>'<div class="historyRow"><span>'+r.mode+' · '+(r.role==='wolf'?'狼人':'船員')+'</span><strong class="'+(r.won?'historyWin':'historyLoss')+'">'+(r.won?'勝利':'敗北')+'</strong></div>').join(''):'<p>尚無已完成的對局。</p>')+'<button id="historyBack" class="choice">返回設定</button>');$('historyBack').onclick=settings}
const RELEASE_VERSION='V1.1.0 REMAKE 正式版';
function playtestReport(){const d=globalThis.SpaceNet?.diagnostics?.()||{},mode=globalThis.SpaceAI?.active()?'單人 AI':d.mode||'自由探索',quality=({auto:'自動',high:'高畫質',low:'省電流暢'})[prefs.quality]||'自動';return ['太空狼人殺 '+RELEASE_VERSION+' 封測回報','模式：'+mode,'畫面：'+sw+' × '+sh+'（CSS 像素）','畫質：'+quality,'畫面更新目標：'+framePacer.fps(prefs.quality)+' FPS',frameSample?'畫面更新：約 '+frameSample.fps+' FPS（本機估算）':'畫面更新：尚未取得樣本',...(frameSample?['每次繪製 JS 耗時：約 '+frameSample.drawMs+' ms（不含 GPU）']:[]),'連線：'+(d.connection||'不適用'),...(d.ping!=null?['最近成功請求延遲：'+d.ping+' ms']:[]),...(d.rttAverage!=null?['平滑 RTT：'+d.rttAverage+' ms','近 '+d.sampleCount+' 筆 P95 RTT：'+d.rttP95+' ms','延遲波動：'+d.jitter+' ms','位置校正次數：'+d.corrections,'待同步移動點：'+d.queuedPoints]:[]),...(d.failures!=null?['連續失敗次數：'+d.failures]:[]),...(d.syncRequests!=null?['本次連線同步請求：'+d.syncRequests]:[]),...(d.failedRequests!=null?['本次連線請求失敗：'+d.failedRequests,'成功恢復連線：'+d.recoveries]:[]),...(d.recoveredActions!=null?['已確認失聯操作：'+d.recoveredActions,'待確認操作：'+(d.pendingAction?'有':'無')]:[]),'問題描述：'].join('\n')}
async function copyReport(text){try{await navigator.clipboard.writeText(text);return true}catch{return false}}
function showPlaytestReport(){show('封測回報','<p>若遇到卡頓、斷線或操作問題，可複製以下資訊並附上問題描述。只包含畫面設定與連線狀態，不會自動上傳，也不包含身分、房號或登入憑證。</p><textarea id="playtestText" class="playtestText" readonly aria-label="匿名測試資訊"></textarea><button id="playtestCopy" class="netPrimary">複製回報資訊</button><p id="playtestStatus" role="status"></p><button id="playtestBack" class="choice">返回設定</button>');$('playtestText').value=playtestReport();$('playtestCopy').onclick=async()=>{const text=$('playtestText').value;const ok=await copyReport(text);if($('modalTitle').textContent!=='封測回報')return;$('playtestStatus').textContent=ok?'已複製，可貼給開發者。':'無法使用剪貼簿，請長按文字手動複製。';if(!ok)$('playtestText').select?.()};$('playtestBack').onclick=settings}
function resultReport(mode,roster,progress,winner,reason,meta={}){const crew=roster.filter(p=>p.role==='crew'),wolves=roster.filter(p=>p.role==='wolf'),bots=roster.filter(p=>mode==='AI'?!p.human:!!p.bot).length;return ['太空狼人殺 '+RELEASE_VERSION+' 對局摘要','模式：'+mode,...(meta.tempo&&Object.hasOwn({classic:1,scaled:1,explore:1,trial:1},meta.tempo)?['AI 節奏：'+({classic:'經典',scaled:'依人數調整',explore:'探索友善',trial:'實戰試驗'})[meta.tempo]]:[]),...(Object.hasOwn({easy:1,normal:1,hard:1},meta.difficulty??meta.settings?.difficulty)?['AI 難度：'+({easy:'簡單',normal:'普通',hard:'困難'})[meta.difficulty??meta.settings?.difficulty]]:[]),'席位：'+roster.length+'（真人 '+(roster.length-bots)+' / AI '+bots+'）','勝利陣營：'+(winner==='wolf'?'狼人':'船員'),'勝利原因：'+reason,'存活船員：'+crew.filter(p=>p.alive).length+' / '+crew.length,'存活狼人：'+wolves.filter(p=>p.alive).length+' / '+wolves.length,'全艦任務：'+(progress?.done||0)+' / '+(progress?.total||0),...(meta.settings?['設定：討論 '+meta.settings.discuss+' 秒 / 投票 '+meta.settings.vote+' 秒 / 暗殺冷卻 '+meta.settings.kill+' 秒 / 狼人 '+wolves.length+' 名']:[]),...(meta.balance?['對局時間：'+(meta.balance.durationSeconds==null?'未知':meta.balance.durationSeconds+' 秒'),'暗殺次數：'+meta.balance.kills,'首次暗殺：'+(meta.balance.firstKillSeconds==null?'無紀錄':meta.balance.firstKillSeconds+' 秒')]:[]),...(meta.features?['選用功能：'+(meta.features.join('、')||'無')]:[])].join('\n')}
// Only allow predefined, anonymous subjective selections, never arbitrary user text.
const RESULT_FEEDBACK=[['resultBalanceFeedback','陣營平衡',{wolf:'狼人偏強',even:'適中',crew:'船員偏強'}],['resultPaceFeedback','對局節奏',{fast:'偏快',even:'適中',slow:'偏慢'}],['resultMapFeedback','地圖感受',{small:'偏小／擁擠',even:'適中',large:'偏大／空曠'}],['resultNetworkFeedback','操作流暢度',{smooth:'順暢',sometimes:'偶有卡頓',frequent:'頻繁卡頓'}]];
let feedbackRound=null,feedbackBase='';
function resetResultFeedback(){feedbackRound=null;feedbackBase='';for(const [id] of RESULT_FEEDBACK)$(id).value=''}
function appendResultFeedback(text){const picked=RESULT_FEEDBACK.flatMap(([id,label,choices])=>{const value=$(id).value;return Object.hasOwn(choices,value)?[label+'：'+choices[value]]:[]});return picked.length?text+'\n玩家主觀回饋（自願）\n'+picked.join('\n'):text}
function setResultReport(text,roundKey=text){const box=$('resultReportBox'),status=$('resultReportStatus');
 if(feedbackRound!==roundKey){resetResultFeedback();feedbackRound=roundKey;box.hidden=true;status.textContent=''}
 feedbackBase=text;const refresh=()=>{const next=appendResultFeedback(feedbackBase);if(box.value!==next){box.value=next;status.textContent=''}};
 for(const [id] of RESULT_FEEDBACK)$(id).onchange=refresh;refresh();
 $('resultReportCopy').onclick=async()=>{refresh();const current=box.value,key=feedbackRound;const ok=await copyReport(current);if(feedbackRound!==key||box.value!==current||$('resultOverlay').hidden)return;status.textContent=ok?'已複製匿名摘要。':'請長按下方文字手動複製。';box.hidden=ok;if(!ok)box.select?.()}
}
function resultMetrics(roster,progress){const crew=roster.filter(p=>p.role==='crew'),wolves=roster.filter(p=>p.role==='wolf');$('resultMetrics').textContent='船員存活 '+crew.filter(p=>p.alive).length+' / '+crew.length+'　·　狼人存活 '+wolves.filter(p=>p.alive).length+' / '+wolves.length+'　·　任務 '+(progress?.done||0)+' / '+(progress?.total||0)}
function signalBurst(x,y){signalEffects.push({x,y,at:clock});if(signalEffects.length>24)signalEffects.shift()}
function drawSignalEffects(){signalEffects=signalEffects.filter(f=>clock-f.at<1.25);if(motionReduced())return;for(const f of signalEffects){if(!visible(f))continue;const [x,y]=iso(f.x,f.y),t=(clock-f.at)/1.25;ctx.save();ctx.globalAlpha=Math.max(0,1-t);ell(ctx,x,y-22,12+44*t,7+20*t,null,'#ffc9a5',2);ctx.save();ctx.globalAlpha=Math.sin(t*Math.PI)*.65;ell(ctx,x,y-5,14+36*t,5+12*t,null,'#bbaaef',2);for(let j=0;j<4;j++){const a=j*Math.PI/2+t*2,dx=Math.cos(a)*(14+28*t),dy=Math.sin(a)*(10+20*t);starPath(ctx,x+dx,y-18-35*t+dy,4+2*(1-t),'#c5e8ff','#e9b6ff')}ctx.restore();ell(ctx,x,y-18,10+62*t,5+28*t,null,'#a8eaff',1.4);if(t<.35){starPath(ctx,x,y-27,18*(1-t), '#fff6d6','#ffbb9d');}for(let i=0;i<(lowQuality()?6:12);i++){const a=i*Math.PI*2/(lowQuality()?6:12),dx=Math.cos(a)*(9+39*t),dy=Math.sin(a)*(9+22*t);ell(ctx,x+dx,y-29+dy,2.7*(1-t)+.5,2.7*(1-t)+.5,'#fce0a8')}ctx.restore()}}
// Share the same camera projection for draw and tap-to-route. The landscape
// base scale fits short phone screens without changing visibility or game rules.
function cameraProjection(){
 const base=landscapeHUD?Math.max(.58,Math.min(.78,sh/500)):(sw<740?.78:1.02);
 return {scale:base*zoom,x:sw/2,y:sh/2+(landscapeHUD?8:26)};
}
function worldPointAt(clientX,clientY,rect){
 const view=cameraProjection();
 return {x:(clientX-rect.left-view.x)/view.scale+camera.x,y:(clientY-rect.top-view.y)/view.scale+camera.y};
}
let staticDepthItems=null;
function render(){globalThis.RemakeDamage?.advancePreview();ctx.setTransform(dpr,0,0,dpr,0,0);backdrop();const view=cameraProjection(),scale=view.scale;const bounds={left:camera.x-view.x/scale,top:camera.y-view.y/scale,w:sw/scale,h:sh/scale};ctx.save();ctx.translate(view.x,view.y);ctx.scale(scale,scale);ctx.translate(-camera.x,-camera.y);globalThis.RemakeImmersion?.exterior(ctx,bounds);cachedFloor(bounds);
 const damage=globalThis.RemakeDamage?.state(),publicState=globalThis.RemakeDamage?.context();globalThis.RemakeJourney?.observe(publicState,clock,globalThis.SpaceNet?.visualAvailable?.()??(!globalThis.SpaceNet?.active()||!globalThis.SpaceNet?.blocked?.()));globalThis.RemakeFX?.beginFrame(publicState);if(damage)RemakeDamage.roomHalos(ctx,bounds,damage);const cinema=damage&&globalThis.RemakeCinema?.update(damage,publicState);if(cinema)RemakeCinema.environment(ctx,bounds,cinema);globalThis.RemakeFX?.ambientFloor(ctx,bounds,damage);globalThis.RemakePolish?.deck(ctx,bounds,damage);
 const [lx,ly]=iso(player.x,player.y);if(!lowQuality()){const glow=ctx.createRadialGradient(lx,ly-12,12,lx,ly-12,190);const cabin=tile(player.x,player.y);glow.addColorStop(0,(cabin?.c||'#a2e8e8')+'25');glow.addColorStop(.56,'#a2e8e80b');glow.addColorStop(1,'#a2e8e800');ctx.fillStyle=glow;ctx.fillRect(lx-190,ly-202,380,380)}drawFog(bounds);globalThis.RemakePolish?.route(ctx,autoRoute);const net=globalThis.SpaceNet,online=net?.active();if(!online||net.canHatch())hatches.filter(h=>inBounds(h.x,h.y,bounds)&&visible(h)).forEach(hatchDraw);if(!online||net.canTask())assignedTasks().filter(t=>inBounds(t.x,t.y,bounds)&&visible(t)).forEach(marker);if(online&&net.terminalAvailable()&&visible(SPAWN)){const [tx,ty]=iso(SPAWN.x,SPAWN.y);ell(ctx,tx,ty,23,11,'#91a7ff30','#a9bdff',1.5);ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#d9e2ff';ctx.fillText('◈ 會議',tx,ty-14)}if(online&&net.monitorAvailable()&&visible(MONITOR_TERMINAL)){const [tx,ty]=iso(MONITOR_TERMINAL.x,MONITOR_TERMINAL.y);ell(ctx,tx,ty,23,11,'#73d6ef30','#a6f2ff',1.5);ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#abedff';ctx.fillText('◎ 監視',tx,ty-14)}if(online)net.repairNodes().filter(t=>inBounds(t.x,t.y,bounds)&&visible(t)).forEach(emergencyMarker);if(online)activeGhostNodes().filter(n=>inBounds(n.x,n.y,bounds)&&visible(n)).forEach(ghostMarker);if(online)net.bodies().filter(b=>inBounds(b.x,b.y,bounds)&&visible(b)).forEach(bodyDraw);const target=online?net.killTarget():null;if(target){const [tx,ty]=iso(target.x,target.y);ell(ctx,tx,ty,31,15,'#ff536329','#ff7e90',2)}
 if(!staticDepthItems)staticDepthItems=props.map(p=>({p,z:p.x+p.y,kind:'prop'})).sort((a,b)=>a.z-b.z);const fixed=staticDepthItems.filter(i=>inBounds(i.p.x,i.p.y,bounds,125)),actors=(globalThis.SpaceNet?.active()?globalThis.SpaceNet.remotes():npcs).filter(p=>inBounds(p.x,p.y,bounds,125)&&visible(p)).map(p=>({p,z:p.x+p.y,kind:'npc'}));actors.push({p:player,z:player.x+player.y,kind:'player'});actors.sort((a,b)=>a.z-b.z);const items=globalThis.RemakeJourney?.mergeDepth(fixed,actors)??fixed.concat(actors).sort((a,b)=>a.z-b.z);
 for(const item of items){if(item.kind==='prop'){ctx.save();const seen=visible(item.p,item.p);const fault=damage?.damaged.get(item.p);ctx.globalAlpha=(seen?1:.32)*(damage?.blackout&&fault?.kind!=="blackout" ? .78 : 1);cachedPropDraw(item.p,!!fault);if(seen){if(fault){RemakeDamage.effect(ctx,item.p,fault,damage);if(cinema)RemakeCinema.equipment(ctx,item.p,fault,cinema);globalThis.RemakeFX?.equipment(ctx,item.p,fault,cinema)}else{propMotion(item.p);if(!damage?.blackout)globalThis.RemakeImmersion?.machine(ctx,item.p)}globalThis.RemakeTasks?.device(ctx,item.p,fault,damage)};ctx.restore()}else playerDraw(item.p,item.kind==='player',damage)}if(cinema)RemakeCinema.restoration(ctx,bounds,cinema);globalThis.RemakeFX?.world(ctx,bounds);drawSignalEffects();ctx.restore();
 if(clock-lastMap>(lowQuality()?.28:.15)){lastMap=clock;if(!prefs.radarCollapsed)drawMap(mini.getContext('2d'),mini.width,mini.height,false);const big=$('bigmap');if(big)drawMap(big.getContext('2d'),big.width,big.height)}$('cancelRoute').hidden=!autoRoute.length||paused||!(globalThis.SpaceNet?.canMove()??true);const cabin=tile(player.x,player.y)||corridor,room=cabin.name;if(room!==lastRoom){lastRoom=room;$('location').textContent=room;$('location').style.color=cabin.c;$('roomLabel').textContent=room;$('roomLabel').style.color=cabin.c;$('roomLabel').style.borderColor=cabin.c+'80';}if(damage)RemakeDamage.updateUI(damage);ghostHUD();const n=nearest();if(n!==near){near=n;$('interact').disabled=!near;$('interact').classList.toggle('ready',!!near);$('hint').textContent=near?'按 E 開始：'+near.name:'WASD / 方向鍵 移動　·　E 互動';$('interact').setAttribute('aria-label',near?'互動：'+near.name:'互動');$('interact').title=near?near.name:'互動';$('actionLabel').textContent=near?.type==='hatch'?'通道':near?.type==='body'?'通報':near?.type==='repair'?'維修':near?.type==='meeting'?'會議':near?.type==='monitor'?'監視':'互動'}globalThis.RemakeImmersion?.tickTask();globalThis.RemakeTasks?.paint();globalThis.RemakePresentation?.tick()}
function frame(now){if(document.hidden){last=now;requestAnimationFrame(frame);return}musicUpdate();let dt=Math.max(0,Math.min(.08,(now-last)/1000||0));last=now;clock+=dt;if(!paused&&(!globalThis.SpaceNet||globalThis.SpaceNet.canMove())){const net=globalThis.SpaceNet,trace=net?.active()?net.capture:null,speed=net?.moveSpeed?.()??WALK_SPEED;let dx=(pressed.has('d')||pressed.has('arrowright')?1:0)-(pressed.has('a')||pressed.has('arrowleft')?1:0)+joy.x;let dy=(pressed.has('s')||pressed.has('arrowdown')?1:0)-(pressed.has('w')||pressed.has('arrowup')?1:0)+joy.y;let mag=Math.hypot(dx,dy);player.moving=false;if(mag>.05){autoRoute=[];if(dx)player.face=dx>0?1:-1;dx/=Math.max(1,mag);dy/=Math.max(1,mag);let a=dx+dy,b=dy-dx,sim=Math.hypot(a,b);player.moving=move(player,a/sim*dt*speed*Math.min(1,mag),b/sim*dt*speed*Math.min(1,mag),trace)}else if(autoRoute.length){const step=SWNavigation.follow(player,autoRoute,dt*speed,trace);player.moving=step.moving;if(step.blocked){autoRoute=[];toast('路線已中斷，請重新導航')}}if(!net?.active())npcUpdate(dt);}else player.moving=false;globalThis.SpaceNet?.interpolate(dt);framePacer.tick(now,prefs.quality);const [x,y]=iso(player.x,player.y);const f=1-Math.exp(-dt*10);camera.x+=(x-camera.x)*f;camera.y+=(y-25-camera.y)*f;if(framePacer.shouldDraw(now,lastRender,prefs.quality)){lastRender=now;const start=perfNow();render();const cost=perfNow()-start;framePacer.observe(cost,prefs.quality);noteDraw(now,cost)}requestAnimationFrame(frame)}
function setActorPose(pose,duration,face=null){player.pose=pose;player.poseAt=clock;player.poseUntil=clock+duration;player.poseFace=face}
function flashImpact(kind,target=null){if(kind==='kill'||kind==='win'||kind==='lose'||kind==='lost'){const face=kind==='kill'&&target?((target.x-target.y)>=(player.x-player.y)?1:-1):null;setActorPose(kind==='kill'?'strike':kind==='win'?'triumph':kind==='lose'?'defeat':'ghost',kind==='kill'?.85:kind==='lost'?.8:1.2,face)}const el=$('impactFlash');el.classList.remove('kill','lost','alarm','alarm-blackout','alarm-oxygen','alarm-reactor','meeting','win','lose');if(motionReduced())return;void el.offsetWidth;el.classList.add(kind);el.onanimationend=()=>el.classList.remove(kind)}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2500)}
function stopJoystick(){
 const id=joy.id;joy.id=null;joy.x=joy.y=0;$('stick').style.transform='';
 if(id!==null)try{const j=$('joy');if(!j.hasPointerCapture||j.hasPointerCapture(id))j.releasePointerCapture?.(id)}catch{}
}
function cancelPlayerInput(){worldTap=null;pressed.clear();autoRoute=[];stopJoystick();player.moving=false}
function tapStart(e){return e.isPrimary!==false&&(e.button===undefined||e.button===0)&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)?{id:e.pointerId,x:e.clientX,y:e.clientY}:null}
function tapMove(t,e){return t&&t.id===e.pointerId&&Math.hypot(e.clientX-t.x,e.clientY-t.y)>12?null:t}
function tapRelease(t,e){return !!t&&t.id===e.pointerId&&e.isPrimary!==false&&(e.button===undefined||e.button===0)&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<=12}
function show(title,html){globalThis.RemakeTasks?.end();globalThis.RemakeImmersion?.end();modalVersion++;paused=true;cancelPlayerInput();$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').hidden=false}
function showTask(t,html,total){show(t.name,(globalThis.RemakeImmersion?.markup(t)||'')+html);globalThis.RemakeImmersion?.begin(t,total)}
function closeModal(){globalThis.RemakeTasks?.end();globalThis.RemakeImmersion?.end();modalVersion++;player.activity=null;$('modal').classList.remove('customWardrobe');globalThis.SpaceNet?.modalClosed?.();$('modal').hidden=true;document.querySelector('.dialog').classList.remove('wide');paused=false;$('modalBody').innerHTML='';cancelPlayerInput()}
function complete(t){if(globalThis.RemakeDamage?.state().preview||t.done)return false;if(globalThis.SpaceNet?.active()){return globalThis.SpaceNet.finishTask(t);}t.done=true;globalThis.RemakeFX?.confirmed(t);cue('task');updateHUD();closeModal();near=null;$('hint').textContent='WASD / 方向鍵 移動　·　E 互動';const all=assignedTasks().every(t=>t.done);toast(all?'所有任務完成！星際探索號準備起航。':'任務完成：'+t.name);$('interact').disabled=true;$('interact').classList.remove('ready');return true}
function interact(){if(paused||globalThis.SpaceNet?.blocked())return;if(globalThis.RemakeDamage?.state().preview){toast('場景預覽僅展示效果，請退出預覽後執行任務');return;}const t=nearest();if(!t){toast('靠近可互動的目標');return}beep();if(t.type==='ghost'){globalThis.SpaceNet?.collectGhost(t);return}if(t.type==='body'){globalThis.SpaceNet?.report(t);return}if(t.type==='repair'){globalThis.SpaceNet?.openRepair(t);return}if(t.type==='meeting'){globalThis.SpaceNet?.callMeeting();return}if(t.type==='monitor'){globalThis.SpaceNet?.openMonitor();return}if(t.type==='hatch'){show('維修通道 '+t.id,'<p>目的地：'+t.dest.room+'</p><p>'+(globalThis.SpaceNet?.active()?'狼人專用：快速穿越艙室。':'單人模式可自由測試維修通道。')+'</p><button class="choice" id="travelHatch">進入通道</button>');$('travelHatch').onclick=()=>{if(globalThis.SpaceNet?.active()){globalThis.SpaceNet.useHatch(t);return;}player.x=t.dest.x;player.y=t.dest.y;const [x,y]=iso(player.x,player.y);camera={x,y:y-25};visibilityPoly=[];near=null;closeModal();toast('已抵達 '+t.dest.room);beep(670)};return}openTaskPuzzle(t)}
function openTaskPuzzle(t){return globalThis.RemakeTasks?.openTask(t)}
function showMap(){show('星際探索號 · 18 艙室','<canvas class="bigmap" id="bigmap" width="960" height="620"></canvas><p class="mapLegend"><span style="color:#a6ffe4">●</span> 你的位置　<span style="color:#ffcf6a">●</span> 我的任務　<span style="color:#ffac60">◇</span> 待修設備　<span style="color:#81e1cb">◇</span> 正常設備　<span style="color:#9ac5d6">━</span> 連絡廊（所有人）　<span style="color:#ba98f3">●</span> 維修通道（限定身分）　<span style="color:#ff838e">●</span> 緊急維修　'+(globalThis.SpaceNet?.ghostMask?.()!=null?'<span style="color:#b9efff">●</span> 星光　':'')+'·　點選可通行地面設定路線（小地圖顯示綠線）</p><details class="stationDiagnostic"><summary id="stationSummary">設備狀態</summary><p id="stationFaultList"></p></details>');document.querySelector('.dialog').classList.add('wide');const map=$('bigmap');drawMap(map.getContext('2d'),map.width,map.height);let mapTap=null;map.onpointerdown=e=>{mapTap=tapStart(e)};map.onpointermove=e=>{mapTap=tapMove(mapTap,e)};map.onpointercancel=map.onpointerleave=e=>{if(mapTap?.id===e.pointerId)mapTap=null};map.onpointerup=e=>{const matched=tapRelease(mapTap,e);if(mapTap?.id===e.pointerId)mapTap=null;if(!matched||globalThis.SpaceNet?.blocked())return;const r=map.getBoundingClientRect(),cw=map.width,ch=map.height,size=Math.min((cw-20)/W,(ch-18)/H),aspect=cw/ch,displayW=Math.min(r.width,r.height*aspect),displayH=displayW/aspect,px=(e.clientX-r.left-(r.width-displayW)/2)*cw/displayW,py=(e.clientY-r.top-(r.height-displayH)/2)*ch/displayH,x=(px-(cw-W*size)/2)/size,y=(py-(ch-H*size)/2)/size;if(isFree(x,y)){closeModal();setRoute(x,y)}}}
function toggleVision(){if(globalThis.SpaceNet?.active()){toast('連線中固定使用船員視野');return;}visionEnabled=!visionEnabled;visibilityPoly=[];$('visionToggle').textContent=visionEnabled?'◉ 船員視野':'◎ 全圖測試';$('visionToggle').setAttribute('aria-pressed',String(visionEnabled));toast(visionEnabled?'已啟用視野遮蔽':'全圖測試：顯示所有船員');}
function drawPortrait(){const p=portrait.getContext('2d');p.clearRect(0,0,84,84);ell(p,42,42,39,39,'#234960','#7bc7d35a',1);astronaut(p,42,77,player.color,0,false,1,.71,player.outfit,player.look)}
function outfitPreview(canvas,color,outfit,look=DEFAULT_LOOK){const g=canvas.getContext('2d');g.clearRect(0,0,104,112);ell(g,52,56,48,48,'#183a51','#42788b');astronaut(g,52,100,color,0,false,1,.98,outfit,look)}
function wardrobe(){
 if(globalThis.SpaceNet?.active()){toast(globalThis.SpaceAI?.active()?'請在練習開始前建立角色':'請在多人等待室編輯角色');return}
 openCustomWardrobe({color:player.color,outfit:player.outfit,look:player.look});
}
function openCustomWardrobe(initial,onApply=null){
 let look=validLook(initial.look),outfit=validOutfit(initial.outfit),color=initial.color||colors[0],working=false;
 show('自創太空人','<div class="customBuilder"><div class="customPreview"><canvas id="customAvatar" width="244" height="270" aria-label="即時角色預覽"></canvas><p>外觀不影響能力或秘密身分</p><button id="customRandom" class="netSecondary">隨機外觀</button></div><div class="customFields">'+LOOK_FIELDS.map(([label,opts],i)=>'<label>'+label+'<select id="look-'+i+'">'+opts.map((v,j)=>'<option value="'+j+'">'+v+'</option>').join('')+'</select></label>').join('')+'<label>頭盔配件<select id="customOutfit">'+Object.entries(OUTFITS).map(([k,v])=>'<option value="'+k+'">'+v.name+'</option>').join('')+'</select></label>'+(onApply?'<p class="customNote">多人辨識色由房間分配，髮型與其他外觀可自由設定。</p>':'<label class="customNote">太空服顏色<select id="customColor">'+colors.map((v,i)=>'<option value="'+v+'">'+['青綠','珊瑚粉','金黃','薄荷綠','紫色','夕橙','銀白','海藍'][i]+'</option>').join('')+'</select></label>')+'</div></div><button id="customSave" class="netPrimary">保存角色</button><p id="customStatus" role="status"></p>');
 $('modal').classList.add('customWardrobe');
 const refresh=()=>{LOOK_FIELDS.forEach((_,i)=>$('look-'+i).value=look[i]);$('customOutfit').value=outfit;if($('customColor'))$('customColor').value=color;const g=$('customAvatar').getContext('2d');g.clearRect(0,0,244,270);const gr=g.createRadialGradient(122,130,10,122,130,120);gr.addColorStop(0,'#315b6e');gr.addColorStop(1,'#0f1b2b');g.fillStyle=gr;g.fillRect(0,0,244,270);ell(g,122,235,73,23,'#172b40','#5eb1bb',1.5);ell(g,122,235,60,17,null,'#a7dfde',1);astronaut(g,122,224,color,.6,false,1,2.0,outfit,look)};
 LOOK_FIELDS.forEach((_,i)=>$('look-'+i).onchange=()=>{look=validLook(look.slice(0,i)+$('look-'+i).value+look.slice(i+1));refresh()});
 $('customOutfit').onchange=()=>{outfit=validOutfit($('customOutfit').value);refresh()};
 if($('customColor'))$('customColor').onchange=()=>{color=$('customColor').value;refresh()};
 $('customRandom').onclick=()=>{look=LOOK_FIELDS.map(([,opts])=>Math.floor(Math.random()*opts.length)).join('');refresh()};
 $('customSave').onclick=async()=>{if(working)return;working=true;$('customSave').disabled=true;$('customStatus').textContent='儲存中…';
  const changes={look,outfit,...(!onApply?{color}:{})};
  if(onApply){try{if(!await onApply(changes)){if($('customStatus')){$('customStatus').textContent='無法套用，請確認房間仍在等待中。';$('customSave').disabled=false;}working=false;return}}catch{if($('customStatus')){$('customStatus').textContent='連線失敗，請重試。';$('customSave').disabled=false;}working=false;return}}
  savePreferences(changes);if(!onApply){Object.assign(player,changes);drawPortrait()}if($('customStatus'))closeModal();toast('角色外觀已保存');
 };refresh()
}
function reset(){if(globalThis.SpaceAI?.active()){globalThis.SpaceAI.leave();return}if(globalThis.SpaceNet?.active()){toast('連線中請由房主返回等待室');return;}globalThis.RemakeDamage?.clearPreview();globalThis.RemakePresentation?.resetMotion();player.pose='idle';player.poseUntil=0;player.poseFace=null;autoRoute=[];player.x=SPAWN.x;player.y=SPAWN.y;visibilityPoly=[];resetSoloTasks();near=null;$('interact').disabled=true;$('interact').classList.remove('ready');$('actionLabel').textContent='互動';$('hint').textContent='WASD / 方向鍵 移動　·　E 互動';const [x,y]=iso(player.x,player.y);camera={x,y:y-25};updateHUD();closeModal();toast('已重新開始探索')}
function touchLandscape(w=sw,h=sh){
 if(w<=h||h>500)return false;
 const touch=globalThis.matchMedia?.('(pointer:coarse), (any-pointer:coarse), (hover:none)')?.matches||Number(globalThis.navigator?.maxTouchPoints)>0;
 // Screen orientation prevents the small visual viewport created by a narrow
 // portrait phone's soft keyboard from masquerading as physical landscape.
 const orientation=globalThis.screen?.orientation?.type;
 const physicallyPortrait=typeof orientation==='string'&&orientation.startsWith('portrait')&&Math.abs(Number(globalThis.orientation)||0)!==90;
 return !!touch&&!physicallyPortrait;
}
function compactHUD(){
 const wide=touchLandscape(sw,sh);
 if(wide!==landscapeHUD){landscapeHUD=wide;lastRender=-Infinity}
 const mobile=globalThis.matchMedia?.('(max-width:740px), (max-height:500px)')?.matches??(sw<=740||sh<=500);
 const collapsed=mobile&&prefs.compactHUD,button=$('hudToggle');
 $('game').classList.toggle('landscapeHUD',wide);
 $('game').classList.toggle('compactHUD',collapsed);
 button.textContent=collapsed?'展開任務':'收合任務';
 button.setAttribute('aria-expanded',String(!collapsed));
}
// Only the local minimap UI is collapsed; the room location and full map
// remain accessible, and the network-owned monitor/vision buttons keep state.
function applyRadarPreference(){
 const collapsed=prefs.radarCollapsed===true,button=$('radarCollapse');
 $('radarDetails').hidden=collapsed;
 $('radarPanel').classList.toggle('radarCollapsed',collapsed);
 button.textContent=collapsed?'⌄':'⌃';
 button.setAttribute('aria-expanded',String(!collapsed));
 button.setAttribute('aria-label',collapsed?'展開小地圖':'收合小地圖');
 button.title=collapsed?'展開小地圖':'收合小地圖';
 if(!collapsed)lastMap=-Infinity;
}
function showGuide(){show('遊戲指南 · '+RELEASE_VERSION,'<div class="releaseGuide"><section><h3>如何開始</h3><p><strong>自由探索：</strong>熟悉 18 個艙室與任務設備，淺藍連絡廊所有身分均能通行。AI 具有不同任務偏好，狼人會在暗殺後撤離，船員依目擊與公開線索投票。依人數調整模式／房主建議節奏提供滿 15 人的 4 狼選項，開場 30 秒才能暗殺；經典自動分配維持 1–3 狼。<br><strong>單人 AI：</strong>選擇 4–15 人、難度與陣營，獨立練習完整對局。<br><strong>多人：</strong>同一網站建立房間、分享六碼房號、全員準備，再由房主開始；建議 4–15 人。私人站需先有存取權。</p></section><section><h3>第一局建議</h3><p>先用自由探索熟悉任務，再開 8 人簡單 AI 船員局，學習看地圖、修復與投票。地圖黃點就是待完成任務。</p></section><section><h3>移動與操作</h3><p>電腦：WASD／方向鍵移動，E 互動，Q 暗殺，M 地圖，T 快捷訊號，Shift 衝刺（啟用時）。手機：左下搖桿輕推可慢走、推到底全速；右側操作鍵。點擊地面、地圖或任務可自動尋路。</p></section><section><h3>船員 · 完成任務、找出狼人</h3><p>完成全艦一般任務或淘汰所有狼人即可獲勝。發現失訊船員可通報；無危機時可到中央大廳召集會議。遇到氧氣／反應爐警報時及時修復。</p></section><section><h3>狼人 · 偽裝與干擾</h3><p>可假裝做任務、使用維修通道、暗殺或發動破壞。將存活船員減至與狼人相等或更少（2 人練習例外），或讓致命危機逾時，即可獲勝。</p></section><section><h3>會議與幽靈</h3><p>討論後秘密投票；唯一最高票候選人淘汰，平票或棄權最高則不淘汰。身分於結算揭露。幽靈船員仍可完成一般任務，星光碎片不影響勝負。多人重新整理可恢復房間；單人 AI 重新整理則結束當局。</p></section></div>'+(!globalThis.SpaceNet?.active()?'<button class="netPrimary" id="guidePractice">帶我前往最近的任務練習</button>':'')+'<button class="choice" id="guideBack">返回設定</button>');$('guideBack').onclick=settings;if(!globalThis.SpaceNet?.active())$('guidePractice').onclick=()=>{if(globalThis.SpaceNet?.active())return;closeModal();const t=assignedTasks().filter(t=>!t.done).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];if(t)setRoute(t.x,t.y);else toast('探索任務已全部完成')}}
function settings(){show('遊戲設定','<div class="settingsGroup"><label class="soundSetting"><span>遊戲音效</span><button id="soundToggle" class="netSecondary" aria-pressed="'+prefs.sound+'">'+(prefs.sound?'開啟':'關閉')+'</button></label><label>音效音量 <strong id="sfxValue">'+prefs.sfxVolume+'%</strong><input id="sfxVolume" type="range" min="0" max="100" value="'+prefs.sfxVolume+'"></label><label class="soundSetting"><span>原創太空音樂</span><button id="musicToggle" class="netSecondary" aria-pressed="'+prefs.music+'">'+(prefs.music?'開啟':'關閉')+'</button></label><label class="soundSetting"><span>艙室環境音</span><button id="ambientToggle" class="netSecondary" aria-pressed="'+prefs.ambientSound+'">'+(prefs.ambientSound?'開啟':'關閉')+'</button></label><label>環境音音量 <strong id="ambientValue">'+prefs.ambientVolume+'%</strong><input id="ambientVolume" type="range" min="0" max="100" value="'+prefs.ambientVolume+'"></label><label>音樂音量 <strong id="musicValue">'+prefs.musicVolume+'%</strong><input id="musicVolume" type="range" min="0" max="100" value="'+prefs.musicVolume+'"></label></div><div class="settingsGroup"><label>畫質<select id="quality"><option value="auto">自動（最高 60 FPS）</option><option value="high">高畫質（最高 60 FPS）</option><option value="low">省電（30 FPS）</option></select></label><label>特效品質<select id="fxQuality"><option value="auto">自動調節（建議）</option><option value="high">細緻演出</option><option value="low">精簡省電</option></select></label><label class="soundSetting"><span>減少動態效果</span><button id="motionToggle" class="netSecondary" aria-pressed="'+prefs.reducedMotion+'">'+(prefs.reducedMotion?'開啟':'關閉')+'</button></label><button class="choice" id="reset">重新開始</button><button class="choice" id="dress">自創太空人</button><button class="choice" id="remakeMenu">返回 REMAKE 主選單</button>'+(!globalThis.SpaceNet?.active()?'<button class="choice" id="damagePreview">故障場景預覽</button><button class="choice" id="roomTour">艙室巡覽</button><button class="choice" id="presentationDemo">人物與對局演出預覽</button>':'')+'<button class="choice" id="history">個人戰績</button><button class="choice" id="guide">遊戲指南</button><button class="choice" id="playtestReport">封測回報</button>'+(globalThis.location?.pathname?.startsWith('/space-wolves/')?'<button class="choice" id="backToParty">返回 PARTY WORLD</button>':'')+'</div><p>電腦：WASD 或方向鍵移動，E 互動，Q 暗殺，M 地圖。手機：左下搖桿、右下互動按鍵。也可點擊地面、地圖或任務自動尋路。</p>');$('soundToggle').onclick=()=>{savePreferences({sound:!prefs.sound});$('soundToggle').textContent=prefs.sound?'開啟':'關閉';$('soundToggle').setAttribute('aria-pressed',String(prefs.sound));audioVolumes();globalThis.RemakeFX?.audioTick();beep()};$('ambientToggle').onclick=()=>{savePreferences({ambientSound:!prefs.ambientSound});$('ambientToggle').textContent=prefs.ambientSound?'開啟':'關閉';$('ambientToggle').setAttribute('aria-pressed',String(prefs.ambientSound));globalThis.RemakeFX?.audioTick()};$('ambientVolume').oninput=()=>{savePreferences({ambientVolume:pct(Number($('ambientVolume').value),35)});$('ambientValue').textContent=prefs.ambientVolume+'%';globalThis.RemakeFX?.audioTick()};$('fxQuality').value=prefs.fxQuality;$('fxQuality').onchange=()=>{if(['auto','high','low'].includes($('fxQuality').value))savePreferences({fxQuality:$('fxQuality').value})};$('musicToggle').onclick=()=>{savePreferences({music:!prefs.music});$('musicToggle').textContent=prefs.music?'開啟':'關閉';$('musicToggle').setAttribute('aria-pressed',String(prefs.music));audioVolumes();if(!prefs.music)stopMusic();else unlockAudio()};for(const [id,key,label] of [['sfxVolume','sfxVolume','sfxValue'],['musicVolume','musicVolume','musicValue']])$(id).oninput=()=>{savePreferences({[key]:pct(Number($(id).value),20)});$(label).textContent=prefs[key]+'%';audioVolumes();if(key==='musicVolume'&&prefs[key]===0)stopMusic()};$('quality').value=prefs.quality;$('quality').onchange=()=>{if(['auto','high','low'].includes($('quality').value)){savePreferences({quality:$('quality').value});floorCache=null;cacheBounds=null;resize()}};$('motionToggle').onclick=()=>{savePreferences({reducedMotion:!prefs.reducedMotion});$('motionToggle').textContent=prefs.reducedMotion?'開啟':'關閉';$('motionToggle').setAttribute('aria-pressed',String(prefs.reducedMotion));motionPreference()};$('reset').onclick=reset;$('dress').onclick=wardrobe;$('remakeMenu').onclick=()=>{if(globalThis.SpaceNet?.active()){toast('請先離開目前對局或房間');return}closeModal();globalThis.RemakeMenu?.open()};if($('damagePreview'))$('damagePreview').onclick=()=>globalThis.RemakeDamage?.openPreview();if($('roomTour'))$('roomTour').onclick=()=>globalThis.RemakeImmersion?.openTour();if($('presentationDemo'))$('presentationDemo').onclick=()=>globalThis.RemakePresentation?.openPreview();$('history').onclick=showHistory;$('guide').onclick=showGuide;$('playtestReport').onclick=showPlaytestReport;if(globalThis.location?.pathname?.startsWith('/space-wolves/'))$('backToParty').onclick=()=>{if(!globalThis.SpaceNet?.active?.()||confirm('返回大廳會暫停本局同步，建議先離開房間。仍要返回？'))globalThis.location.assign('/')}}
motionPreference();motionQuery?.addEventListener?.('change',motionPreference);
$('hudToggle').onclick=()=>{savePreferences({compactHUD:!prefs.compactHUD});compactHUD();$('missionPanel').scrollTop=0};
$('radarCollapse').onclick=()=>{savePreferences({radarCollapsed:!prefs.radarCollapsed});applyRadarPreference();$('radarPanel').scrollTop=0};
applyRadarPreference();
// Prevent browser page zoom during live exploration, voting/discussion and
// round results. A pinch in a meeting otherwise survives when play resumes.
// Preserve one-finger scrolling, chat typing and explicit game-camera zoom.
function installPlayfieldTouchGuard(){
 const controls=['world','joy','interact','killButton','boostButton','zoomIn','zoomOut'];
 const overlays=['meetingOverlay','resultOverlay'];
 const live=()=>['modal','netPanel','roleOverlay',...overlays].every(id=>$(id).hidden);
 const inMeetingOrResult=()=>overlays.some(id=>!$(id).hidden);
 const zoomLocked=()=>live()||inMeetingOrResult();
 function cancelGesture(e){if(zoomLocked()&&e.cancelable)e.preventDefault()}
 for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,cancelGesture,{capture:true,passive:false});
 // Fallback for touch browsers which don't fully honor touch-action on nested
 // scrolling panels. Only multi-touch is canceled; single taps/swipes pass.
 function cancelOverlayPinch(e){
  if(inMeetingOrResult()&&e.touches?.length>1&&e.cancelable)e.preventDefault();
 }
 for(const type of ['touchstart','touchmove'])document.addEventListener(type,cancelOverlayPinch,{capture:true,passive:false});
 for(const id of controls)$(id).addEventListener('dblclick',e=>{if(live()&&e.cancelable)e.preventDefault()});
 for(const id of overlays)$(id).addEventListener('dblclick',e=>{
  if(!$(id).hidden&&e.cancelable&&!e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))e.preventDefault();
 });
 // Legacy Safari double-tap fallback. Do not cancel the first tap, mouse/keyboard
 // input, or the synthetic click generated by an ordinary single touch.
 let lastKillTap=-Infinity;
 $('killButton').addEventListener('touchend',e=>{
  if(!live()){lastKillTap=-Infinity;return}
  const now=performance.now(),repeat=now-lastKillTap<350;lastKillTap=now;
  if(repeat&&e.cancelable)e.preventDefault();
 },{passive:false});
}
installPlayfieldTouchGuard();
window.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229||typeof e.key!=='string')return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','q','m','t','shift','escape'].includes(k)&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){e.preventDefault();if(k==='escape'){closeModal();return}if(paused||globalThis.SpaceNet?.blocked())return;if(k==='e'&&!e.repeat)interact();else if(k==='q'&&!e.repeat)globalThis.SpaceNet?.kill();else if(k==='t'&&!e.repeat)globalThis.SpaceNet?.openSignals?.();else if(k==='shift'&&!e.repeat)globalThis.SpaceNet?.boost?.();else if(k==='m'&&!e.repeat)showMap();else pressed.add(k)}});
$('boostButton').onclick=()=>globalThis.SpaceNet?.boost?.();$('quickSignalButton').onclick=()=>globalThis.SpaceNet?.openSignals?.();
window.addEventListener('keyup',e=>{if(typeof e.key==='string')pressed.delete(e.key.toLowerCase())});window.addEventListener('blur',cancelPlayerInput);
const joystick=$('joy');function joymove(e){if(joy.id!==e.pointerId)return;if(e.pointerType==='mouse'&&e.buttons===0){stopJoystick();return}if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,limit=r.width*.31,dist=Math.hypot(dx,dy),strength=limit>0?Math.max(0,Math.min(1,(dist/limit-.12)/.88)):0;joy.x=dist?dx/dist*strength:0;joy.y=dist?dy/dist*strength:0;$('stick').style.transform='translate('+joy.x*limit+'px,'+joy.y*limit+'px)'}
joystick.onpointerdown=e=>{e.preventDefault();if(paused||globalThis.SpaceNet?.blocked()||joy.id!==null||(e.pointerType==='mouse'&&e.button!==0&&e.button!==undefined))return;worldTap=null;joy.id=e.pointerId;try{joystick.setPointerCapture?.(e.pointerId)}catch{}joymove(e)};
joystick.onpointermove=joymove;
function joyend(e){if(e.pointerId===joy.id)stopJoystick()}
joystick.onpointerup=joyend;joystick.onpointercancel=joyend;joystick.onlostpointercapture=joyend;
// The global fallback also stops movement when pointer capture is not available.
window.addEventListener('pointermove',joymove);
function globalPointerEnd(e){joyend(e);if(worldTap?.id===e.pointerId)worldTap=null}
window.addEventListener('pointerup',globalPointerEnd);window.addEventListener('pointercancel',globalPointerEnd);
$('interact').onclick=interact;$('visionToggle').onclick=toggleVision;$('overview').onclick=showMap;$('mapToggle').onclick=showMap;$('close').onclick=closeModal;$('settings').onclick=settings;$('wardrobe').onclick=wardrobe;$('zoomIn').onclick=()=>zoom=Math.min(1.4,zoom+.15);$('zoomOut').onclick=()=>zoom=Math.max(.45,zoom-.15);$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen?.();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>toast('此裝置不支援全螢幕'));else toast('此裝置不支援全螢幕')};canvas.onpointerdown=e=>{if(joy.id!==null||paused||globalThis.SpaceNet?.blocked())return;worldTap=tapStart(e)};
canvas.onpointermove=e=>{worldTap=tapMove(worldTap,e)};
canvas.onpointercancel=canvas.onpointerleave=e=>{if(worldTap?.id===e.pointerId)worldTap=null};
canvas.onpointerup=e=>{const matched=tapRelease(worldTap,e);if(worldTap?.id===e.pointerId)worldTap=null;if(!matched||joy.id!==null||paused||globalThis.SpaceNet?.blocked())return;const r=canvas.getBoundingClientRect(),p=worldPointAt(e.clientX,e.clientY,r);const x=(p.x/TW+p.y/TH)/2,y=(p.y/TH-p.x/TW)/2;if(tile(x,y)&&isFree(x,y))setRoute(x,y)};
window.addEventListener('pointerdown',unlockAudio,{passive:true});window.addEventListener('keydown',unlockAudio);document.addEventListener?.('visibilitychange',()=>{audioVolumes();if(document.hidden){stopMusic();globalThis.RemakeFX?.stopHum();cancelPlayerInput()}else{musicNext=0;last=perfNow();lastRender=-Infinity;resetPerf()}});
function fitGameViewport(){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(w<=0||h<=0)return;
 const low=prefs.quality==='low'||prefs.quality==='auto'&&(w<740||h<500),ratio=Math.min(devicePixelRatio||1,low?1.25:2);
 if(w!==sw||h!==sh||ratio!==dpr){cancelPlayerInput();resize()}
 compactHUD()
}
window.onresize=fitGameViewport;
window.addEventListener('orientationchange',()=>{cancelPlayerInput();requestAnimationFrame(fitGameViewport)});
globalThis.screen?.orientation?.addEventListener?.('change',()=>{cancelPlayerInput();requestAnimationFrame(fitGameViewport)});
// Browser bars and safe-area changes can resize the canvas without a classic
// window resize on mobile; re-fit from its actual layout box.
if(typeof ResizeObserver==='function')new ResizeObserver(fitGameViewport).observe(canvas);
window.addEventListener('pagehide',cancelPlayerInput);
resize();compactHUD();drawPortrait();updateHUD();const [x,y]=iso(player.x,player.y);camera={x,y:y-25};requestAnimationFrame(frame);


// Assets may finish after the initial fallback frame. Invalidate caches after actual decode.
globalThis.RemakeArt?.ready.then(()=>{propSprites.clear();floorCache=null;cacheBounds=null;floorRegions.length=0;skyCache=null;drawPortrait();render()});
