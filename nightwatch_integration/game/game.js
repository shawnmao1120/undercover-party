module.exports=function(names,bot,special,difficulty,saved){
const $=id=>document.getElementById(id),teams=['忠誠方','變節方','炸彈客','叛徒'],roles=['探長','主謀'],colors=['blue','red'],gear=['防護衣','讀卡機','干擾器','望遠鏡','槍鎖','證物袋','煙霧罐','掩護盾',"卷宗", "無線電", "碼錶", "急救包", "救護袋", "防護頭盔", "手銬", "便衣偽裝", "錄音筆", "搜查令", "手電筒", "器材箱", "屏蔽袋", "沙包", "緊急出口", "補給箱"],desc=['被射擊時擋下一槍','私查一人的職務牌','解除一人的瞄準，對方保留槍','私查一人的兩張線索牌','讓一人立即交回手槍','讓一人交回裝備，不公開牌面','解除所有對你的瞄準','旁觀射擊時，替另一人擋下一槍',"私查一人的一張未知檔案。", "呼叫支援，讓一名沒有裝備的其他玩家抽一張。", "爭取時間，立刻轉移手槍瞄準，不耗行動。", "包紮自己，恢復一點首領生命。", "替另一位受傷首領恢復一點生命。", "未持槍時，可擋下對你的一次射擊。", "解除持槍者的武裝，並令其公開一張剩餘線索。", "蓋回自己一張公開線索。已知情報仍會保留。", "私下確認一名玩家手上的裝備。", "公開一人的一張未公開線索。", "照亮持槍者，公開其職務。", "取走一名玩家的裝備，對方改抽一張。", "封存一人的電子器材。若非電子裝備則無效。", "保護未持槍的第三人，擋下一次射擊。", "中槍前撤離，擋下射擊、歸還手槍並解除對你的瞄準。", "查看兩張裝備並選一張留下，不耗行動。"],rand=a=>a[Math.floor(Math.random()*a.length)],others=i=>names.map((_,j)=>j).filter(j=>i!==j&&!P[j].out)
function shuffle(a){for(let i=a.length-1;i;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function expose(j){P[j].pub[2]=true}
function leak(p){let k=p.pub.indexOf(false);if(k>=0&&k<2)p.pub[k]=true}
const unknown=(i,j)=>P[j].order.filter(k=>!knows(i,j,k))
function intelFor(i,j){
 let p=P[i],q=P[j],identified=knows(i,j,2),boss=identified&&q.b,ally=identified&&q.a===p.a
 let clues=0,bombs=0,knives=0,count=0
 for(let k=0;k<3;k++)if(knows(i,j,k)){
  count++;if(q.marks[k]&1)knives++;if(q.marks[k]&2)bombs++
  if(k!==2)clues+=q.c[k]===p.a?-1:1
 }
 let task=count===3?q.job:0
 let x=q.aim,protect=side(p)<2&&x>=0&&knows(i,x,2)&&P[x].b&&P[x].a===p.a
 return {identified,boss,ally,clues,task,protect,knifeRisk:knives===2&&count===2&&!boss,risk:bombs===2&&count===2&&!boss,threat:x===i}
}
// Use only public events and roles this observer has learned.
function historyScore(i,j){
 let score=0
 for(const e of combat){
  if(R-e.r>3||!knows(i,e.b,2)||!P[e.b].b)continue
  let sign=P[e.b].a===P[i].a?1:-1
  if(e.kind==='heal'){if(e.a===j)score-=3*sign}
  else {
   if(e.a===j)score+=4*sign
   if(e.guard===j)score-=3*sign
  }
 }
 return Math.max(-5,Math.min(5,score))
}
function evaluateSeat(i,j){
 let p=P[i],q=P[j],specialist=side(p)>=2,hard=difficulty===2
 let {identified,boss,ally,clues,task,protect,risk,threat}=intelFor(i,j)
 if(task===2)return [-30,'三枚炸彈已確認，避開炸彈客。']
 if(task===3&&!q.wounded&&!specialist)return [15,'已確認三把刀，搶先阻止叛徒奪勝。']
 if(boss&&(specialist||!ally))return [q.wounded?12:10,q.wounded?'首領已受傷，嘗試打出決勝的一槍。':specialist?'密令允許攻擊任一首領。':'已確認敵方首領，優先攻擊。']
 if(hard&&risk&&(!identified||!ally))return [-4,'已見兩枚炸彈，先查證剩餘檔案。']
 if(hard&&!specialist&&!identified){
  let h=historyScore(i,j)
  if(protect)return [8,'對方正瞄準已確認的己方首領，優先攔截。']
  if(h)return [h+clues+(threat?.6:0),h>0?'近四輪曾攻擊我方首領或保護敵方首領，列為威脅。':'近四輪曾保護我方首領或攻擊敵方首領，暫緩攻擊。']
 }
 if(ally)return [-10,'已確認表面陣營相同。']
 if(hard&&protect)return [8,'對方正瞄準已確認的己方首領。']
 if(identified)return [threat?5:2,threat?'已確認敵對，而且正被對方瞄準。':'已確認對方職務屬於敵對陣營。']
 const memory=suspicion13(i,j)
 if(memory)return [clues+memory+(threat?.6:0),memory>0?'近期曾瞄準我或已知同伴，依現有線索提高警戒。':'近期曾瞄準已知敵方，暫時降低警戒。']
 return [clues+(threat?.6:0),threat?'受到瞄準，依現有線索判斷威脅。':'可見線索偏向敵方，尚未確認職務。']
}
function mission(m){return m.every(x=>x&2)?2:m.every(x=>x&1)?3:0}
function deal(){
 let n=rand([2,3,3,4]),tasks=shuffle(rand([[0,0,0,0],[2,0,0,0],[3,0,0,0],[2,3,0,0],[2,3,0,0]]))
 return shuffle([0,1,...shuffle([0,1,n>2?0:1,n>3?0:1])].map((a,i)=>{
 let z=tasks[i-2],marks=!special?[0,0,0]:i<2?[...shuffle([1,2]),0]:shuffle(z?[z===2?2:1,3,rand([3,z===2?2:1])]:[1,2,rand([1,2,3])])
 return {a,b:i<2,marks,job:mission(marks),out:false,wounded:false,order:shuffle([0,1,2]),c:shuffle([a,rand([0,1])]),pub:[false,false,false],gun:0,aim:-1,g:deck.pop()}
 }))
}
const side=p=>p.job===3&&p.wounded?p.a:p.job||p.a
function objective(p){return side(p)===2?'炸彈客 · 誘使別人命中你，或打出令首領失守的第二槍。':side(p)===3?'叛徒 · 保持未中槍，等任一首領失守。':(p.job===3?'叛徒失效 · ':'')+'保護'+roles[p.a]+'，讓'+roles[1-p.a]+'中兩槍。'}
function knownJob(i,j){return P[j].order.every(k=>knows(i,j,k))?P[j].job:0}
function finish(i,j){let p=P[i],q=P[j];if(q.job===2){winner=2;reason=names[j]+' 是炸彈客，被命中後獨勝。';return}
if(q.b&&q.wounded){fallen=q.a;let traitor=P.some(x=>side(x)===3);winner=p.job===2?(traitor?4:2):traitor?3:1-q.a
reason=names[i]+' 擊倒受傷的'+roles[q.a]+'（'+names[j]+'）'+(traitor?'。叛徒未中槍，成功奪勝。':'')}
}
const knows=(i,j,k)=>i===j||P[j].pub[k]||seen[i][j][k],who=p=>p.b?roles[p.a]:['忠誠','變節'][p.a],tag=p=>'<b class='+colors[p.a]+'>'+teams[p.a]+' · '+who(p)+'</b>'
const guns=[1,2,3]
function stock(){return guns.filter(n=>!P.some(p=>p.gun===n))}
function take(g=stock()[0]){let p=P[t];if(!stock().includes(g))return false;if(over||p.out||blocking||p.gun||!g)return false;p.gun=g;return true}
function drop(p){p.gun=0;p.aim=-1}
// Dialogue takes only public facts. No access to private notes, guesses or equipment.
function remark11(kind,round,source,target,publicSeats,special){
 const p=publicSeats[source],q=publicSeats[target]
 const variant=(round+source+target)%3
 const listeners=publicSeats.filter(x=>x.aim===source).length
 if(kind==='inspect'){
  if(q.aim===source)return '槍口都指到我了，我當然要先查你。'
  return ['我查過'+q.name+'了。想知道結果？先說你信誰。','先別急著開槍，'+q.name+'的說法還得核對。','我先留一手。誰也查過'+q.name+'？'][variant]
 }
 if(kind==='challenge'){
  if(p.aim===target)return '我們都把槍放下，還是你想賭誰先開槍？'
  if(listeners>1)return '兩邊都盯著我，真正的對手可輕鬆了。'
  if(special&&variant===0)return '你確定沒瞄到炸彈客？我可沒說我是誰。'
  return ['你有證據，還是想逼我先表態？','先聽我說完，再決定要不要扣扳機。','你敢保證這一槍不會打錯人？'][variant]
 }
 if(kind==='aim'){
  if(q.aim===source)return q.name+'，你先移開，我就考慮換目標。'
  if(q.hurt)return q.name+'已經受傷，誰會站出來掩護？'
  if(q.aim>=0)return q.name+'，先把瞄準'+publicSeats[q.aim].name+'的槍放下。'
  return ['我先盯住'+q.name+'，其他人繼續查。',q.name+'，現在換你解釋了。','我想看看誰會替'+q.name+'說話。'][variant]
 }
 if(kind==='guard')return source===target?'我還沒打算出局。':'我替'+q.name+'擋這一槍，別把它當成身分證明。'
 if(kind==='shoot')return q.hurt?'這一槍可能決定整局。':'我押這一槍。'
}
// Memory contains only public actions. Re-evaluate them from the observer's current knowledge.
let history13=[]
function save13(kind,s,j){
 history13=history13.filter(e=>R-e.r<4)
 history13.push({r:R,kind,s,j})
}
function trust13(i,s){
 let n=0
 for(const e of history13){
  if(e.s!==s||e.r>=R||R-e.r>=4)continue
  if(e.kind==='aim'&&e.j===i)n--
  if(e.kind==='accuse'&&knows(i,e.j,2))n+=P[i].a===P[e.j].a?-2:2
 }
 for(const e of combat){
  if(R-e.r>=4||e.b!==i)continue
  if(e.kind==='heal'||e.guard===s){if(e.guard===s||e.a===s)n+=2}
  else if(e.a===s)n-=2
 }
 return Math.max(-3,Math.min(3,n))
}
function suspicion13(i,j){
 if(!difficulty||!bot(i)||side(P[i])>=2)return 0
 let n=0
 for(const e of history13){
  if(e.s!==j||e.kind!=='aim'||R-e.r>=4||e.r===R&&P[j].aim===e.j)continue
  let decay=(4-(R-e.r))/4
  if(e.j===i)n+=1.4*decay
  else if(knows(i,e.j,2))n+=(P[e.j].a===P[i].a?1:-1)*.65*decay
 }
 return Math.max(-1.5,Math.min(1.5,n))
}
function broadcast13(i){
 if(!bot(i)||difficulty!==2||R<2||history13.some(e=>e.kind==='accuse'&&e.r===R&&bot(e.s)))return
 const threats=others(i).filter(x=>P[x].aim===i)
 if(!threats.length)return
 const bluff=Math.random()<.4
 const decoy=others(i).find(x=>!threats.includes(x)&&!P[x].pub[2]&&!P[x].gun&&!knows(i,x,2))
 const fake=bluff&&decoy!==undefined
 const j=fake?decoy:threats[0]
 const text='我懷疑'+names[j]+'，這個人值得再查一次。'
 save13('accuse',i,j)
 calls=liveCalls().filter(c=>c.s!==i)
 calls.unshift({s:i,j,r:R,k:'accuse'})
 remarks.unshift({s:i,r:R,call:'accuse',text})
 remarks.length=Math.min(12,remarks.length)
 analysisLog.unshift({round:R,actor:i,target:j,kind:fake?'虛張聲勢':'公開指認',why:fake?'被瞄準時，刻意把未確認的猜測說成線索矛盾，試圖轉移注意。':'請其他人查證正瞄準自己的玩家。',sub:false})
}

let calls=[]
function liveCalls(){
 return calls.filter(c=>c.r===R||c.r===R-1&&c.s>=t).filter(c=>!P[c.s].out&&!P[c.j].out)
}
function canCall(i){
 return !over&&!pending&&t===i&&!P[i].out&&!bot(i)&&!calls.some(c=>c.r===R&&c.s===i)
}
function speak(i,j,k){
 if(!canCall(i)||!['accuse','help','lower'].includes(k)||!Number.isInteger(j)||!P[j]||P[j].out)return false
 if(i===j&&k!=='help'||k==='lower'&&P[j].aim<0)return false
 const c={s:i,r:R,j,k}
 calls=liveCalls().filter(x=>x.s!==i)
 calls.unshift(c)
 if(k==="accuse")save13(k,i,j)
 const who=i===j?'我':names[j]
 let text=k==='accuse'?'我懷疑'+who+'，請再查一次。':k==='help'?'請掩護'+who+'，先別讓對方得手。':who+'，請移開瞄準'+names[P[j].aim]+'的槍！'
 remarks.unshift({r:R,s:i,text,call:k})
 // The reply uses public seats and aim directions only.
 const responders=others(i).filter(bot)
 const id=k!=='help'&&bot(j)?j:responders.find(x=>x!==j)??responders[0]
 if(id!==undefined){
  const aimed=P[j].aim
  const incoming=P.filter(p=>p.aim===j).length
  let reply
  if(k==='accuse')reply=id===j?(aimed===i?'你是因為被我瞄準，才指認我嗎？':'懷疑我可以，先說你手上有什麼證據。'):aimed===id?'我也被瞄準了，先把線索對一遍。':'我會自己查證，別急著下結論。'
  if(k==='help')reply=id===j?'謝謝提醒，我也得留意身後。':incoming?'看到槍口了，但我不能保證擋得住。':'現在沒人瞄準那個位置，先留意下一把槍。'
  if(k==='lower')reply=id===j?(aimed===i?'想讓我移開？先給我一個理由。':'我先盯著，還沒決定要不要開槍。'):'先別急著開槍，還有人沒說話。'
  remarks.unshift({r:R,s:id,text:reply,reply:true})
 }
 remarks.length=Math.min(12,remarks.length)
 return true
}

let remarks=[]
function say11(kind,source,target){
 if(!bot(source)||P[source].out)return
 const publicSeats=P.map((x,n)=>({name:names[n],aim:x.aim,hurt:x.wounded}))
 const line=remark11(kind,R,source,target,publicSeats,special)
 remarks.unshift({r:R,s:source,text:line})
 remarks.length=Math.min(remarks.length,12)
}

function ready(){return !over&&!P[t].out&&P[t].gun>0&&others(t).includes(P[t].aim)}
function inspect(j,k){if(over||P[t].out||blocking||!others(t).includes(j)||!unknown(t,j).includes(k))return;say11('inspect',t,j);recordAI(j,'調查');log(names[t]+' 調查了 '+names[j]+' 的一張檔案');seen[t][j][k]=true;remember(t,j,k);tone(730);if(!t&&!fast)privateView(j,k,true);else next()}
function aim(j,fresh=false){let p=P[t];if(over||p.out||!p.gun||!others(t).includes(j)||p.aim===j)return false;recordAI(j,'瞄準');p.aim=j;save13('aim',t,j);if(fresh)leak(p);log(names[t]+(fresh?' 拿起 '+p.gun+' 號槍並瞄準 ':' 瞄準 ')+'<b class='+(j===0?'red':'gold')+'>'+names[j]+'</b>');event('focus',t,j);if(bot(t))say11('aim',t,j);else say11('challenge',j,t);let actor=t;if(fresh&&actor)soundFX('pickup');if(!fast)queueMicrotask(()=>battle($('field'),$('p'+actor),$('p'+j),'focus',names[actor]+' → '+names[j]+'　鎖定',pace));return true}
let extraDraw=false,deck=[],offer=-1
const reaction=[0,7,13,21,22]
function discard(p){if(p.g>=0)deck.unshift(p.g);p.g=-1}
function targets(i,g){
let p=P[i],other=others(i)
if(g===11)return p.b&&p.wounded?[i]:[]
if(g===15)return p.pub[0]||p.pub[1]?[i]:[]
if(g===23)return [i]
return other.filter(j=>{let q=P[j]
if(g===8)return unknown(i,j).length
if(g===9)return q.g<0
if(g===10)return p.gun&&p.aim!==j
if(g===12)return q.wounded&&knows(i,j,2)&&q.b
if(g===14||g===18)return q.gun&&(g===14||!q.pub[2])
if([16,19,20].includes(g))return q.g>=0
if(g===17)return !q.pub[0]||!q.pub[1]
return g===1?!knows(i,j,2):g===2?q.aim>=0:g===3?[0,1].some(k=>!knows(i,j,k)):g===4?!!q.gun:g===5?q.g>=0:g===6?q.aim===i:false})}
function use(j){
 let i=t,p=P[i],g=p.g
 if(over||blocking||p.out||!targets(i,g).includes(j))return
 cue(i,g===6?i:j,g);discard(p);tone(820)
 log(names[i]+' 使用 '+gear[g]+(g===6?'，解除所有對自己的瞄準':' → '+names[j]))
 let q=P[j]
if(g===9)q.g=deck.pop()
if(g===10)aim(j)
if(g===11||g===12){q.wounded=false;combat.push({kind:'heal',r:R,a:i,b:j,item:g})}
if(g===14){drop(q);leak(q)}
if(g===15){let k=p.pub[1]?1:0;P.forEach((x,n)=>seen[n][i][k]=true);p.pub[k]=false}
if(g===16)notes[i].unshift("第 "+R+" 輪 · "+names[j]+" 曾持有 "+gear[q.g])
if(g===17)leak(q)
if(g===18)expose(j)
if(g===19){p.g=q.g;q.g=deck.pop()}
if(g===20){if([1,2,9,16].includes(q.g)){discard(q);log('電子裝備已封存')}else log('未找到電子器材')}
if(g===23){p.g=deck.pop();compareGear();return}
if(g===1||g===3||g===8){
 let ks=g===8?[rand(unknown(i,j))]:g===1?[2]:[0,1];ks.forEach(k=>seen[i][j][k]=true)
 ks.forEach(k=>remember(i,j,k))
 }else if(g===2)P[j].aim=-1
 else if(g===4)drop(P[j])
 else if(g===5)discard(P[j])
 else if(g===6)targets(i,g).forEach(x=>P[x].aim=-1)
}
function refill(){
 if(over||blocking||P[t].out||offer>=0)return
 let p=P[t];leak(p);compareGear(false)}
function compareGear(extra=true){let p=P[t];extraDraw=extra;offer=deck.pop()
 if(bot(t)||autoplay){let rank=[8,7,4,5,6,4,4,6,6,3,4,4,5,7,6,3,4,5,6,6,4,5,7,7];if(difficulty===2){
 let danger=others(t).some(j=>P[j].aim===t)
 if(p.job===2)for(let g of [0,13,22,6])rank[g]=0
 else if(danger){rank[0]=rank[22]=12;rank[6]=11;if(!p.gun)rank[13]=12}
 if(p.wounded)rank[11]=13
 if(p.gun)rank[13]=1
 if(side(p)<2&&targets(t,12).some(j=>intelFor(t,j).ally))rank[12]=10
 }
 keep(p.g<0||rank[offer]>=rank[p.g]);return}
 pending="pick"}
function keep(useNew){
 if(offer<0)return
 let p=P[t];if(useNew||p.g<0){discard(p);p.g=offer}else deck.unshift(offer)
 offer=-1;blocking=null;log(names[t]+' 完成補給');if(extraDraw){extraDraw=false;draw()}else next()
}
function canHelp(i,j){return P[i].g===7||P[i].g===21&&!P[j].gun}
function eliminate(j){
let q=P[j];q.out=true;q.pub.fill(true);discard(q);drop(q)
for(const p of P)if(p.aim===j)p.aim=-1
}
function hit(block,defender=P[t].aim){
if(!ready())return
blocking=null;let p=P[t],j=p.aim,q=P[j],gun=p.gun;drop(p);let actor=t,protection=block?gear[P[defender].g]:'';if(!fast)shotUntil=performance.now()+1150/pace
event(block?'safe':'hit',t,j);if(block){let g=P[defender].g;cue(defender,j,g,t);say11('guard',defender,j);combat.push({kind:'block',r:R,a:t,b:j,gun,guard:defender,item:g});if(g===22){drop(q);for(let x of P)if(x.aim===j)x.aim=-1}discard(P[defender]);log(names[defender]+' 使用 '+gear[g]+'，擋下 '+names[t]+' 對 '+names[j]+' 的射擊')}
else{
finish(t,j)
combat.push({kind:q.b?(q.wounded?'fall':'wound'):q.job===2?'bomb':'out',r:R,a:t,b:j,gun,final:winner>=0})
expose(j);q.wounded=true;drop(q)
if(!q.b||fallen===q.a)eliminate(j)
log(names[t]+' 命中 '+names[j]+'<br>'+tag(q)+' · '+(q.b?(q.out?'第二槍，失守':'第一槍，受傷'):q.job===2?'炸彈客觸發勝利':q.job===3?'叛徒淘汰':'淘汰'))
}
next()
}
function next(){
mode=''
if(winner<0){
let n=t+1
while(n<6&&P[n].out)n++
if(n<6)t=n
else if(R<12){R++;t=P.findIndex(p=>!p.out)}
else over=true
}else over=true
draw()
}
function ai(){if(over||paused||blocking||P[t].out)return;let i=t,p=P[i],a=others(i),uncertain=a.filter(j=>!knows(i,j,2))
let options=targets(i,p.g),threat=options.filter(x=>P[x].aim===i)
const hard=difficulty===2,job=side(p)
broadcast13(i)
const raw=bot(i)&&difficulty>0?liveCalls().filter(c=>c.s!==i):[]
const requests=raw.filter(c=>trust13(i,c.s)>=0).sort((a,b)=>trust13(i,b.s)-trust13(i,a.s))
for(const c of raw)if(c.k==='accuse'&&c.j!==i&&trust13(i,c.s)<0)
 explain(c.j,'保留判斷',names[c.s]+' 的歷次指認與我的情報不符，或曾威脅我。這次不採信。')
const investigate=j=>requests.some(c=>c.k==='accuse'&&c.j===j&&c.s!==i)
const rescue=j=>requests.some(c=>c.k==='help'&&c.j===P[j].aim&&c.j!==i&&job<2&&intelFor(i,c.j).ally&&!knownJob(i,c.j))
function explain(x,kind,why){
 analysisLog.unshift({round:R,actor:i,target:x,kind,why,sub:!bot(i)})
}
function choose(xs,score){
 if(!xs.length)return
 let top=Math.max(...xs.map(score))
 return rand(xs.filter(x=>score(x)===top))
}
if(hard&&options.length){
 let g=p.g,x,why
 let danger=j=>{
  let v=intelFor(i,j)
  if(v.ally&&job<2&&!v.threat&&!v.protect)return -20
  if(job===2&&v.threat)return -20
  return (rescue(j)?6:0)+(v.protect?12:0)+(v.threat?9:0)+weight(j)
 }
 if([1,3,8].includes(g)){
  x=choose(options,j=>{
   let v=intelFor(i,j)
   return (investigate(j)?3:0)+(v.risk?15:0)+(v.protect?10:0)+(v.threat?7:0)+(P[j].gun?3:0)+unknown(i,j).length
  })
  why='優先查證炸彈風險、槍口威脅與未明檔案。'
 }else if([2,4,14,18].includes(g)){
  x=choose(options.filter(j=>danger(j)>0||g===18&&danger(j)===0),danger)
  why='優先處理威脅首領或自己的持槍者。'
 }else if([5,16,17,19,20].includes(g)){
  x=choose(options.filter(j=>danger(j)>=0),danger)
  why='依公開行動與已知線索選擇對手。'
 }else if([9,12].includes(g)){
  let friends=options.filter(j=>intelFor(i,j).ally&&!knownJob(i,j)&&!intelFor(i,j).risk)
  if(job<2||job===3&&g===9)x=choose(friends,j=>Number(P[j].b)*3+Number(P[j].gun>0))
  why=job===3?'以支援表面盟友掩飾叛徒身分。':'優先支援已確認的己方首領與隊友。'
 }else if(g===10){
  x=choose(options.filter(j=>weight(j)>=(p.aim<0?1:weight(p.aim)+1)),weight)
  why='轉向更高威脅的目標，保留本輪行動。'
 }else if(g===6&&job!==2){x=options[0];why='解除所有指向自己的槍口。'}
 else if([11,15,23].includes(g))x=i
 if(x!==undefined){
  if(x!==i)explain(x,'裝備・'+gear[g],why)
  use(x)
 }
}else if(!hard&&options.length&&(difficulty!==0||Math.random()<.33)){
if([1,3,8,11,15,23].includes(p.g))use(rand(options))
else if([9,12].includes(p.g)){let allies=options.filter(x=>knows(i,x,2)&&P[x].a===p.a);if(allies.length)use(rand(allies))}
else if(p.g===10){let enemies=options.filter(x=>knows(i,x,2)&&P[x].a!==p.a&&P[x].b);if(enemies.length)use(rand(enemies))}
else if([14,17,18,19,20].includes(p.g))use(rand(threat.length?threat:options))
else if(p.g===16){let x=rand(options);use(x);if(reaction.includes(P[x].g)&&stock().length)uncertain=uncertain.filter(y=>y!==x);if(!uncertain.length)uncertain=a.filter(y=>!knows(i,y,2))}
else if(p.job!==2&&threat.length)use(rand(threat))
else if([4,5].includes(p.g)){let foes=options.filter(x=>knows(i,x,2)&&P[x].a!==p.a);if(foes.length)use(rand(foes))}
}
function weight(j){return evaluateSeat(i,j)[0]}
let best=Math.max(...a.map(weight)),j=rand(a.filter(x=>weight(x)===best))
if(hard&&job===2&&p.aim<0&&best<12&&!a.some(x=>P[x].aim===i)){
 // Threatening a known leader can provoke a retaliatory shot.
 let leader=rand(a.filter(x=>intelFor(i,x).boss))
 let fresh=!p.gun
 if(leader!==undefined&&(!fresh||take())){
  aim(leader,fresh)
  analysisLog[0].why='炸彈客佯攻已知首領，誘使對方陣營反擊。'
  next();return
 }
}
if(!p.job&&p.aim>=0&&knownJob(i,p.aim)===2){drop(p);log(names[i]+' 放下手槍，停止瞄準');next();return}
if(hard&&job<2&&R<12&&!a.some(x=>intelFor(i,x).protect||intelFor(i,x).threat)&&best<15){
 const suspect=a.find(x=>intelFor(i,x).knifeRisk)
 if(suspect!==undefined){inspect(suspect,rand(unknown(i,suspect)));return}
}
if(difficulty===2&&best<8){
 let risky=a.filter(x=>intelFor(i,x).risk&&(!intelFor(i,x).ally||intelFor(i,x).threat))
 if(risky.length){let x=rand(risky);inspect(x,rand(unknown(i,x)));return}
}
if(requests.length&&best<2&&p.aim<0&&R<12){
 const lead=requests.find(c=>c.k==='accuse'&&uncertain.includes(c.j)),who=lead?.j
 if(who!==undefined){
  inspect(who,rand(unknown(i,who)))
  analysisLog[0].why=trust13(i,lead.s)>0?names[lead.s]+' 曾提供可靠情報或掩護我，優先查證指認。':'有人公開指認，先私查未知檔案，不直接認定敵對。'
  return
 }
}
if(difficulty===0&&uncertain.length&&R<9&&Math.random()<.38){
 let x=rand(uncertain);inspect(x,rand(unknown(i,x)));return
}
if(p.aim>=0&&weight(p.aim)>0&&weight(p.aim)>=best-1){if(hard)explain(p.aim,'射擊',evaluateSeat(i,p.aim)[1]);fire();return}
if(p.job!==2&&p.g<0&&a.some(j=>P[j].aim===i)&&Math.random()<.32){refill();return}
if(best>0&&best<2&&p.aim<0&&unknown(i,j).length&&Math.random()<.72){inspect(j,rand(unknown(i,j)));return}
if(best>0&&p.aim!==j){let fresh=!p.gun;if(!fresh||take()){aim(j,fresh);next();return}}
if(!stock().length&&p.gun&&best<=0){drop(p);log(names[i]+' 歸還手槍');next();return}
if(!uncertain.length){let more=a.filter(x=>unknown(i,x).length);if(more.length){j=rand(more);inspect(j,rand(unknown(i,j)));return}refill();return}
j=rand(uncertain);inspect(j,rand(unknown(i,j)))}
let t=0,R=1,over=false,mode='',blocking=false,paused=false,winner=-1,reason='',fallen=-1,autoplay=false,pending='',queue=[],logs=[],fx=null,seq=0
const fast=true,draw=()=>{},tone=draw,soundFX=draw
deck=shuffle(gear.map((_,k)=>k))
let P=deal(),seen=P.map(()=>P.map(()=>[false,false,false])),notes=P.map(()=>[])
function event(kind,a,b){fx={kind,a,b,id:++seq}}
function log(text){logs.unshift('R'+R+'　'+text.replaceAll('<br>',' · ').replace(/<[^>]*>/g,''))}
function card(j,k){let p=P[j];return (k===2?who(p):['藍','紅'][p.c[k]]+'線索')+['',' ⚔',' ●炸',' ⚔●炸'][p.marks[k]]}
function remember(i,j,k){notes[i].unshift('R'+R+' · '+names[j]+' / '+'ABC'[P[j].order.indexOf(k)]+'　'+card(j,k))}
function fire(){
 say11('shoot',t,P[t].aim)
 let j=P[t].aim,q=P[j]
 queue=others(t).filter(i=>i!==j&&canHelp(i,j))
 if([0,22].includes(q.g)||q.g===13&&!q.gun)queue.unshift(j)
 respond()
}
function respond(){
 let j=P[t].aim
 while(queue.length){
 let i=queue[0]
 if(!bot(i)){pending='react';return}
 queue.shift()
 if(i===j?P[i].job!==2:side(P[i])<2&&knows(i,j,2)&&P[i].a===P[j].a&&!knownJob(i,j)){hit(true,i);return}
 }
 hit(false)
}
function actor(){return pending==='react'?queue[0]:t}
function act(i,a,j,k){
 if(over||i!==actor())return false
 let p=P[t],other=others(t).includes(j)
 if(a==='signal')return speak(i,j,k)
 if(pending==='react'){
 if(!['block','pass'].includes(a))return false
 queue.shift();pending='';if(a==='block')hit(true,i);else respond()
 }else if(pending==='pick'){
 if(!['new','old'].includes(a)||a==='old'&&p.g<0)return false
 pending='';keep(a==='new')
 }else if(a==='look'&&other&&[0,1,2].includes(k)&&unknown(t,j).includes(P[j].order[k]))inspect(j,P[j].order[k])
 else if(a==='aim'&&other&&p.aim!==j){let fresh=!p.gun;if(fresh&&!take(k===-1?undefined:k))return false;aim(j,fresh);next()}
 else if(a==='drop'&&p.gun){drop(p);log(names[t]+' 歸還手槍');next()}
 else if(a==='shoot'&&ready())fire()
 else if(a==='supply')refill()
 else if(a==='use'&&p.g>=0&&targets(i,p.g).includes(j))use(j)
 else return false
 return true
}
function step(){
 if(over)return
 if(pending){act(actor(),pending==='react'?'pass':'new');return}
 autoplay=true;ai();autoplay=false
}
let combat=[],partial=false,cues=[]
function cue(actor,target,item,shot=null){
 cues.push({id:(cues.at(-1)?.id||0)+1,actor,target,item,shot})
 if(cues.length>8)cues.shift()
}
let predictions=P.map(()=>P.map(()=>'')),analysisLog=[]
const labels=['','忠誠','變節','探長','主謀',...(special?['炸彈客','叛徒']:[])]
const identity=p=>p.job?teams[p.job]:who(p)
function locked(i,j){
 return i===j||over||P[i].out||P[j].out||(!special&&knows(i,j,2))||
 (knows(i,j,2)&&P[j].b)||P[j].order.every(k=>knows(i,j,k))
}
function predict(i,row){
 if(over||P[i].out||!Array.isArray(row)||row.length!==6)return false
 for(let j=0;j<6;j++)if(!labels.includes(row[j])||(locked(i,j)&&row[j]!==predictions[i][j]))return false
 predictions[i]=row.slice()
 return true
}
function report(i){
 let chosen=predictions[i],hit=0,count=0
 let actual=P.map((p,j)=>{
 let role=identity(p)
 if(chosen[j]){count++;if(chosen[j]===role)hit++}
 return role
 })
 const results=outcome().status
 return {winner,results,fallen,fallenSeat:fallen<0?-1:P.findIndex(p=>p.b&&p.a===fallen),cause:reason,status:results[i],hit,count,actual,combat:combat.map(x=>({...x})),partial,analysis:analysisLog.slice()}
}
function recordAI(j,kind){
 if(!bot(t)&&!autoplay)return
 let why
 if(kind==='調查'){
 let data=intelFor(t,j)
 why=difficulty===2&&data.knifeRisk?'已見兩把小刀，查證最後一張檔案。':difficulty===2&&data.risk?'已見兩枚炸彈，查證剩餘檔案。':!data.identified?'職務尚未確認，補查一張檔案。':'職務已知，繼續確認其他線索。'
 }else why=evaluateSeat(t,j)[1]
 analysisLog.unshift({round:R,actor:t,target:j,kind,why,sub:!bot(t)})
}

function view(i){
 let a=actor(),g=P[i].g
 return {canCall:canCall(i),calls:liveCalls().map(c=>({...c})),remarks:remarks.map(x=>({...x})),cues:cues.slice(),extraPick:a===i&&pending==="pick"&&extraDraw,guesses:predictions[i].slice(),locked:P.map((_,j)=>locked(i,j)),report:over?report(i):null,R,t,over,special,difficulty,fx,logs:logs.slice(0,60),notes:notes[i],free:stock(),g,goal:objective(P[i]),task:teams[side(P[i])],turn:!over&&a===i,waiting:!!pending,prompt:a===i?pending:'',offer:a===i&&pending==='pick'?offer:null,legal:!over&&t===i&&!pending&&g>=0?targets(i,g):[],result:over?(winner<0?'平手':(winner===4?'炸彈客與叛徒':teams[winner])+'獲勝 · '+reason):'',
 seats:P.map((p,j)=>({leaderHP:(over||knows(i,j,2))&&p.b?(p.out?0:p.wounded?1:2):null,out:p.out,gun:p.gun,aim:p.aim,hurt:p.wounded,has:p.g>=0,task:over?teams[side(p)]:null,cards:p.order.map(k=>over||knows(i,j,k)?{label:card(j,k),color:k===2?p.a:p.c[k],pub:p.pub[k]}:null)}))}
}
function snapshot(){return structuredClone({P,t,R,seen,notes,deck,offer,extraDraw,winner,reason,fallen,over,pending,queue,logs,fx,seq,predictions,analysisLog,combat,partial,cues,remarks,calls,history13})} 
if(saved){
 ;({P,t,R,seen,notes,deck,offer,extraDraw,winner,reason,fallen,over,pending,queue,logs,fx,seq,predictions,analysisLog,combat=[],partial=true,cues=[],remarks=[],calls=[],history13=[]}=saved)
 let inventory=deck.concat(P.map(q=>q.g),offer).filter(x=>x>=0)
 if(P.length!==6||!P[t]||!P[actor()]||inventory.length!==24||new Set(inventory).size!==24||inventory.some(x=>!gear[x])||!['','pick','react'].includes(pending)||(pending==='pick')!==(offer>=0))throw Error('invalid checkpoint')
}
function outcome(){
 if(!over)return null
 return {title:winner<0?'平手':(winner===4?'炸彈客與叛徒':teams[winner])+'獲勝',rounds:R,status:P.map(p=>winner<0?'draw':(winner===4?side(p)>=2:side(p)===winner)?'win':'loss')}
}
return {outcome,snapshot,predict,step,view,act,actor,ended:()=>over,pending:()=>pending}

}