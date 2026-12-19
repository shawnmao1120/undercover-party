'use strict'
const http=require('node:http'),crypto=require('node:crypto'),os=require('node:os'),game=require('./engine')
const html=require('node:fs').readFileSync(__dirname+'/index.html'),rooms=new Map(),port=Number(process.env.PORT||3080)
const packed29=require('node:zlib').gzipSync(html,{level:6})
const etag='"'+crypto.createHash('sha256').update(html).digest('hex')+'"'
const token=()=>crypto.randomBytes(24).toString('hex')
function assert(ok,msg){if(!ok)throw Error(msg)}
const grace=30000
const nick=(v,fallback)=>typeof v==='string'&&v.trim()?Array.from(v.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,12).join('')||fallback:fallback
function player(name,i,bot=false,avatar,pw){return {pw:typeof pw==='string'&&/^a([0-9]|[1-9][0-9]|1[01][0-9])f[0-7]$/.test(pw)?pw:'',avatar:Number.isInteger(avatar)&&avatar>=0&&avatar<4?avatar:i%4,name:bot?'電腦 '+(i+1):nick(name,'玩家 '+(i+1)),key:token(),bot,ready:bot||i===0,seen:Date.now()}}
function active(r){
 if(!r.started||r.g.finished())return -1
 let t=r.g.turn()
 if(r.config.individual)return t
 return t+2<r.slots.length&&r.count[t]%2?t+2:t
}
function newCup25(){return {games:0,rows:[]}}
function award25(cup,rank){
 cup.games++
 for(const {i,pts,rank:place} of rank){
  const row=cup.rows[i]??={i,games:0,wins:0,escapes:0,total:0}
  const win=place===1&&pts>0?1:0
  row.games++;row.wins+=win;row.escapes+=pts;row.total+=pts+2*win
 }
}
function snap25(s,hits=[],trail=[]){
 return {...(s.pools?{pools:s.pools.slice()}:{}),p:s.p.slice(),m:s.m,d:s.dir,w:s.w.slice(),types:{...s.types},hits,trail}
}
function best25(prev,round,title,steps){
 const captures=steps.reduce((n,f)=>n+f.hits.length,0)
 if(!steps.length||prev&&prev.captures>captures)return prev
 return {round,title,steps,captures}
}
function launch19(r){
 r.timeline31=[];r.moveAt30=0;r.span30=0;r.paused=false;r.best=null;r.bestRev=0
 r.stats=r.slots.map(()=>({slide:0,push:0,out:0,hit:0}))
 r.pilot=[]
 r.session29=crypto.randomUUID();r.assists29=r.slots.map(()=>0);r.match++;post(r,'第 '+r.match+' 局開始。');r.started=true;r.rev++;r.lastMove=r.rev;const delay=r.config.countdown?3000:0;r.startAt=Date.now()+delay;r.due=r.startAt+1350;arm(r,delay+1100)
}
function turns22(r,s){
 if(s.over)return []
 const left=s.acted.map((n,t)=>Math.min(s.round===1?2-n:4,s.p.slice(4*t,4*t+4).filter((v,k)=>v>=-1&&!s.done[4*t+k]).length))
 const counts=r.count.slice(),next=[]
 for(let t=s.team;left.some(x=>x>0);t=(t+1)%left.length){
  if(left[t]<=0)continue
  next.push(!r.config.individual&&t+2<r.slots.length&&counts[t]%2?t+2:t)
  left[t]--;counts[t]++
 }
 return next
}
function arm(r,delay=0){
 const i=active(r)
 r.deadline=i>=0&&!r.slots[i].bot&&r.config.seconds?Date.now()+delay+r.config.seconds*1000:0
}
function apply(r,q,expired=false){
 let t=r.g.turn(),oldRound=r.g.round()
 const seat=active(r)
 const before=r.g.state()
 r.g.act(t,q)
 const row=r.stats[seat]
 if(r.g.frames().some(f=>f.slidePath))r.pilot[q.k]=seat
 for(const f of r.g.frames()){
  if(f.slidePath){
   if(f.slide)row.slide++
   if(f.push)row.push++
   if(f.v===-2)row.out++
  }
  for(const [k] of f.hits||[])r.stats[r.pilot[k]].hit++
 }
 if(expired)r.g.say(['青焰','琥珀','紫晶','蒼藍'][t]+'隊逾時，由電腦代走一次。')
 const frames=r.g.frames()
 const start=frames.findIndex(f=>f.trail)
 if(start>=0){
  const first=frames[start].s
  const film=[snap25(start?frames[start-1].s:before),...frames.slice(start).map(f=>snap25(f.s,f.hits,f.trail))]
  const best=best25(r.best,first.round,first.card.split(' · ')[0],film)
  if(best!==r.best){r.best=best;r.bestRev=r.rev+1}
 }
 if(r.g.finished())award25(r.cup,r.g.standings())
 let animation=r.config.clock31===true&&frames.length?400:0
 r.timeline31=frames.map((f,i)=>{
  const at=animation,card=i===start?500:0,lock=f.target>=0&&f.target!==frames[i-1]?.target?330:0
  const motion=at+card+lock
  animation=motion+(f.hits?.length?1500:f.trail?255:155)
  return {at,card,lock,motion,end:animation,pitch:93+((r.rev*7+i*5)%14)}
 })
 const twilight=oldRound+1===(r.config.night??8)&&r.g.round()===oldRound+1?1640:0
 r.count[t]++
 arm(r,twilight+1100+animation)
 r.moveAt30=Date.now()
 r.span30=animation+twilight
 r.rev++;r.lastMove=r.rev;r.due=r.moveAt30+Math.max(1350,r.span30+160)
}
function post(r,body,i=-1){
 r.chat.push({id:++r.seq,i,name:i<0?'房間':r.slots[i].name,body})
 if(r.chat.length>50)r.chat.shift()
}
function resetRoom(r,cfg,capacity){
 const next=game(cfg,cfg.individual?capacity:2)
 r.paused=false;r.best=null;r.bestRev=0;r.config=cfg;r.g=next;r.started=false;r.startAt=0;r.deadline=r.due=r.lastMove=0
 r.slots.splice(capacity)
 while(r.slots.length<capacity)r.slots.push(null)
 r.slots.forEach((s,i)=>{if(s)s.ready=!i||s.bot})
 r.count=Array(capacity).fill(0);r.settingsRev=++r.rev
}
function command(q){
 const now=Date.now();let op=q.op
 if(op==='directory'){
  const list=[]
  for(const [code,r] of rooms){
   const c=r.config
   if(!c.listed||now-r.last>=grace||r.started&&r.g.finished())continue
   const seats=r.slots.filter(Boolean).length
   const watch=c.watch&&[...r.viewers.values()].filter(t=>now-t<=120000).length<8
   const join=!r.started&&seats<r.slots.length&&now-r.slots[0].seen<grace
   if(join||watch)list.push({code,seats,capacity:r.slots.length,individual:c.individual,mode:c.mode,advanced:!!c.advanced,...(c.night?{kits:!!c.kits,storms:!!c.storms,strain:c.strain??0,night:c.night,theme:c.theme??0,perks:!!c.perks}:{}),join,watch,started:r.started})
  }
  return {list}
 }
 if(op==='create'){
  assert(rooms.size<100,'測試房間已滿')
  let code;do{code=String(crypto.randomInt(100000,1000000))}while(rooms.has(code))
  const slots=Array([2,3,4].includes(q.capacity)?q.capacity:2).fill(null)
  q.config={...q.config,kits:q.config.kits??false,storms:q.config.storms??false,strain:q.config.strain??0,night:q.config.night??8,theme:q.config.theme??0,perks:q.config.perks??false,listed:q.config.listed===true,countdown:q.config.countdown===true,goal:q.config.goal===2?2:3,watch:q.config.watch===true,aiLevel:[0,1,2].includes(q.config.aiLevel)?q.config.aiLevel:1,individual:q.config.individual===true,seconds:[15,30,45,60,90].includes(q.config.seconds)?q.config.seconds:0}
  const g=game(q.config,q.config.individual?slots.length:2)
  if(q.fill===true)for(let i=1;i<slots.length;i++)slots[i]=player('',i,true)
  slots[0]=player(q.name,0,false,q.avatar,q.pw)
  rooms.set(code,{cup:newCup25(),viewers:new Map(),slots,config:q.config,g,rev:0,chat:[],seq:0,settingsRev:0,match:0,started:false,count:Array(slots.length).fill(0),last:now,due:0})
  post(rooms.get(code),'房間已建立，邀請朋友或加入電腦。')
  return {code,key:slots[0].key,seat:0}
 }
 const r=rooms.get(q.code)
 assert(r,'房間不存在或已關閉')
 const slots=r.slots
 if(q.publicOnly&&(op==='join'||op==='watch')){
  assert(r.config.listed&&now-r.last<grace&&(!r.started||!r.g.finished()),'公開房間已下架，請重新選房。')
  if(op==='join')assert(now-slots[0].seen<grace,'房主已離線，請重新選房。')
 }
 if(op==='watch'){
  assert(r.config.watch,'房主尚未開放觀戰')
  for(const [key,seen] of r.viewers)if(now-seen>120000)r.viewers.delete(key)
  assert(r.viewers.size<8,'觀戰席已滿')
  const key=token();r.viewers.set(key,now)
  return {code:q.code,key,seat:-1}
 }
 if(op==='join'){
  const i=slots.indexOf(null)
  assert(i>0&&!r.started,'房間已滿或已開始')
  slots[i]=player(q.name,i,false,q.avatar,q.pw);r.last=now;r.rev++
  post(r,slots[i].name+' 加入了房間。')
  return {code:q.code,key:slots[i].key,seat:i}
 }
 const seat=slots.findIndex(s=>s&&!s.bot&&s.key===q.key)
 const spectator=seat===-1&&r.viewers.has(q.key)&&r.config.watch
 assert(seat>=0||spectator,'座位已失效')
 if(spectator){
  assert(op==='state'||op==='leave','觀戰僅供觀看')
  if(op==='leave'){r.viewers.delete(q.key);return {}}
  r.viewers.set(q.key,now)
 }
 const me=slots[seat]
 if(!spectator){
  if(r.started&&now-me.seen>=grace&&!r.g.finished())post(r,me.name+' 已重新連線，恢復手動操作。')
  me.seen=r.last=now
  if(op==='heartbeat')return {ok:true}
 }
 const online=s=>!!s&&(s.bot||now-s.seen<grace)
 const canStart=()=>slots.every(s=>online(s)&&s.ready)
 const updates=()=>r.chat.filter(x=>x.id>(Number.isSafeInteger(q.since)?q.since:0))
 if(op==='chat'){
  const text=typeof q.text==='string'?q.text.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim():''
  assert(text&&text.length<=180,'訊息請輸入 1 至 180 個字元')
  assert(me.sent===undefined||now-me.sent>=550,'傳送太快，請稍後重試')
  me.sent=now;post(r,text,seat)
  return {messages:updates()}
 }
 if(op==='leave'){
  if(!seat)rooms.delete(q.code)
  else {post(r,me.name+' 離開房間。');slots[seat]=r.started?player('',seat,true):null;r.rev++}
  return {}
 }
 if(r.started&&now<r.startAt)assert(!['move','pause','kick'].includes(op),'開局倒數中')
 const canResume29=()=>r.paused&&!spectator&&seat>0&&now-slots[0].seen>=60000
 if(op==='pause'){
  assert((!seat||q.paused===false&&canResume29())&&r.started&&!r.g.finished(),'房主離線滿 60 秒後，玩家才可恢復對局')
  assert(q.match===r.match&&q.rev===r.rev&&q.paused===!r.paused,'對局已更新，請重試')
  if(q.paused){
   assert(!r.deadline||now<r.deadline,'行動已逾時，請稍後再試')
   r.stopped=now
  }else{
   if(r.deadline)r.deadline+=now-r.stopped
   r.due+=now-r.stopped
  }
  r.paused=q.paused;r.pauseRev=++r.rev;post(r,r.paused?'房主已暫停對局。':'對局已恢復。')
 }
 if(op==='resetCup'){
  assert(!seat&&!r.started&&q.rev===r.rev,'只有房主能在等待室重設積分')
  r.cup=newCup25();r.rev++;post(r,'新積分賽開始。')
 }
 if(r.paused)assert(!['move','kick'].includes(op),'請等房主恢復對局')
 if(!r.paused&&!spectator&&(op==='state'||op==='move')&&r.deadline&&now>=r.deadline){
  apply(r,r.g.robot(),true)
  op='state'
 }
 if(['configure','kick','abort','rematch'].includes(op)){
  assert(seat===0,'只有房主可管理房間')
  if(op==='configure'){
   assert(!r.started&&q.rev===r.rev,'房間已更新，請重新設定')
   assert([2,3,4].includes(q.capacity)&&[0,1,2].includes(q.aiLevel)&&[0,15,30,45,60,90].includes(q.seconds)&&typeof q.individual==='boolean'&&typeof q.torch==='boolean','設定值無效')
   assert(!slots.slice(q.capacity).some(s=>s&&!s.bot),'縮減的座位仍有玩家，請先請他離開或移除')
   const {aiLevel,seconds,individual,torch}=q
   const {goal=r.config.goal,watch=r.config.watch}=q
   assert([2,3].includes(goal)&&typeof watch==='boolean','房間規則無效')
   const {listed=r.config.listed}=q
   assert(typeof listed==='boolean','請選擇房間是否公開')
   const next={...r.config,kits:q.kits??r.config.kits??false,storms:q.storms??r.config.storms??false,strain:q.strain??r.config.strain??0,night:q.night??r.config.night??8,theme:q.theme??r.config.theme??0,perks:q.perks??r.config.perks??false,aiLevel,seconds,individual,torch,goal,watch,listed}
   if(q.map!=null){
    assert([0,1].includes(q.map.mode)&&typeof q.map.advanced==='boolean'&&Array.isArray(q.map.tiles),'地圖格式無效')
    next.tiles=q.map.tiles.map(({v,t,d})=>({v,t,d}))
    next.mode=q.map.mode;next.advanced=q.map.advanced
   }
   resetRoom(r,next,q.capacity)
   if(q.fill===true)slots.forEach((s,i)=>{if(!s)slots[i]=player('',i,true)})
   if(!watch)r.viewers.clear()
   post(r,'房主調整了設定，請重新準備。')
  }else if(op==='kick'){
   assert(Number.isInteger(q.i)&&q.i>0&&slots[q.i]&&!slots[q.i].bot&&q.rev===r.rev,'座位或局面已更新，請重新選擇')
   assert(!r.started||!r.g.finished(),'請先返回房間')
   post(r,slots[q.i].name+' 已被房主移除。')
   slots[q.i]=r.started?player('',q.i,true):null
   if(active(r)===q.i){r.deadline=0;r.due=now+1350}
   r.rev++
  }else{
   assert(r.started&&q.match===r.match,'這局已經結束')
   assert(r.g.finished()===(op==='rematch'),'對局狀態已變更')
   const quick=op==='rematch'&&q.quick===true&&slots.every(online)
   resetRoom(r,r.config,slots.length)
   if(quick){slots.forEach(s=>s.ready=true);launch19(r)}
   else
   post(r,op==='abort'?'房主提前結束對局，本局不計勝負。':'原房再戰，請重新準備。')
  }
 }else if(op==='ready'){
  assert(q.rev===undefined||q.rev===-1||q.rev>=r.settingsRev,'房主已調整設定，請再次準備')
  assert(seat>0&&!r.started,'目前不能變更準備狀態')
  if(me.ready!==!!q.ready){me.ready=!!q.ready;r.rev++}
 }else if(op==='bot'){
  assert(!seat&&!r.started&&Number.isInteger(q.i)&&q.i>0&&q.i<slots.length,'限房主在開始前設定')
  assert(!slots[q.i]||slots[q.i].bot,'該座位已有玩家')
  slots[q.i]=q.add?player('',q.i,true):null;r.rev++
 }else if(op==='start'){
  assert(q.rev==null||q.rev<0||q.rev===r.rev,'房間已更新，請重新確認')
  assert(!seat&&!r.started&&canStart(),'請等待所有座位到齊並準備')
  launch19(r)
 }else if(op==='move'){
  assert(q.rev===r.rev,'局面已更新，請重新選擇')
  assert(active(r)===seat,'尚未輪到你的座位')
  apply(r,q)
 }else if(!r.paused&&!spectator&&op==='state'&&active(r)>=0&&now>=r.due){
  const s=slots[active(r)]
  if(s.bot||!online(s)){
   const i=active(r)
   apply(r,r.g.robot())
   if(!s.bot){
    r.assists29[i]++
    post(r,s.name+' 斷線，電腦已代走第 '+r.assists29[i]+' 次。')
   }
  }
 }
 let reply={rescue:!!canResume29(),countdown:r.started?Math.max(0,r.startAt-Date.now()):0,onlyPause:r.pauseRev===r.rev&&q.rev===r.rev-1,paused:!!r.paused,spectators:[...r.viewers.values()].filter(t=>now-t<grace).length,match:r.match,messages:spectator?[]:updates(),remaining:r.deadline?Math.max(0,r.deadline-(r.paused?r.stopped:Date.now())):null,rev:r.rev,started:r.started,canStart:canStart(),active:active(r),slots:slots.map(s=>s&&({name:s.name,avatar:s.avatar,pw:s.pw,bot:s.bot,ready:s.ready,online:online(s),auto:r.started&&!online(s)}))}
 if(q.rev!==r.rev){
  reply.cup=JSON.parse(JSON.stringify(r.cup))
  if(r.best&&(q.rev==null||q.rev<r.bestRev))reply.clip=r.best
  if(q.rev===-1||q.rev<r.settingsRev)reply.config=r.config
  if(r.started){reply.session29=r.session29;reply.assists29=r.assists29.slice();reply.state=r.g.state();reply.order=turns22(r,reply.state);reply.stats=r.stats.map(s=>({...s}));if(q.rev===r.rev-1&&r.lastMove===r.rev){
    reply.frames=r.g.frames();reply.timeline31=r.timeline31
    reply.elapsed30=Math.max(0,Date.now()-(r.moveAt30||Date.now()))
    reply.span30=r.span30||0
   }}
 }
 return reply
}
setInterval(()=>{for(let [id,r] of rooms)if(Date.now()-r.last>7200000)rooms.delete(id)},60000).unref()
module.exports=command
async function handle26(req,res){
 if(req.method==='GET'&&req.url==='/health'){res.end('OK');return}
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 if(req.method==='GET'&&['/','/index.html'].includes(req.url.split('?')[0])){res.setHeader('Content-Type','text/html;charset=utf-8');res.setHeader('Cache-Control','private,no-cache');const gzip=(req.headers['accept-encoding']||'').split(',').some(v=>/^gzip$/i.test(v.trim())||/^gzip\s*;\s*q=(?:1(?:\.0+)?|0\.\d*[1-9]\d*)$/i.test(v.trim()))
 const tag=gzip?etag.slice(0,-1)+'-gz"':etag
 res.setHeader('Vary','Accept-Encoding');res.setHeader('ETag',tag)
 if(req.headers['if-none-match']===tag){res.writeHead(304);return res.end()}
 if(gzip)res.setHeader('Content-Encoding','gzip')
 return res.end(gzip?packed29:html)}
 res.setHeader('Content-Type','application/json;charset=utf-8')
 if(req.method!=='POST'||req.url!=='/api'||req.headers['content-type']!=='application/json'){res.writeHead(404);return res.end('{}')}
 try{
  let data='';req.setEncoding('utf8')
  for await(const chunk of req){data+=chunk;assert(data.length<=6000,'資料過大')}
  res.end(JSON.stringify(command(JSON.parse(data))))
 }catch(err){res.writeHead(400);res.end(JSON.stringify({error:/^[\u4e00-\u9fff]/.test(err.message)?err.message:'無效操作'}))}
}
function http23(){return http.createServer(handle26)}
module.exports.http23=http23
module.exports.mount26=function(prefix='/ember-keep'){
 assert(/^[/][a-zA-Z0-9_-]+(?:[/][a-zA-Z0-9_-]+)*$/.test(prefix))
 return (req,res,next)=>{
  const url=req.url,path=url.split('?')[0]
  if(path===prefix){res.writeHead(308,{Location:prefix+'/'+url.slice(prefix.length)});return res.end()}
  if(!path.startsWith(prefix+'/'))return next?next():false
  req.url=url.slice(prefix.length)
  return handle26(req,res).finally(()=>{req.url=url})
 }
}
if(require.main===module)http23().listen(port,'0.0.0.0',()=>{
 console.log('Ember Keep RC 1.0  http://localhost:'+port)
 try{for(const list of Object.values(os.networkInterfaces()))for(const a of list)if(a.family==='IPv4'&&!a.internal)console.log('LAN  http://'+a.address+':'+port)}catch{}
})
