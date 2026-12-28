/* PARTY WORLD — 深海尋寶 Final. Original single-route expedition. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DeepSea=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const VERSION='1.0 Final', MAX_SORTIES=3, MAX_WEIGHT=5, ACTIONS=2;
// Room settings affect presentation cadence and bot choices, never the dice or scoring.
const DIFFICULTIES=Object.freeze({
 easy:{label:'簡單（保守型）',minWeight:2,deep:15,margin:4,extra:8},
 normal:{label:'普通（平衡型）',minWeight:3,deep:22,margin:2,extra:6},
 hard:{label:'困難（策略型）',minWeight:3,deep:21,margin:3,extra:6}
});
const PACES=Object.freeze({
 quick:{label:'快速',scale:.55,lockMs:1650,botMs:420},
 normal:{label:'標準',scale:1,lockMs:2850,botMs:700},
 cinematic:{label:'沉浸',scale:1.35,lockMs:3850,botMs:1100}
});
const DEFAULT_SETTINGS=Object.freeze({difficulty:'normal',pace:'normal',turnSeconds:60,fillBots:true});
function normalizeSettings(input={}){
 return {difficulty:typeof input?.difficulty==='string'&&Object.hasOwn(DIFFICULTIES,input.difficulty)?input.difficulty:DEFAULT_SETTINGS.difficulty,
 pace:typeof input?.pace==='string'&&Object.hasOwn(PACES,input.pace)?input.pace:DEFAULT_SETTINGS.pace,
 turnSeconds:[30,60,90].includes(input?.turnSeconds)?input.turnSeconds:DEFAULT_SETTINGS.turnSeconds,
 fillBots:typeof input?.fillBots==='boolean'?input.fillBots:DEFAULT_SETTINGS.fillBots};
}
function validSettings(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return false;
 const clean=normalizeSettings(input);return Object.keys(clean).every(k=>Object.hasOwn(input,k)&&input[k]===clean[k])&&Object.keys(input).length===4;
}
const ZONES=[
 {name:'潛水艇基地',color:'#f9d780',tone:'#765d31',icon:'⚓'},
 {name:'珊瑚淺海',color:'#6ee6bd',tone:'#17634d',icon:'🪸'},
 {name:'沉船遺跡',color:'#77bfff',tone:'#214e83',icon:'⚓'},
 {name:'幽藍峽谷',color:'#c4a2ff',tone:'#583e89',icon:'💎'},
 {name:'失落王國',color:'#ff9873',tone:'#8b453c',icon:'👑'}
];
const NODES=[{id:'B',depth:0,index:0,name:'海龜號'}];
const names=[
 ['貝殼灣','海葵林','海龜礁','光砂坡','珊瑚門','潮流口'],
 ['斷桅船','銀錨區','沉船橋','銅箱礁','船艙口','沉木坡'],
 ['深藍洞','紫晶壁','裂谷橋','幽光泉','黑岩窟','藍晶台'],
 ['月光階','神殿門','遠古王座','寶藏殿','海底鐘樓','秘境祭壇']
];
for(let d=1;d<=4;d++)for(let c=0;c<6;c++)NODES.push({id:d+'-'+c,depth:d,index:NODES.length,name:names[d-1][c]});
const byId=Object.fromEntries(NODES.map(n=>[n.id,n]));
const LAST=NODES.length-1;
const LINKS=NODES.slice(1).map((n,i)=>[NODES[i].id,n.id]);
const adj=Object.fromEntries(NODES.map(n=>[n.id,[]]));LINKS.forEach(([a,b])=>{adj[a].push(b);adj[b].push(a);});
const TREASURE=[
 [],
 [{name:'星紋貝',value:3,weight:1,icon:'🐚'},{name:'翠色珍珠',value:4,weight:1,icon:'🫧'},{name:'珊瑚琥珀',value:5,weight:2,icon:'🪸'}],
 [{name:'航海銀幣',value:5,weight:1,icon:'🪙'},{name:'沉船金杯',value:7,weight:2,icon:'🏆'},{name:'船長羅盤',value:8,weight:2,icon:'🧭'}],
 [{name:'星海晶核',value:9,weight:2,icon:'💎'},{name:'幽藍礦石',value:10,weight:2,icon:'🔷'},{name:'深海寶匣',value:12,weight:3,icon:'🧰'}],
 [{name:'潮汐王冠',value:15,weight:3,icon:'👑'},{name:'遠古星盤',value:14,weight:2,icon:'✨'},{name:'王國祕寶',value:17,weight:3,icon:'💠'}]
];
const COLORS=['#5ee5cf','#ffb872','#a9a3ff','#f68fc9','#65b9ff','#f5d777'];
function random(seed){let s=seed>>>0;return()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296);}
function active(s){return s.players[s.turn];}
function weight(p){return p.cargo.reduce((v,t)=>v+t.weight,0);}
function cargoValue(p){return p.cargo.reduce((v,t)=>v+t.value,0);}

function rollCost(p){return 1+(byId[p.node].depth>=3?1:0)+Math.floor(weight(p)/2);}
function stepsFor(face,w){return Math.max(1,face-(w>=4?2:w>=2?1:0));}
function destination(p,face,direction){const n=byId[p.node].index,sign=direction==='return'?-1:1;return NODES[Math.max(0,Math.min(LAST,n+sign*stepsFor(face,weight(p))))];}
function reserve(p,face=4){let pos=byId[p.node].index,c=0;const w=weight(p);while(pos>0){c+=1+(NODES[pos].depth>=3?1:0)+Math.floor(w/2);pos=Math.max(0,pos-stepsFor(face,w));}return c;}
// Exact probabilities (six equally likely faces), derived only from position/weight.
 // Table is memoized by public weight and oxygen budget and never accesses treasure identities.
const RETURN_TABLE=Array.from({length:MAX_WEIGHT+1},()=>[]);
function returnChanceAt(pos,w,budget){
 if(pos===0)return 1;
 if(budget<=0)return 0;
 const table=RETURN_TABLE[w];
 for(let b=table.length;b<=budget;b++){
  const row=Array(LAST+1).fill(0);row[0]=1;
  for(let n=1;n<=LAST;n++){
   const cost=1+(NODES[n].depth>=3?1:0)+Math.floor(w/2);
   if(b<cost)continue;
   for(let f=1;f<=6;f++)row[n]+=table[b-cost][Math.max(0,n-stepsFor(f,w))]/6;
  }
  table.push(row);
 }
 return Math.max(0,Math.min(1,table[budget][pos]));
}
function returnChance(p,budget){return returnChanceAt(byId[p.node].index,weight(p),Math.max(0,Math.min(oxygenCapacity(6),Math.floor(budget))));}
const MEAN_TABLE=Array.from({length:MAX_WEIGHT+1},(_,w)=>{
 const means=[0];for(let n=1;n<=LAST;n++){const cost=1+(NODES[n].depth>=3?1:0)+Math.floor(w/2);let sum=0;
  for(let f=1;f<=6;f++)sum+=means[Math.max(0,n-stepsFor(f,w))];means[n]=cost+sum/6;
 }return means;
});
function returnMean(p){return MEAN_TABLE[weight(p)][byId[p.node].index];}
function log(s,kind,text,event){s.logs.unshift({kind,text,sortie:s.sortie,seq:++s.seq,...(event?{event}: {})});if(s.logs.length>110)s.logs.length=110;}
// Identity/weight and value are independent draws within each depth. The room server
// supplies cryptographic draws; seeded local practice remains reproducible.
function fill(s,draw){
 const rng=random(s.seed+Math.imul(s.sortie,7919)),pick=draw||((count)=>Math.floor(rng()*count));
 s.loot={};for(const n of NODES){if(n.depth===0)continue;const pool=TREASURE[n.depth],t=pool[pick(pool.length)],value=pool[pick(pool.length)].value;
  s.loot[n.id]={...t,value,node:n.id,depth:n.depth,id:s.sortie+':'+n.id};
 }
}
function hiddenLoot(t){return {id:t.id,node:t.node,depth:t.depth,weight:t.weight};}
function expectedValue(depth){const pool=TREASURE[depth]||[];return pool.length?pool.reduce((sum,t)=>sum+t.value,0)/pool.length:0;}
function resetTurn(s){s.actions=ACTIONS;s.rolled=false;s.collected=false;s.turnSerial++;}
// Fixed for an entire voyage. Two-player baseline remains unchanged.
function oxygenCapacity(total){if(!Number.isInteger(total)||total<2||total>6)throw Error('玩家人數須為 2–6');return 60+(total-2)*26;}
function teamForecast(s){
 const divers=s.players.filter(p=>p.status==='diving'),away=divers.filter(p=>p.node!=='B');
 const mean=away.reduce((sum,p)=>sum+returnMean(p),0),minimum=away.reduce((sum,p)=>sum+reserve(p,6),0);
 return {diving:divers.length,away:away.length,returned:s.players.filter(p=>p.status==='safe').length,mean,minimum,afterReturn:s.oxygen-mean,level:s.oxygen<minimum?'critical':s.oxygen<mean+away.length?'risk':'normal'};
}
function turnQueue(s){
 if(!s||s.phase!=='play')return [];
 return Array.from({length:s.players.length},(_,i)=>s.players[(s.turn+i)%s.players.length]).filter(p=>p.status==='diving').map(p=>p.id);
}
function begin(s,draw){
 s.phase='play';s.oxygenMax=oxygenCapacity(s.players.length);s.oxygen=s.oxygenMax;s.turn=(s.sortie-1)%s.players.length;s.lastRoll=null;resetTurn(s);
 for(const p of s.players){p.node='B';p.cargo=[];p.status='diving';p.direction='out';p.lastGain=0;p.path=['B'];}
 fill(s,draw);log(s,'system','第 '+s.sortie+' 次探索開始 · 共用氧氣 '+s.oxygen+' 格。');
}
function create({humans=1,total=2,names:playerNames=[],seed=Date.now(),settings=DEFAULT_SETTINGS,treasureDraw}={}){
 if(!Number.isInteger(total)||total<2||total>6||!Number.isInteger(humans)||humans<1||humans>total)throw Error('玩家人數須為 2–6，人類玩家至少 1 位');
 const s={version:VERSION,settings:normalizeSettings(settings),seed:Number(seed)>>>0,diceState:(Number(seed)^0x9e3779b9)>>>0,sortie:1,phase:'play',oxygen:0,oxygenMax:0,actions:2,turn:0,turnSerial:0,seq:0,logs:[],history:[],players:[]};
 for(let i=0;i<total;i++)s.players.push({id:i,name:i<humans?(String(playerNames[i]||'探險者 '+(i+1)).trim().slice(0,18)||'探險者 '+(i+1)):'電腦 '+(i-humans+1),bot:i>=humans,color:COLORS[i],score:0,banked:[],node:'B',status:'diving',lastGain:0,cargo:[],direction:'out',path:[]});
 begin(s,treasureDraw);return s;
}
function finish(s,reason){if(s.phase!=='play')return;const lost=[];
 for(const p of s.players)if(p.status==='diving'){if(p.node!=='B'){lost.push({id:p.id,name:p.name,count:p.cargo.length,value:cargoValue(p)});p.status='rescued';}else p.status='safe';p.cargo=[];}
 s.history.push({sortie:s.sortie,reason,oxygenMax:s.oxygenMax,scores:s.players.map(p=>({id:p.id,name:p.name,score:p.score,gain:p.lastGain,status:p.status})),lost,oxygen:s.oxygen});
 log(s,'system',reason==='oxygen'?'共用氧氣用盡！未返回潛艇的探險者緊急撤離，未入庫寶物全部遺失。':'所有探險者安全結束本次探索。',{type:reason==='oxygen'?'rescue':'complete',lost:lost.length});
 s.actions=0;s.phase=s.sortie===MAX_SORTIES?'finished':'summary';
}
function chooseNext(s){if(s.phase!=='play')return;for(let i=1;i<=s.players.length;i++){const next=(s.turn+i)%s.players.length;if(s.players[next].status==='diving'){s.turn=next;resetTurn(s);return;}}finish(s,'allReturned');}
function after(s){if(s.oxygen<=0){s.oxygen=0;finish(s,'oxygen');return;}if(s.players.every(p=>p.status!=='diving')){finish(s,'allReturned');return;}if(active(s).status!=='diving'||s.actions===0)chooseNext(s);}
function spend(s,c){s.oxygen-=c;s.actions-=1;if(s.oxygen<0||s.actions<0)throw Error('invalid spend');}
function bank(s,p){
 const base=cargoValue(p),distinct=new Set(p.cargo.map(t=>t.depth)).size,bonus=distinct>=2?2:0;
 p.lastGain=base+bonus;p.score+=p.lastGain;p.banked.push(...p.cargo);p.cargo=[];p.status='safe';
 log(s,'bank',p.name+' 返回海龜號，入庫 '+base+' 分'+(bonus?'（跨區勘查 +2）':'')+'。',{type:'bank',player:p.id,node:'B',gain:base+bonus,base,bonus});
}
function legal(s){if(s.phase!=='play'||s.actions<=0)return {out:false,back:false,collect:null,leave:false,pass:false,cost:0,range:[]};
 const p=active(s),cost=rollCost(p),pos=byId[p.node].index,canRoll=!s.rolled&&cost<=s.oxygen,out=canRoll&&p.direction==='out'&&pos<LAST,back=canRoll&&pos>0;
 const range=[];for(const dir of ['out','return'])if(dir==='out'?out:back)for(let f=1;f<=6;f++){const n=destination(p,f,dir);if(!range.includes(n.id))range.push(n.id);}
 return {out,back,collect:!s.collected&&s.loot[p.node]&&weight(p)+s.loot[p.node].weight<=MAX_WEIGHT&&s.oxygen>=1?s.loot[p.node]:null,leave:p.node==='B',pass:true,cost,range};
}
function act(s,actor,type,arg,serial=s.turnSerial,cause=''){
 if(s.phase!=='play'||!active(s)||active(s).id!==actor||serial!==s.turnSerial||s.actions<=0)return {ok:false,error:'目前不是你的回合'};
 const p=active(s),l=legal(s);if(type==='roll'){
  if(!((arg==='out'&&l.out)||(arg==='return'&&l.back)))return {ok:false,error:'本回合已擲骰、方向無效或氧氣不足'};
  s.diceState=(Math.imul(s.diceState,1664525)+1013904223)>>>0;const face=1+Math.floor(s.diceState/4294967296*6),from=p.node,target=destination(p,face,arg);
  const delta=target.index-byId[from].index, moved=Math.abs(delta);p.direction=arg;
  for(let i=1;i<=moved;i++)p.path.push(NODES[byId[from].index+Math.sign(delta)*i].id);
  p.node=target.id;s.rolled=true;spend(s,l.cost);s.lastRoll={player:p.id,name:p.name,face,steps:moved,penalty:face-stepsFor(face,weight(p)),direction:arg,from,to:p.node,sortie:s.sortie,serial:s.turnSerial};
  log(s,'move',p.name+' '+(arg==='return'?'返航':'下潛')+'：骰子 '+face+'，移動 '+moved+' 格至 '+target.name+'（−'+l.cost+' O₂）');
  if(p.node==='B')bank(s,p);
 }else if(type==='collect'){
  if(!l.collect)return {ok:false,error:'此處沒有可拾取寶藏、負重已滿或本回合已拾取'};
  const t=l.collect;delete s.loot[p.node];p.cargo.push(t);s.collected=true;spend(s,1);log(s,'loot',p.name+' 拾取 '+t.name+'（'+t.value+' 分，−1 O₂）',{type:'loot',player:p.id,node:p.node,name:t.name,icon:t.icon,value:t.value,weight:t.weight});
 }else if(type==='rest'){
  if(!l.leave)return {ok:false,error:'必須返回潛水艇才能結束探索'};p.status='safe';log(s,'bank',p.name+' 留在潛艇，結束本次探索。');
 }else if(type==='pass'){
  if(s.actions===ACTIONS){if(s.oxygen<=0)return {ok:false,error:'氧氣不足'};s.oxygen--;log(s,'system',p.name+' 等待並消耗 1 格氧氣。');}if(cause==='timeout')log(s,'system',p.name+' 操作逾時，自動結束回合。');s.actions=0;
 }else return {ok:false,error:'無效的行動'};
 after(s);return {ok:true};
}
function advance(s,treasureDraw){if(s.phase!=='summary'||s.sortie>=MAX_SORTIES)return false;s.sortie++;begin(s,treasureDraw);return true;}
function ranking(s){return [...s.players].sort((a,b)=>b.score-a.score||a.id-b.id);}
function ai(s){
 if(s.phase!=='play')return null;const p=active(s),l=legal(s),w=weight(p),pos=byId[p.node].index;
 if(!p.bot)return null;
 const difficulty=normalizeSettings(s.settings).difficulty,profile=DIFFICULTIES[difficulty];
 const divers=s.players.filter(x=>x.status==='diving');
 // Reserve oxygen for the return journeys of other divers, but share surplus for exploration.
 const others=divers.filter(x=>x.id!==p.id),othersNeed=others.reduce((n,x)=>n+returnMean(x),0);
 // Reserve everyone's current mean return liability first. The remaining
 // oxygen is shared for outward exploration; public positions and weights only.
 const ownNeed=returnMean(p),surplus=Math.max(0,s.oxygen-ownNeed-othersNeed);
 const share=surplus/Math.max(1,divers.length);
 const budget=Math.max(0,Math.min(s.oxygen,s.oxygen-othersNeed,ownNeed+share*(difficulty==='hard'?1.22:1.04)));
 const riskTarget=difficulty==='easy'?.95:difficulty==='normal'?.85:.88;
 const margin=difficulty==='easy'?3:difficulty==='normal'?2:3;
 const future=NODES.slice(pos+1,Math.min(LAST+1,pos+7)).filter(n=>s.loot[n.id]&&s.loot[n.id].weight+w<=MAX_WEIGHT);
 if(l.collect){
  const more={...p,cargo:[...p.cargo,l.collect]},need=returnMean(more);
  const valuePerWeight=expectedValue(l.collect.depth)/l.collect.weight;
  const better=future.some(n=>expectedValue(n.depth)/s.loot[n.id].weight>valuePerWeight+1.3);
  const worth=difficulty!=='hard'||p.direction==='return'||!better||pos>=10||w>=2||budget<=need+profile.extra+margin;
  if(worth&&s.oxygen>=need+1&&returnChance(more,Math.min(s.oxygen-1,budget-margin))>=riskTarget)return {type:'collect'};
 }
 if(l.back&&(p.direction==='return'||w>=profile.minWeight||pos>=profile.deep||returnChance(p,budget-margin)<riskTarget||budget<returnMean(p)+profile.extra||(difficulty==='hard'&&w>0&&!future.length&&!l.collect)))return {type:'roll',arg:'return'};
 // Assess every possible outward landing with the same publicly known weight and cost.
 if(l.out){
  const nextBudget=Math.min(s.oxygen-l.cost,budget-l.cost-margin);
  const outwardRisk=Array.from({length:6},(_,i)=>returnChanceAt(destination(p,i+1,'out').index,w,Math.max(0,Math.floor(nextBudget)))).reduce((a,b)=>a+b,0)/6;
  if(outwardRisk>=riskTarget&&budget>=Math.max(4,returnMean(p)+margin+1))return {type:'roll',arg:'out'};
 }
 if(l.back)return {type:'roll',arg:'return'};
 if(l.leave)return {type:'rest'};
 return {type:'pass'};
}
// Presentation-only reducer bundled with the already-whitelisted engine asset.
function oxygenLevel(s){if(!s||!s.oxygenMax)return 'normal';if(s.oxygen===0)return 'empty';const f=s.oxygen/s.oxygenMax;return f<=.15?'critical':f<=.35?'low':'normal';}
function read(previous,s){
 if(!s)return {cursor:null,events:[],level:'normal',newVoyage:false};
 const level=oxygenLevel(s),cursor={sortie:s.sortie,seq:s.seq,level};
 const last=s.logs.find(l=>l.sortie===s.sortie&&l.event?.type==='loot');
 const latestLoot=last?{...last.event,seq:last.seq}:null;
 if(!previous||previous.sortie!==s.sortie||s.seq<previous.seq)return {cursor,events:[],level,newVoyage:true,latestLoot};
 const events=s.logs.filter(l=>l.sortie===s.sortie&&l.seq>previous.seq&&l.event).sort((a,b)=>a.seq-b.seq).map(l=>({...l.event,seq:l.seq}));
 if(level!==previous.level&&['low','critical'].includes(level))events.push({type:'oxygen',level,seq:s.seq});
 return {cursor,events,level,newVoyage:false,latestLoot};
}
const effects={read,oxygenLevel};
return {effects,hiddenLoot,expectedValue,returnChance,returnMean,DIFFICULTIES,PACES,DEFAULT_SETTINGS,normalizeSettings,validSettings,VERSION,oxygenCapacity,teamForecast,turnQueue,MAX_SORTIES,MAX_WEIGHT,ACTIONS,ZONES,NODES,LINKS,byId,adj,create,active,weight,cargoValue,rollCost,stepsFor,destination,reserve,legal,act,advance,ranking,ai};
});
