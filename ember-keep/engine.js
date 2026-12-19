'use strict'
// One isolated game per room. The rule functions below are shared with the standalone edition.
module.exports=function game(config,count10=2){
if(![2,3,4].includes(count10))throw Error('人數無效')
const kits35=config.kits??false
if(typeof kits35!=='boolean')throw Error('道具設定無效')
const storms34=config.storms??false
if(typeof storms34!=='boolean')throw Error('災變設定無效')
const strain33=config.strain??0
if(![0,1,2].includes(strain33))throw Error('追擊者設定無效')
const night32=config.night??8,perks32=config.perks===true
if(![8,5,1].includes(night32)||![0,1,2].includes(config.theme??0)||typeof (config.perks??false)!=='boolean')throw Error('玩法設定無效')
const goal24=config.goal===2?2:3
const check=(v)=>{if(!v)throw Error('操作或地圖不合法')}
const names=['青焰','琥珀','紫晶','蒼藍','殭屍'],walls=[19,24,38,43,49,69,77,88,99,122,135],gates=[0],X=i=>i%16,Y=i=>Math.floor(i/16),cells=Array.from({length:176},(_,i)=>i).filter(i=>X(i)>=Math.max(0,Y(i)-6)&&X(i)<=Math.min(15,11+Y(i)))
const blood=new Set([172,173,85,86,87]),coord=i=>String.fromCharCode(65+X(i))+(Y(i)+1)
const types07=['','石塊','兩格池','三格池','水晶石','右轉石','迴轉石','傳送門'],arrows={1:'→',16:'↓','-1':'←','-16':'↑'},right07={1:16,16:-1,'-1':-16,'-16':1}
let gates07=new Map(),advanced=false
const kind=a=>a.type||a.length
function typed(arr,types){arr.types={...types};return arr}
function terrain07(tiles){
 let rocks=[],g=new Map(),types={}
 for(let a of tiles)if(a.length===1){
  if(kind(a)===7)g.set(a[0],a.d)
  else {rocks.push(a[0]);if(kind(a)>3)types[a[0]]=kind(a)}
 }
 return [typed(rocks,types),g]
}
let torchOn=false;let p,m,team,round,sel,busy,bot,logs,over,ctx,muted=true,epoch=0,deck,card,done,charges,extra,preview,options,last,order,acted,fast=false
const original=walls.slice(),all=Array.from({length:4*count10},(_,i)=>i),side=k=>k>>2,idn=k=>names[side(k)]+(k%4+1)+' 號',score=t=>p.slice(4*t,4*t+4).filter(v=>v===-2).length
const wait=n=>new Promise(r=>setTimeout(r,fast?35:n)),inside=(a,b)=>cells.includes(b)&&dist(a,b)===1
const dist=(a,b)=>Math.abs(X(a)-X(b))+Math.abs(Y(a)-Y(b)),near=i=>[i-16,i-1,i+1,i+16].filter(j=>cells.includes(j)&&dist(i,j)===1&&!walls.includes(j)),mine=()=>all.filter(k=>side(k)===team&&p[k]>=-1&&!done[k]&&(round>1||acted[team]<2))
const goods35=['','護盾','煙霧彈','攀爬繩','防滑靴','誘餌']
const skills39=['潛影','飛鉤','獅盾','凝血'],base39=[2,3,1,4]
let ready39=[]
function effect39(n){return n>=6?base39[n-6]:n}
function bot39(k,n){return kits35&&n===base39[k%4]&&round>=ready39[k]?6+k%4:n}

let pack35=[],ward35=[],mist35=[],bait35=[],last35=null
function reset35(){
 ready39=all.map(()=>1)
 pack35=Array.from({length:count10},()=>[1,2,3,4,5])
 last35=null;expire35()
}
function expire35(){ward35=[];mist35=[];bait35=[]}
function usable35(item,k,v,r,d){
 if(item===0)return true
 if(!kits35||!Number.isInteger(item))return false
 if(item>=6){
  if(item!==6+k%4||round<ready39[k])return false
  item=effect39(item)
 }else if(!pack35[side(k)]?.includes(item))return false
 if(item<=2)return v>=0
 if(item===3)return r.some(z=>z.leap)
 if(item===4)return r.some(z=>z.grip)
 return [-16,16,-1,1].includes(d)
}
function spend35(item,k,d,steps=[]){
 if(!item)return
 const bag=pack35[side(k)]
 const skill=item>=6
 if(skill){ready39[k]=round+3;item=effect39(item)}
 else bag.splice(bag.indexOf(item),1)
 if(item===1)ward35.push(k)
 if(item===2)mist35.push(k)
 if(item===5)bait35.push(d)
 last35={k,item,...(skill?{skill:true,at:steps.find(s=>s.leap||s.grip)?.v??steps.at(-1)?.v??p[k]}:{}),d:item===5?d:0,round}
 say(idn(k)+' 使用'+(skill?skills39[k%4]:goods35[item])+(item===5?' '+arrows[d]:''))
}
function auto35(k,e){
 if(!kits35||!e||e.v<0)return 0
 const bag=pack35[side(k)]
 if(dist(e.v,m)<=6||sight(m).includes(e.v)){
  if(bag.includes(1)&&round>=night32)return 1
  if(bag.includes(2))return 2
  if(bag.includes(1))return 1
 }
 return 0
}
function tact35(result){
 const {k,choice,item}=result
 if(!kits35||!choice||item||choice.v<0)return result
 const defense=auto35(k,choice)
 if(defense)return {...result,item:defense}
 if(!bait35.length&&pack35[team].includes(5)){
  const s=snapshot(p,choice.w);s.fig[k]=choice.v
  const projected=d=>{
   const copy={...s,fig:s.fig.slice(),rocks:typed(s.rocks.slice(),s.rocks.types),ward:s.ward.slice(),bait:d?[d]:[]}
   let losses=0
   for(let t=0;t<3;t++)for(const [victim] of simulate(copy).hits)if(side(victim)===team)losses++
   return losses
  }
  if(projected(0)>0){
   const direction=[1,-1,16,-16].find(d=>projected(d)===0)
   if(direction)return {...result,item:5,direction}
  }
 }
 return result
}

let hazard34=null,bag34=[]
const titles34=['','地震','血潮','乾涸','濃霧','雷鳴']
const effects34=['','一塊普通岩石移動一格','血池向外擴張一格','一格血池乾涸','本輪殭屍最多看見 3 格','本輪每名角色多 1 步']
function change34(id,random=Math.random){
 const card={id,desc:effects34[id],at:-1}
 if(id>=4)return card
 const free=v=>![0,1,16,159,174,175,m].includes(v)&&!p.includes(v)&&!walls.includes(v)&&!blood.has(v)&&!gates07.has(v)
 const valid=(w,b)=>route13([...w,...gates07.keys()].map(x=>[x]).concat([b])).length>0
 const choices=[]
 if(id===3){
  if(blood.size>2)for(const v of blood)if(valid(walls,[...blood].filter(x=>x!==v)))choices.push([v,v])
 }else if(id===1||blood.size<8){
  for(const v of id===1?walls:blood){
   if(id===1&&(walls.types[v]??1)!==1)continue
   for(const u of [v-1,v+1,v-16,v+16]){
    if(!inside(v,u)||!free(u))continue
    if(id===1?valid(walls.map(x=>x===v?u:x),[...blood]):valid(walls,[...blood,u]))choices.push([v,u])
   }
  }
 }
 if(!choices.length){card.desc='無安全位置，地形維持原狀';return card}
 const [v,u]=choices[Math.floor(random()*choices.length)]
 card.at=u
 if(id===1){
  walls[walls.indexOf(v)]=u;delete walls.types[v];walls.types[u]=1
  card.desc='岩石從 '+coord(v)+' 移到 '+coord(u)
 }else if(id===2){blood.add(u);card.desc='血池蔓延到 '+coord(u)}
 else{blood.delete(v);card.desc=coord(v)+' 的血池已乾涸'}
 return card
}
function event34(random=Math.random){
 if(!storms34){hazard34=null;return}
 if(!bag34.length)bag34=[1,2,3,4,5]
 const id=bag34.splice(Math.floor(random()*bag34.length),1)[0]
 hazard34=change34(id,random)
 hazard34.left=bag34.slice().sort()
 say(titles34[id]+' · '+hazard34.desc)
}

function talent32(k,r=round){
 if(!perks32||p[k]<-1)return 0
 const v=p[k]
 switch(k%4){
  case 0:return r%2
  case 1:return +(v>=0&&walls.some(x=>dist(v,x)===1))
  case 2:return +(v>=0&&dist(v,m)<=3)
  case 3:return +(r>=night32&&r%2===0)
 }
}
const power=(k,r=round)=>(r%2?[1,3,4,5][k%4]:[6,4,3,2][k%4])+talent32(k,r)+Number(hazard34?.id===5&&r===round)

// Empty-board reachability, including forced slides. Each edge is one action point.
function route13(tiles){
 const blocked=new Set(tiles.filter(a=>a.length===1).flat()),pool=new Set(tiles.filter(a=>a.length>1).flat())
 const prev=new Map([[175,null]]),queue=[175]
 for(const v of queue){
  if(v===0){
   const path=[]
   for(let t=0;t!==null;t=prev.get(t))path.unshift(t)
   return path
  }
  for(const d of [-1,-16,1,16]){
   let j=v+d
   if(!inside(v,j)||blocked.has(j))continue
   while(pool.has(j)&&inside(j,j+d)&&!blocked.has(j+d))j+=d
   if(!prev.has(j)){prev.set(j,v);queue.push(j)}
  }
 }
 return []
}
function moves(k,v,w,r,left,item=0){
 let out=new Map()
 if(left<=0||v===-2)return out
 let taken=j=>j>=0&&p.some((x,a)=>a!==k&&x===j)
 for(let d of v===-1?[0]:[-16,-1,1,16]){
  let i=v===-1?175:v+d
  if(v===0&&d===-16)i=-2
  else if((v>=0&&!inside(v,i))||i===m||gates07.has(i))continue
  let j=i,nw=w,push=false,trail=[],stone=-1,stopCell=-1
  const leap=item===3&&w.includes(i)&&!r.some(z=>z.leap)
  if(leap){
   j=i+d
   if(!inside(i,j)||w.includes(j)||taken(j)||gates07.has(j)||j===m)continue
   trail.push(i)
  }
  while(true){
   if(w.includes(j)){
    if(trail.length){stopCell=j;j=trail.at(-1);break}
    let t=j+d
    if(push||!d||!inside(j,t)||taken(t)||gates07.has(t)||t===m||w.includes(t)){
     if(trail.length)j=trail.at(-1);else j=null
     break
    }
    while(blood.has(t)&&inside(t,t+d)&&!taken(t+d)&&!gates07.has(t+d)&&t+d!==m&&!w.includes(t+d))t+=d
    nw=w.filter(x=>x!==j);typed(nw,w.types);delete nw.types[j];if(t!==0&&t!==175){nw.push(t);if(w.types?.[j])nw.types[t]=w.types[j]}
    push=true;stone=t;trail.push(j)
    if(item!==4&&blood.has(j))while(blood.has(j)&&inside(j,j+d)&&!gates07.has(j+d)&&j+d!==m&&!nw.includes(j+d)){j+=d;trail.push(j)}
    break
   }
   trail.push(j)
   if(item===4||!blood.has(j)||!inside(j,j+d)||gates07.has(j+d)||j+d===m)break
   j+=d
  }
  if(j===null||(taken(j)&&left===1))continue
  let step={...(leap?{leap:true}:{}),...(item===4&&blood.has(j)?{grip:true}:{}),v:j,w:nw,trail,push,stone,stopRock:stopCell>=0,stopCell}
  out.set(i,{...step,steps:[...r,step]})
 }
 return out
}
function say(s){logs.unshift(s);logs.length=Math.min(logs.length,5)}
let seen29=[]
function nextRound(){
expire35()
round++;team=(round-1)%count10;done=all.map(()=>false);acted=Array(count10).fill(0)
if(round===1||round===8){seen29=[];deck=[5,7,7,8,8,10,-1,-2];for(let i=7;i;i--){let j=Math.floor(Math.random()*(i+1));[deck[j],deck[i]]=[deck[i],deck[j]]}
if(round===1&&deck[7]<0){let pool=deck.map((v,i)=>v>0?i:-1).filter(i=>i>=0),j=pool[Math.floor(Math.random()*pool.length)];[deck[j],deck[7]]=[deck[7],deck[j]]}
}
event34()
if(round===night32)say('夜幕降臨，遭捕者永久淘汰。')
advance()}
function snapshot(fig=p,rocks=walls){return {...(kits35?{ward:ward35.slice(),mist:mist35.slice(),bait:bait35.slice()}:{}),pos:m,d:dir,fig:fig.slice(),rocks:typed(rocks.slice(),rocks.types)}}
function visible(s){
 let a=[]
 for(let d of [-16,-1,1,16]){
  if(d===-s.d&&strain33!==1&&strain33!==3)continue
  let pierce=strain33===2||strain33===3
  for(let j=s.pos+d;inside(j-d,j);j+=d){
   if(hazard34?.id===4&&dist(s.pos,j)>3)break
   if(s.rocks.includes(j)&&s.rocks.types?.[j]!==4){
    if(!pierce||(s.rocks.types?.[j]??1)!==1)break
    pierce=false
    continue
   }
   if(s.mist?.includes(s.fig.indexOf(j)))continue
   a.push(j);if(s.fig.includes(j))break
  }
 }
 return a
}
function sight(i){let s=snapshot();s.pos=i;return visible(s)}
function scan(s){
 if(s.bait?.length){s.d=s.bait.shift();return '誘餌引導 '+arrows[s.d]}
 let line=visible(s),targets=s.fig.filter(j=>line.includes(j)).sort((a,b)=>dist(s.pos,a)-dist(s.pos,b))
 if(!targets.length)return '未發現目標，直行'
 if(targets.length>1&&dist(s.pos,targets[0])===dist(s.pos,targets[1]))return '最近目標同距，直行'
 s.target=targets[0];let delta=targets[0]-s.pos
 s.d=Math.sign(delta)*(Math.abs(delta)>=16?16:1)
 return '鎖定'+idn(s.fig.indexOf(targets[0]))
}
function face(){let s=snapshot(),reason=scan(s);dir=s.d;return reason}
function simulate(s){
 s.target=-1;let why=scan(s),target=s.target,rocks=[],rolls=[],d=s.d,hits=[],trail=[],pushed=0
 const saved=[]
 function swallow(k){
  if(s.ward?.includes(k)){
   s.ward.splice(s.ward.indexOf(k),1);saved.push([k,s.fig[k]]);s.fig[k]=-1;return
  }
  hits.push([k,s.fig[k],d]);s.fig[k]=round<night32?-1:-3}
 function drive(x){
  let rock=s.rocks.includes(x),k=s.fig.indexOf(x),y=x+d
  if(rock)rocks.push(x)
  if(!rock&&k<0)return
  pushed++
  if(!inside(x,y)||gates07.has(y)){if(rock){rolls.push([x,-1,s.rocks.types?.[x]]);s.rocks.splice(s.rocks.indexOf(x),1);if(s.rocks.types)delete s.rocks.types[x]}else swallow(k);return}
  drive(y)
  while(blood.has(y)&&inside(y,y+d)&&!gates07.has(y+d)&&!s.rocks.includes(y+d)&&!s.fig.includes(y+d))y+=d
  if(rock)rolls.push([x,y,s.rocks.types?.[x]])
  if(rock&&(y===0||y===175)){s.rocks.splice(s.rocks.indexOf(x),1);delete s.rocks.types[x];return}
  if(rock){s.rocks[s.rocks.indexOf(x)]=y;if(s.rocks.types?.[x]){s.rocks.types[y]=s.rocks.types[x];delete s.rocks.types[x]}}else s.fig[k]=y
 }
 let turns=new Set(),j,visited29=new Set()
 while(true){
  const key29=s.pos*4+[1,-1,16,-16].indexOf(d)
  if(visited29.has(key29)){why+=' · 結束循環滑行';break}
  visited29.add(key29)
  j=s.pos+d
  if(!inside(s.pos,j)){j=s.pos;while(inside(j,j-d))j-=d;why+=' · 穿牆'}
  let t=s.rocks.types?.[j]
  if(t===5||t===6){
   rocks.push(j)
   if(turns.has(d)){why+=' · 轉向受阻';break}
   turns.add(d);s.d=d=t===5?right07[d]:-d;why+=t===5?' · 右轉':' · 迴轉';continue
  }
  if(gates07.has(j)){
   let dest=[...gates07.keys()].find(i=>i!==j)
   trail.push(j,dest);s.pos=dest;s.d=gates07.get(dest);why+=' · 傳送至 '+coord(dest);break
  }
  let k=s.fig.indexOf(j)
  if(k>=0)swallow(k);else drive(j)
  trail.push(j);s.pos=j
  if(!blood.has(j)||!inside(j,j+d))break
  turns.clear()
 }
 for(const [k,from] of saved){
  const free=cells.filter(x=>x!==s.pos&&!gates07.has(x)&&!s.rocks.includes(x)&&!s.fig.includes(x)&&!blood.has(x))
  free.sort((a,b)=>dist(a,from)-dist(b,from)||a-b)
  s.fig[k]=free[0]??-1
  why+=' · '+idn(k)+' 護盾擋下捕獲'
 }
 if(pushed)why+=pushed===1?' · 推動障礙':' · 連推 '+pushed+' 格'
 return {why,hits,trail,pushed,target,rocks,rolls}
}
function stride(){
 let s=snapshot();detail=simulate(s)
 if(kits35){ward35=s.ward;bait35=s.bait}
 m=s.pos;dir=s.d;p.splice(0,p.length,...s.fig);walls.splice(0,walls.length,...s.rocks);typed(walls,s.rocks.types)
 return detail.hits.length
}
function resolveHunt(){
 face()
 if(round>=14){let count=0;p.forEach((x,k)=>{if(x>=0){p[k]=-3;count++}});if(count)say('時限已到，場內 '+count+' 人被捕。');return end('第十四輪結束')}
 if(round>=night32&&p.every(v=>v< -1))return end('所有角色均已離場')
 nextRound()
}
function standings(){
 let rows=Array.from({length:count10},(_,i)=>({i,pts:score(i),lost:p.slice(4*i,4*i+4).filter(x=>x===-3).length,at:last[i]}))
 rows.sort((a,b)=>b.pts-a.pts||a.at-b.at)
 rows.forEach((r,j)=>r.rank=j&&r.pts===0&&rows[j-1].pts===0?rows[j-1].rank:j+1)
 return rows
}
function result(){
 let [a,b]=standings()
 return {title:a.pts?names[a.i]+'隊獲勝':'全員平手',why:!a.pts?'無人逃出，所有隊伍並列。':a.pts===goal24?'率先逃出 '+goal24+' 人。':a.pts===b.pts?'同分，由先達到 '+a.pts+' 分的隊伍獲勝。':'逃脫積分最高。'}
}

const {tiles,advanced:pro,torch,mode}=config
check(Array.isArray(tiles)&&tiles.length===(pro?15:13)&&[0,1,2].includes(mode))
const stock=pro?[0,5,1,1,2,2,2,2]:[0,11,1,1]
let used=new Set([0,1,16,175,174,159]),doors=[]
let start=tiles.map(({v,t,d})=>{
 check(Number.isInteger(t)&&stock[t]>0&&Array.isArray(v)&&v.length===([2,3].includes(t)?t:1))
 stock[t]--
 for(let [j,i] of v.entries()){
  check(cells.includes(i)&&!used.has(i)&&(!j||([1,16].includes(i-v[0])||j===2)&&inside(v[j-1],i)&&i===v[0]+j*(v[1]-v[0])))
  used.add(i)
 }
 if(t===7){check([1,16,-1,-16].includes(d)&&doors.every(a=>dist(a,v[0])>1));doors.push(v[0])}
 return Object.assign(v.slice(),{type:t,d})
})
if(mode===1&&!route13(start).length)throw Error('隨機地圖沒有免推石路線，請重抽')
let [rw,gg]=terrain07(start);gates07=gg;walls.splice(0,walls.length,...rw);typed(walls,rw.types)
blood.clear();start.filter(a=>a.length>1).flat().forEach(i=>blood.add(i))
let dir=1,detail,frames=[],ending=''
p=all.map(()=>-1);m=0;round=0;over=false;charges=Array(count10).fill(!!torch);card='尚未抽牌';last=Array(count10).fill(0);order=0;logs=['首輪各派兩人，右下入口算第 1 步。']
function state(){return JSON.parse(JSON.stringify({...(kits35?{ready39,pack35,ward35,mist35,bait35,last35}:{}),...(storms34?{hazard34,pools:[...blood]}:{}),p,m,dir,team,round,sel,card,done,charges,last,acted,over,ending,logs,w:walls,types:walls.types}))}
function end(reason='達成逃脫目標'){over=true;ending=reason;team=0;say(result().title+' · '+reason)}
function advance(){
 for(let skipped=0;skipped<count10&&!mine().length;skipped++)team=(team+1)%count10
 if(round>=night32&&p.every(v=>v< -1))return end('所有角色均已離場')
 if(!mine().length)return hunt()
 sel=mine().sort((a,b)=>power(b)-power(a))[0]
}
function hunt(){
 team=4
 let c=deck.pop(),n=0,total=c>0?c:20,title=c>0?'疾行 '+c:'獵殺 '+(-c)+' 人';seen29.push(c)
 say('翻牌 · '+title)
 for(let i=1;i<=total;i++){
  n+=stride();card=title+' · '+i+'/'+total;say(detail.why)
  for(let [k] of detail.hits)say(idn(k)+(round<night32?' 被捕，下輪可再進場。':' 永久淘汰。'))
  frames.push({rolls:detail.rolls,target:detail.target,rocks:detail.rocks,s:state(),hits:detail.hits,trail:detail.trail,push:detail.pushed})
  if(c<0&&n>=-c||round>=night32&&p.every(v=>v< -1))break
 }
 resolveHunt()
}
function act(seat,{k,path,boost,item=0,direction=1}){
 check(!over&&team===seat&&mine().includes(k)&&Array.isArray(path)&&(!boost||charges[seat]))
 let limit=power(k)+(boost?2:0),r=[],v=p[k],w=walls
 check(path.length<=limit)
 for(let i of path){
  let e=moves(k,v,w,r,limit-r.length,effect39(item)).get(i);check(e)
  v=e.v;w=e.w;r=e.steps
 }
 check(v<0||!p.some((x,j)=>j!==k&&x===v))
 check(usable35(item,k,v,r,direction))
 frames=[];sel=k;spend35(item,k,direction,r)
 if(path.length>power(k)){charges[team]=false;say(idn(k)+' 使用燈火')}
 for(let step of r){const rolls=step.push?[[step.trail[0],step.stone,walls.types?.[step.trail[0]]]]:[];p[k]=step.v;walls.splice(0,walls.length,...step.w);typed(walls,step.w.types);frames.push({s:state(),rolls,push:step.push,slidePath:step.trail,...(step.leap?{leap:true}:{}),slide:step.trail.length>(step.leap?2:1),v:step.v})}
 for(let step of r)if(step.push)say('推石 '+coord(step.trail[0])+' → '+([0,175].includes(step.stone)?'移出':coord(step.stone)))
 done[k]=true;acted[team]++
 if(v===-2){last[team]=++order;say(idn(k)+' 已逃出！');if(score(team)===goal24)return end()}
 else say(idn(k)+(path.length?' 移動 '+path.length+' 步。':' 待命。'))
 team=(team+1)%count10;advance()
}
reset35();nextRound()
function paths(k,bonus=0,variants=false,item=0){
 let start=p[k],q=[{v:start,w:typed(walls.slice(),walls.types),steps:[]}],seen=new Set(),out=new Map()
 for(let a of q)for(let e of moves(k,a.v,a.w,a.steps,power(k)+bonus-a.steps.length,item).values()){
  let key=e.v+'/'+e.w.map(x=>x+'_'+(e.w.types?.[x]||1)).join('.');if(seen.has(key))continue;seen.add(key)
  const index=variants?key:e.v
  if((e.v!==start||variants&&e.steps.some(z=>z.push))&&(e.v===-2||!p.some((x,i)=>x===e.v&&i!==k))&&!out.has(index))out.set(index,e)
  if(variants&&seen.size>=360)return out
  if(e.v>=0)q.push(e)
 }
 return out
}
function danger(k,e){
 let s=snapshot(p,e.w);s.fig[k]=e.v
 let cost=0
 for(let t=1;t<=10;t++){
  let event=simulate(s)
  for(let [id] of event.hits)cost+=(side(id)===team?(id===k?1:.55):-.18)*(t<=5?15:11-t)*(round<night32?1:1.7)
 }
 return cost
}
// Reverse movement graph for a particular rock layout. Gate tiles block players.
function distances14(w){
 const blocked=new Set([...w,...gates07.keys()]),edges=Array.from({length:176},()=>[])
 for(const v of cells){
  if(blocked.has(v))continue
  for(const d of [-16,-1,1,16]){
   let j=v+d
   if(!inside(v,j)||blocked.has(j))continue
   while(blood.has(j)&&inside(j,j+d)&&!blocked.has(j+d))j+=d
   edges[j].push(v)
  }
 }
 const dist=new Int16Array(176).fill(40),q=[0];dist[0]=1
 for(const j of q)for(const v of edges[j])if(dist[v]===40){dist[v]=dist[j]+1;q.push(v)}
 return v=>v===-1?dist[175]+1:v<0?0:dist[v]
}
// Weight each capture by the number of public card types (including duplicates)
// that would still be hunting. Never inspect the shuffled deck.
function odds29(){
 const remaining=[5,7,7,8,8,10,-1,-2]
 for(const n of seen29){const i=remaining.indexOf(n);if(i>=0)remaining.splice(i,1)}
 return round===1?remaining.filter(n=>n>0):remaining
}
function forecast14(k,e,pool=odds29()){
 let s=snapshot(p,e.w),risk=0,caught=0
 s.fig[k]=e.v
 for(let t=1;t<=20;t++){
  let cards=0;for(const n of pool)if(n>0?n+(strain33===3&&round>=night32?2:0)>=t:-n>caught)cards++
  if(!cards)break
  const {hits}=simulate(s)
  for(const [id] of hits){
   const ally=side(id)===team
   const cost=ally?(id===k?1:.8):score(side(id))===goal24-1?-.53:-.28
   risk+=cards/pool.length*cost*(round<night32?15:29)
  }
  caught+=hits.length
 }
 return risk
}
function decide14(level){
 const pool=level===2?odds29():null
 const hard=level===2,baseDist=hard?distances14(walls):null,cache=new Map()
 let best={value:-Infinity,k:mine()[0],choice:null,bonus:0}
 const consider=(k,e,b,stay=false,item=0)=>{
  const j=e.v,base=p[k]===-1?26:X(p[k])+Y(p[k]),range=X(j)+Y(j)
  let value=500
  if(j!==-2){
   if(!hard){
    value=(base-range)*3.3*(round>=11?1.6:1)-range*.15+(range<=power(k)?2:0)
    if(level===1)value-=danger(k,e)*.67
    if(stay)value-=3+(range<=power(k)?2:0)
   }else{
    const pushed=e.steps.some(step=>step.push)
    let after=baseDist
    if(pushed){
     const key=e.w.join(',')
     if(!cache.has(key))cache.set(key,distances14(e.w))
     after=cache.get(key)
    }
    const gain=Math.max(-8,Math.min(8,baseDist(p[k])-after(j)))
    value=gain*(round>=12?4.4:3.25)-after(j)*.26-forecast14(k,e,pool)
    if(round<14&&after(j)<=power(k,round+1))value+=3
    if(round>=night32&&after(j)===40&&baseDist(p[k])<40)value-=18
    if(round===14&&j>=0)value-=3
    if(stay)value-=2
    if(pushed){
     for(let i=0;i<p.length;i++){
      if(i===k||p[i]<-1)continue
      if(round===14&&done[i])continue
      if(side(i)===team){
       if(after(p[i])>=40&&baseDist(p[i])<40)value-=20
       if(!done[i]&&baseDist(p[i])>power(i)&&after(p[i])<=power(i))value+=4
      }
      if(p[i]<0)continue
      const delay=Math.max(-3,Math.min(3,after(p[i])-baseDist(p[i])))
      value+=delay*(side(i)===team?-1.65:score(side(i))===goal24-1?1.5:.55)
     }
    }
   }
  }
  if(hard&&j===-2){
   // Prefer a route that preserves a way out for the rest of the team.
   if(e.steps.some(s=>s.push)&&score(team)<goal24-1){
    const after=distances14(e.w)
    for(let i=team*4;i<team*4+4;i++)if(i!==k&&p[i]>=-1)
     value-=Math.max(-2,Math.min(6,after(p[i])-baseDist(p[i])))
   }
  }
  value-=b*(hard&&round===14?.05:1.6)+e.steps.length*.015
  if(item)value-=1.5
  if(kits35&&level===1&&j>=0){
   const key=e.w.join(',')
   if(!cache.has(key))cache.set(key,distances14(e.w))
   const need=cache.get(key)(j)
   const normal=dist(p[k]<0?175:p[k],0)+1
   const future=power(k,round+1)
   value+=Math.max(-8,Math.min(8,(range+1-need)*2))
   if(round<14&&need<=future&&normal>future&&danger(k,e)<=0)value+=4
   if(need===40)value-=10
  }
  if(value>best.value)best={k,choice:stay?null:e,bonus:b,value,...(item?{item}:{})}
 }
 for(const k of mine()){
  for(const b of charges[team]?[0,2]:[0]){
   for(const e of paths(k,b,hard).values()){
    if(b&&e.steps.length<=power(k))continue
    consider(k,e,b)
   }
  }
  if(level&&p[k]>=0&&round>1)consider(k,{v:p[k],w:walls,steps:[]},0,true)
 }
 if(kits35&&best.choice?.v!==-2){
  const preferred=best.k
  for(const k of mine()){
   const origin=p[k]<0?175:p[k]
   for(const item of [4,3]){
    if(!pack35[team].includes(item)||item===3&&k!==preferred)continue
    for(const bonus of charges[team]&&item===4?[0,2]:[0]){
     if(item===4&&![...blood].some(v=>dist(v,origin)<=power(k)+bonus))continue
     for(const e of paths(k,bonus,false,item).values()){
      if(bonus&&e.steps.length<=power(k))continue
      if(usable35(item,k,e.v,e.steps,1))consider(k,e,bonus,false,item)
     }
    }
   }
  }
 }
 return tact35(best)
}
const level14=[0,1,2].includes(config.aiLevel)?config.aiLevel:1
function robot(){
 const {k,choice,bonus,item=0,direction=1}=decide14(level14)
 return {...(kits35?{item:bot39(k,item),direction}:{}),k,path:(choice?.steps||[]).map(x=>x.trail[0]),boost:!!bonus}
}
return {say,act,state,standings,frames:()=>frames,robot,turn:()=>team,round:()=>round,finished:()=>over}
}
