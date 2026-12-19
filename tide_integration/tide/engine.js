module.exports=function(players,limit,cuts=2,level=1,rounds=5,state=null,first='rotate'){
if(!['rotate','random','trailing'].includes(first))throw Error('先手規則無效')
const starters=[]
if(![3,5,7].includes(rounds))throw Error("輪數無效")
if(![0,1,2].includes(level))throw Error("難度無效")
if(!Number.isInteger(cuts)||cuts<0||cuts>5)throw Error("淘汰牌張數無效")
const seats=players.length,handSize=(seats===2?5:4)+cuts,historyLog=[],journal=[],scores=[],openings=[]
let row,removed,turn,goals,tide,used,last,finished,revealed,round=1,rev=Date.now()*100,points=players.map(()=>0)
const names='烈陽 海潮 紫霧 森靈 赤焰 霜月 玫瑰 夜星 琥珀'.split(' '),colors='ffae24 18d6c5 ac83ff 96ce45 f45c38 63c5ff f473ac 697bea e58b4a'.split(' '),glyph='☀≈◆✦▲☾♥★◈'
const deck=[['↑1','上升 1 格','上升 1 格','#167c75'],['↑2','上升 2 格','上升 2 格','#2461a6'],['↑3','上升 3 格','上升 3 格','#7745a8'],['↓','推倒','直達塔底','#bd5430'],['✕','淘汰','移除塔底','#8f2925']]
function shuffle(){let r=names.map((_,i)=>i);for(let j=8;j;j--){let k=Math.floor(Math.random()*(j+1));[r[j],r[k]]=[r[k],r[j]]}return r}
function deal(){
 removed=[];row=shuffle();openings.push([...row]);let s=shuffle()
 goals=Array.from({length:seats},(_,p)=>seats===4?[s[p],s[p+4],s[[6,7,8,8][p]]]:s.slice(p*3,p*3+3))
 if(seats===4){let offset=Math.floor(Math.random()*4);goals=goals.slice(offset).concat(goals.slice(0,offset))}
 tide=[4,6,3,7,5][(round-1)%5];used=points.map(()=>[]);finished=revealed=false
 turn=(round-1)%seats
 if(first==='random')turn=Math.floor(Math.random()*seats)
 if(first==='trailing'&&round>1){
  const low=Math.min(...points)
  while(points[turn]!==low)turn=(turn+1)%seats
 }
 starters.push(turn)
 journal.push([]);last=players[turn]+' 先手';rev++
}
function count(p,k){return [seats===2?2:1,1,1,1,cuts][k]-used[p].filter(x=>x===k).length}
function ended(){return row.length===3||used.every(a=>a.length===handSize)}
function leaders(){return points.map((_,i)=>i).filter(i=>points[i]===Math.max(...points))}
function move(r,k,i,p=0){
 if(!Number.isInteger(i)||i<0||i>=r.length||r.length<=3||!Number.isInteger(k)||!deck[k])return
 if(k===4)return used[p].length&&i===r.length-1?r.slice(0,-1):undefined
 const to=k===3?r.length-1:i-k-1
 if(to<0||to===i)return
 const result=r.slice()
 result.splice(to,0,result.splice(i,1)[0])
 return result
}
function value(r,p){return goals[p].reduce((n,x)=>{let j=r.indexOf(x);return n+([4,3,1][j]||0)+(j===tide?2:0)},0)}

function play(p,k,i){
 if(revealed||p!==turn||!Number.isInteger(k)||k<0||k>=deck.length||count(p,k)<=0||!move(row,k,i,p))throw Error('無效出牌')
let x=row[i],r=move(row,k,i,p)
if(!r||!count(p,k))throw Error('非法行動')
row=r;used[p].push(k)
if(k===4)removed.push(x)
last=players[p]+'使用「'+deck[k][1]+'」　'+names[x]+(k===4?' 被淘汰':'　#'+(i+1)+' → #'+(row.indexOf(x)+1))
journal[round-1].push({p,k,x,last})
 rev++
 if(ended())settle()
 else turn=(p+1)%seats
}
// Shared hard strategy. Opponent card counts and preferences come from public plays.
function endgame3(p,own){
 const cards=points.map(()=>[seats===2?2:1,1,1,1,cuts])
 const logs=journal[round-1],left=handSize*seats-logs.length
 const evidence=points.map(()=>Array(9).fill(0))
 for(const {p:q,k,x} of logs){
  cards[q][k]--
  if(q!==p)evidence[q][x]+=k<3?1.2+k*.18:k===3?-1.35:-.45
 }
 const top=Math.max(...points),rivals=[]
 // Condition on exactly three targets. In four-seat games some targets overlap.
 for(let q=0;q<seats;q++)if(q!==p){
  const w=evidence[q].map((s,x)=>(own.includes(x)?(seats===4?.35:0):1)*Math.exp(Math.min(3,Math.max(-3,s))))
  const prob=Array(9).fill(0)
  let total=0
  for(let a=0;a<7;a++)for(let b=a+1;b<8;b++)for(let c=b+1;c<9;c++){
   const mass=w[a]*w[b]*w[c]
   total+=mass;prob[a]+=mass;prob[b]+=mass;prob[c]+=mass
  }
  const danger=limit?points[q]+8>=limit:round===rounds
  const weight=(.42+.58/(1+Math.max(0,top-points[q])*.36))*(danger?1.65:1)
  rivals.push({q,weight,prob:prob.map(v=>v/total)})
 }
 const threat=Array(9).fill(0)
 for(const {weight,prob} of rivals)for(let x=0;x<9;x++)threat[x]+=weight*prob[x]/rivals.length
 function estimate(board,weights){
  return 4*weights[board[0]]+3*weights[board[1]]+weights[board[2]]+(board.length>tide?2*weights[board[tide]]:0)
 }
 const score=board=>value(board,p)-.73*estimate(board,threat)
 function each(board,q,visit){
  for(let k=0;k<5;k++){
   if(cards[q][k]<=0)continue
   for(let i=k===4?board.length-1:0;i<board.length;i++){
    const r=move(board,k,i,q)
    if(r)visit(r,k,i)
   }
  }
 }
 // At most four plies. Only the first reply at depth four is narrowed.
 function search(board,q,n){
  if(n===0||board.length===3)return score(board)
  const opponent=rivals.find(r=>r.q===q)
  let max=-Infinity,min=Infinity,sum=0,num=0,likely=0,best=-Infinity
  function follow(r,k){
   cards[q][k]--
   const v=search(r,(q+1)%seats,n-1)
   cards[q][k]++
   max=Math.max(max,v);min=Math.min(min,v);sum+=v;num++
   if(opponent){
    const fit=estimate(r,opponent.prob)-.16*value(r,p)
    if(fit>best){best=fit;likely=v}
   }
  }
  if(n===3){
   const choices=[]
   each(board,q,(r,k)=>choices.push({r,k,v:estimate(r,opponent.prob)-.35*score(r)}))
   choices.sort((a,b)=>b.v-a.v).slice(0,4).forEach(({r,k})=>follow(r,k))
  }else each(board,q,follow)
  if(!num)return score(board)
  return opponent ? .48*min+.37*likely+.15*sum/num : max
 }
 const next=(p+1)%seats
 function rank(r,k,i){
  const x=row[i],mine=own.includes(x),now=value(r,p)
  // On the very last play, maximize actual points before using estimated denial.
  if(left===1)return 100*now+score(r)
  if(left<=4){
   cards[p][k]--
   const result=search(r,next,left-1)
   cards[p][k]++
   return result
  }
  if(r.length===3)return score(r)
  let v=score(r),risk=0,loss=0,num=0
  each(r,next,b=>{
   const d=Math.max(0,v-score(b))+(b.length<r.length&&own.includes(r.at(-1))?2:0)
   risk=Math.max(risk,d);loss+=d;num++
  })
  v-=risk*(used[p].length+1===handSize?.4:.23)+.28*loss/Math.max(1,num)
  for(const id of own){
   const pos=r.indexOf(id)
   if(pos>=0)v+=1.15/(pos+1)
  }
  if(k===4)v+=mine?-5:1.25*threat[x]-.18
  if(k===3&&!mine&&cards[next][4]&&used[next].length)v+=.44*threat[x]
  if(r.length===4&&cards[next][4]&&used[next].length)
   v-=.85*Math.max(0,score(r)-score(r.slice(0,-1)))
  if(k<3&&used[p].length<2)v-=.12*k
  return v
 }
 let best=-Infinity,answer
 each(row,p,(r,k,i)=>{
  const v=rank(r,k,i)
  if(v>best){
   best=v
   const x=row[i],saved=own.includes(x)&&i===row.length-1&&cards[next][4]&&used[next].length
   const deny=estimate(row,threat)-estimate(r,threat)>.4
   const reason=r.length===3||left===1?'本輪結算':left<=4?'推演終局':saved?'保護塔底目標':k===4?'移除塔底':deny?'壓低對手預估得分':'移至第 '+(r.indexOf(x)+1)+' 名'
   answer={k,i,reason}
  }
 })
 return answer
}
function plan3(p,difficulty){
 if(difficulty===2)return endgame3(p,goals[p])
 let best=-Infinity,k,i
 deck.forEach((_,a)=>{
  if(!count(p,a))return
  row.forEach((x,j)=>{
   const r=move(row,a,j,p)
   if(!r)return
   const last=r.length===3||used.every((u,q)=>u.length+(p===q?1:0)===handSize)
   const v=difficulty===0?Math.random():value(r,p)+Math.random()*(last?.25:1.35)+(a===4?(goals[p].includes(x)?-6:.65):0)
   if(v>best){best=v;k=a;i=j}
  })
 })
 return {k,i}
}
function bot(){
 const p=turn,{k,i}=plan3(p,level)

play(p,k,i)
}
function settle(){
 if(revealed||!ended())return;revealed=true
 let adds=points.map((_,p)=>value(row,p))
 points=points.map((x,i)=>x+adds[i])
 last='第 '+round+(row.length===3?' 輪提前結算':' 輪')+'　'+adds.map((n,i)=>players[i]+' +'+n).join('　')
 scores.push([...points])
 historyLog.push(last+'　｜　'+points.join(' 比 '))
 let reached=limit&&Math.max(...points)>=limit
 finished=limit?!!reached&&leaders().length===1:round===rounds
 if(reached&&!finished)last+='　同分加賽'

}
if(state){
 if(state.goals.length!==seats||state.row.length<3||state.journal.length!==state.round)throw Error('存檔異常')
 ;({row,removed,turn,goals,tide,used,last,finished,revealed,round,rev,points}=state)
 starters.push(...(state.starters||Array.from({length:round},(_,i)=>i%seats)))
 historyLog.push(...state.historyLog);journal.push(...state.journal);scores.push(...state.scores);openings.push(...state.openings)
}else deal()
return {exportState:()=>({starters,row,removed,turn,goals,tide,used,last,finished,revealed,round,rev,points,historyLog,journal,scores,openings}),play,bot(reason='AI'){bot();journal[round-1].at(-1).by=reason},rev:()=>rev,done:()=>revealed,turn:()=>turn,next(){if(!revealed||finished)throw Error('尚不能開始下一輪');round++;deal()},
 view(p){return {starters,turn,round,points,removed,row,tide,handSize,goals:goals.map((g,i)=>i===p||revealed?g:null),used:used.map((a,i)=>i===p?a:a.map(()=>null)),journal,historyLog,scores,openings,last,finished,revealed,rev}}}
}
