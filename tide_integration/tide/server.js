'use strict'
const http=require('node:http'), crypto=require('node:crypto'),fs=require('node:fs')
const makeGame=require('./engine')
const html=fs.readFileSync(__dirname+'/index.html')
const {gzipSync}=require('node:zlib')
const compressed=gzipSync(html,{level:9})
const etag='W/"'+crypto.createHash('sha256').update(html).digest('hex').slice(0,20)+'"'
const mount='/party-world/tide/'
function listed(r){
 return !!(r.listing&&!r.game&&!r.sleeping&&r.list[r.host]?.online&&r.list.length<r.size)
}
function directory(){
 return [...rooms.values()].filter(listed).map(r=>{
  const h=r.list[r.host]
  return {id:r.listing,host:h.name,avatar:h.avatar,count:r.list.length,size:r.size,time:r.time,fill:r.fill,limit:r.limit,rounds:r.rounds,cuts:r.cuts}
 }).sort((a,b)=>b.count-a.count)
}
function summary(){
 const active=[...rooms.values()].filter(r=>!r.sleeping&&r.list.some(m=>!m.ai&&m.online))
 return {id:'tide-totems',version:'1.1.0',entry:mount,waiting:active.filter(r=>!r.game).length,
 joinable:active.filter(listed).length,playing:active.filter(r=>r.game).length}
}
function reply(req,res,body,zip){
 res.setHeader('Vary','Accept-Encoding')
 if(zip&&/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/i.test(req.headers['accept-encoding']||'')){
  res.setHeader('Content-Encoding','gzip')
  body=zip===true?gzipSync(body,{level:3}):zip
 }
 res.setHeader('Content-Length',Buffer.byteLength(body))
 res.end(body)
}
const rooms=new Map()
const path=require('node:path')
const folder=path.resolve(process.env.TIDE_DATA_DIR||path.join(__dirname,'.tide-private'))
const file=code=>path.join(folder,code+'.json')
const saved=new Map()
const TTL=3600000
fs.mkdirSync(folder,{recursive:true,mode:0o700})
function checkpoint(r){
 const before=saved.get(r.code)
 if(before&&r.v===before.version&&r.active-before.active<30000)return
 const target=file(r.code)
 const snapshot={...r,game:r.game?.exportState()||null,elapsed:r.sleeping?r.elapsed:(Date.now()-r.since||0),format:19}
 fs.writeFileSync(target+'.tmp',JSON.stringify(snapshot),{mode:0o600})
 fs.renameSync(target+'.tmp',target)
 saved.set(r.code,{version:r.v,active:r.active})
}
function discard(code){
 fs.rmSync(file(code),{force:true})
 saved.delete(code);rooms.delete(code)
}
for(const name of fs.readdirSync(folder)){
 if(!/^[A-F0-9]{6}\.json$/.test(name))continue
 try{
  const r=JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))
  if(![18,19].includes(r.format)||name!==r.code+'.json'||!r.list[r.host])throw Error()
  if(Date.now()-r.active>TTL){discard(r.code);continue}
  r.first??="rotate";r.watch??=null
  if(r.game)r.game=makeGame(r.list.map(m=>m.name),r.limit,r.cuts,r.level,r.rounds,r.game,r.first)
  r.sleeping=true;r.v++;r.votes=[]
  for(const m of r.list)if(!m.ai){m.online=false;m.ready=false;m.substitute=false}
  rooms.set(r.code,r)
 }catch{console.warn('略過無法讀取的存檔',name)}
}
function wake(r){
 if(!r.sleeping)return
 r.sleeping=false
 const now=Date.now()
 for(const m of r.list){m.seen=now;m.autoAt=now}
 r.since=now-r.elapsed
 if(r.game&&!r.game.done()){
  if(r.time)r.since=Math.max(r.since,now-r.time*1000+5000)
  r.since=Math.max(r.since,now-(r.time?r.time*1000:0))
 }
 r.v++
}

function check(ok,msg='動作無效，請再試一次'){if(!ok)throw Error(msg)}
const seatKey=()=>crypto.randomBytes(8).toString('hex').toUpperCase()
const member=(name,ai=false)=>({key:ai?null:seatKey(),name,ai,auto:false,avatar:0,token:ai?'':crypto.randomUUID(),ready:ai,seen:Date.now(),online:true})
function resetSeats(r){
 r.setup=(r.setup||0)+1
 for(const m of r.list){m.ready=false;m.auto=false;delete m.receipt}
}
function lobby(r){
 const owner=r.list[r.host]
 r.game=null;r.watch=null;r.votes=[]
 r.list=r.list.filter(m=>!m.ai)
 r.host=r.list.indexOf(owner)
 r.listing=r.listed?crypto.randomUUID():null
 resetSeats(r);r.v++
}
function options(r,b){
 check([2,3,4].includes(b.size)&&b.size>=r.list.length,'請確認座位數')
 check([0,15,20,30].includes(b.limit)&&[0,15,30,45,60,90].includes(b.time))
 const rounds=b.rounds===undefined?5:b.rounds
 check([3,5,7].includes(rounds),'積分制可選 3、5 或 7 輪')
 const cuts=b.cuts===undefined?2:b.cuts
 check(Number.isInteger(cuts)&&cuts>=0&&cuts<=5,"淘汰牌限 0～5 張")
 const level=b.level===undefined?1:b.level
 check([0,1,2].includes(level),"難度無效")
 const first=b.first===undefined?'rotate':b.first
 check(['rotate','random','trailing'].includes(first),'先手規則無效')
 check(b.listed===undefined||typeof b.listed==='boolean','公開設定無效')
 const next={listed:b.listed??!!r.listed,first,rounds,level,cuts,size:b.size,limit:b.limit,time:b.time,fill:!!b.fill}
 if(Object.keys(next).every(key=>r[key]===next[key]))return
 Object.assign(r,next)
 lobby(r)
}
function update(r){
 r.v++;r.since=Date.now()
}
function startMatch(r){
 r.listing=null
 r.votes=[]
 for(const m of r.list){m.auto=false;delete m.receipt}
 r.game=makeGame(r.list.map(m=>m.name),r.limit,r.cuts,r.level,r.rounds,null,r.first);update(r);r.since+=3000
}
function checkVotes(r){
 const humans=r.list.filter(m=>!m.ai)
 if(humans.length&&r.votes.length&&humans.every(m=>m.online&&r.votes.includes(m.name)))startMatch(r)
}
function timing(r){
 const ms=r.game&&!r.game.done()&&r.time?Math.max(0,r.since+r.time*1000-Date.now()):null
 return {launch:r.game?Math.max(0,r.since-Date.now()):0,ms,left:ms===null?null:Math.ceil(ms/1000)}
}
function snapshot(r,p){
 let g=r.game?.view(p)
 return {listed:!!r.listed,receipt:r.list[p]?.receipt,setup:r.setup||0,first:r.first,viewing:!!r.watch,watchCode:p===r.host?r.watch:undefined,rounds:r.rounds,chat:r.chat,votes:r.votes,code:r.code,v:r.v,me:p,host:r.host,level:r.level,cuts:r.cuts,size:r.size,time:r.time,fill:r.fill,limit:r.limit,
 list:r.list.map(({name,ai,ready,online,auto,substitute=false,avatar})=>({name,ai,ready,online,auto,substitute,avatar})),
 ...timing(r),g}
}
function request(b){
 let r=rooms.get(b.code),op=b.op
 if(op==='observe'){
  check(typeof b.ticket==='string'&&/^[A-F0-9]{12}$/.test(b.ticket),'請輸入 12 碼觀戰碼')
  const table=[...rooms.values()].find(x=>x.watch===b.ticket)
  check(table&&table.game&&!table.sleeping,'觀戰尚未開放或已結束')
  if(b.v===table.v)return {same:true}
  const {turn,round,row,removed,tide,points,last,revealed,finished,scores,journal}=table.game.view(-1)
  return {v:table.v,turn,round,row,removed,tide,points,last,revealed,finished,scores,steps:journal[round-1].length,
    players:table.list.map(m=>m.name),limit:table.limit,rounds:table.rounds}
 }
 if(op==='create'||op==='join'){
  check(typeof b.name==='string'&&/^[\p{L}\p{N}_]{1,5}$/u.test(b.name),'暱稱限 1～5 個中英文字、數字或底線')
  const m=member(b.name)
  m.avatar=b.avatar===undefined?0:b.avatar
  check((Number.isInteger(m.avatar)&&m.avatar>=0&&m.avatar<8)||(typeof m.avatar==='string'&&/^a(?:[0-9]|[1-9][0-9]|1[01][0-9])f[0-7]$/.test(m.avatar)),'頭像無效')
  if(op==='create'){
   check(rooms.size<250,'房間已滿')
   let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code))
   r={chat:[],seq:0,code,list:[m],host:0,v:0};options(r,b);rooms.set(code,r)
  }else{
   if(b.listing!==undefined){
    r=[...rooms.values()].find(x=>listed(x)&&x.listing===b.listing)
    check(r,'房間已滿、已開始或設定變更，請返回大廳重新選擇')
   }
   check(r,'找不到房間');check(!r.game&&r.list.length<r.size,'遊戲已開始或滿座')
   check(!r.list.some(x=>x.name===b.name),'暱稱已使用')
   wake(r);r.list.push(m);r.v++
  }
  r.active=Date.now();return {...snapshot(r,r.list.indexOf(m)),token:m.token,key:m.key}
 }
 check(r,'房間已關閉')
 if(op==='recover'){
  const seat=r.list.findIndex(x=>!x.ai&&x.key&&x.key===b.key)
  check(seat>=0,'接手碼錯誤或已失效')
  wake(r);const player=r.list[seat]
  player.key=seatKey();player.token=crypto.randomUUID()
  player.seen=r.active=Date.now();player.online=true;player.substitute=false;player.auto=false;r.v++
  return {...snapshot(r,seat),token:player.token,key:player.key}
 }
 const p=r.list.findIndex(m=>!m.ai&&m.token===b.token)
 check(p>=0,'座位已失效')
 wake(r);const m=r.list[p],host=p===r.host
 r.active=m.seen=Date.now()
 if(!m.online){m.online=true;m.substitute=false;r.v++}
 if(op==='sync')return !b.full&&b.v===r.v?{same:true,...timing(r)}:snapshot(r,p)
 if(op==='leave'){
  if(r.game){r.votes=r.votes.filter(n=>n!==m.name);m.ai=true;m.auto=false;m.substitute=false;m.token='';m.online=true}
  else {r.list.splice(p,1);if(p<r.host)r.host--;resetSeats(r)}
  if(host)r.watch=null
  if(host)r.host=r.list.findIndex(x=>!x.ai&&x.online)
  if(r.host<0)r.host=r.list.findIndex(x=>!x.ai)
  if(r.host<0)discard(r.code)
  checkVotes(r);r.v++;return {leftRoom:true}
 }
 if(op==='chat'||op==='react'){
  const sticker=op==='react'
  if(sticker){
   check(Number.isInteger(b.icon)&&b.icon>=0&&b.icon<6,'表情無效')
   b.text=['👏','😂','😱','😭','🔥','🤝'][b.icon]
  }
  check(typeof b.text==='string','無效訊息')
  const text=b.text.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim()
  check(text&&[...text].length<=80,'請輸入 1～80 字')
  check(!m.sent||Date.now()-m.sent>=650,'請稍後再傳')
  m.sent=Date.now()
  r.chat.push({id:++r.seq,name:m.name,text,sticker})
  if(r.chat.length>40)r.chat.shift()
  r.v++
 }
 else if(op==='vote'){
  check(r.game&&r.game.rev()===b.rev&&r.game.view(p).finished&&typeof b.yes==='boolean','僅限終局投票')
  r.votes=r.votes.filter(n=>n!==m.name)
  if(b.yes)r.votes.push(m.name)
  r.v++;checkVotes(r)
 }
 else if(op==='ready'){check(!r.game&&!host);check(b.setup==null||b.setup===(r.setup||0),'規則或座位已更改，請重新確認');m.ready=!!b.ready;r.v++}
 else if(op==='auto'){
  check(r.game&&!r.game.done()&&typeof b.active==='boolean','此時無法切換託管')
  if(m.auto!==b.active){m.auto=b.active;m.autoAt=Date.now();r.v++}
 }
 else if(op==='play'){
  if(b.actionId!=null){
   check(typeof b.actionId==='string'&&/^[a-zA-Z0-9_-]{8,64}$/.test(b.actionId),'出牌編號無效')
   if(m.receipt?.id===b.actionId){
    check(b.rev===m.receipt.rev&&b.k===m.receipt.k&&b.i===m.receipt.i,'出牌內容不一致')
    return snapshot(r,p)
   }
  }
  check(Date.now()>=r.since,'倒數結束後才能出牌')
  check(!m.auto,'請先取消託管')
  check(r.game&&b.rev===r.game.rev(),'棋盤已更新，請重新選擇')
  check(r.game.turn()===p,'請等候自己的回合')
  const late=!r.game.done()&&r.time&&Date.now()-r.since>=r.time*1000
  if(late){
   r.game.bot('逾時');update(r)
  }else{r.game.play(p,b.k,b.i);update(r)}
  if(b.actionId)m.receipt={id:b.actionId,rev:b.rev,k:b.k,i:b.i,late:!!late}
 }else{
  check(host,'僅限房主')
  if(op==='watch'){
   check(r.game&&typeof b.enabled==='boolean','開局後才能開放觀戰')
   r.watch=b.enabled?crypto.randomBytes(6).toString('hex').toUpperCase():null
   r.v++
  }
  else if(op==='settings'){check(!r.game);options(r,b)}
  else if(op==='swap'){
   check(!r.game&&b.expected===r.v,'座位已變動，請再試一次')
   const i=b.index,j=i-1
   check(Number.isInteger(i)&&j>=0&&i<r.list.length,'請選擇已入座的玩家')
   const owner=r.list[r.host]
   ;[r.list[i],r.list[j]]=[r.list[j],r.list[i]]
   r.host=r.list.indexOf(owner)
   r.setup=(r.setup||0)+1;r.list.forEach(x=>x.ready=false);r.v++
   return snapshot(r,r.host)
  }
  else if(op==='kick'){
   check(b.expected===r.v,'席位已更新');check(!r.game&&Number.isInteger(b.p)&&r.list[b.p]&&!r.list[b.p].online&&b.p!==p)
   r.list.splice(b.p,1);if(b.p<p)r.host--;resetSeats(r);r.v++
  }
  else if(op==='start'){
   check(b.setup==null||b.setup===r.setup,'座位或規則已變更，請重新確認')
   check(!r.game&&r.list.every((x,i)=>x.online&&(i===p||x.ready)),'請等待所有玩家上線並準備')
   check(r.fill||r.list.length===r.size,'尚有空位，請等候玩家或啟用 AI 補位')
   while(r.list.length<r.size)r.list.push(member(['阿浪','小葵','星野','海螺','青鳥','泡泡','白鯨'].find(n=>!r.list.some(m=>m.name===n)),true))
   for(const m of r.list)if(m.ai)m.avatar=[0,1,2,3,4,5,6,7].find(i=>!r.list.some(q=>q!==m&&q.avatar===i))
   startMatch(r)
  }
  else if(op==='next'){check(r.game&&r.game.rev()===b.rev);r.game.next();update(r)}
  else if(op==='back'){
   check(r.game&&(b.rev==null||b.rev===r.game.rev()),'棋盤已更新，請重新確認是否返回等候室')
   lobby(r);return snapshot(r,r.host)
  }
  else check(false)
 }
 return snapshot(r,p)
}
setInterval(()=>{
 let now=Date.now()
 for(const r of rooms.values()){
  if(now-r.active>TTL){discard(r.code);continue}
  if(r.sleeping)continue
  try{
  for(let m of r.list)if(!m.ai&&m.online&&now-m.seen>12000){m.online=false;m.ready=false;r.votes=r.votes.filter(n=>n!==m.name);r.v++}
  for(const m of r.list)if(!m.ai&&!m.online&&!m.substitute&&now-m.seen>=30000){m.substitute=true;r.v++}
  const h=r.list[r.host]
  if(!h.online&&now-h.seen>30000){
   let n=r.list.findIndex(m=>!m.ai&&m.online)
   if(n>=0){r.watch=null;r.host=n;r.v++}
  }
  if(!r.game||r.game.done())continue
  if(!r.list.some(x=>!x.ai&&x.online)){
   r.elapsed=now-r.since;r.sleeping=true;r.v++
   continue
  }
  let m=r.list[r.game.turn()],age=now-r.since
  if((m.auto&&age>=1300&&now-m.autoAt>=1300)||(m.ai&&age>=1100)||(!m.online&&now-m.seen>=30000&&age>1200)||(r.time&&age>=r.time*1000)){
   r.game.bot(m.ai?'AI':m.auto?'託管':m.substitute?'離線代打':'逾時');update(r)
  }
  }finally{try{checkpoint(r)}catch(e){console.error('無法保存房間',e.code)}}
 }
},250).unref()
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 const [route]=req.url.split('?')
 if(req.method==='GET'&&route===mount.slice(0,-1)){
  res.writeHead(308,{Location:mount+req.url.slice(route.length)});return res.end()
 }
 const local=route.startsWith(mount)?'/'+route.slice(mount.length):route
 if(req.method==='GET'&&local==='/'){
  res.setHeader('Cache-Control','private, no-cache')
  res.setHeader('ETag',etag)
  res.setHeader('Vary','Accept-Encoding')
  if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}
  res.setHeader('Content-Type','text/html; charset=utf-8');return reply(req,res,html,compressed)
 }
 if(req.method==='GET'&&local==='/hub'){
  const body=JSON.stringify({...summary(),tables:directory()})
  const tag='W/"'+crypto.createHash('sha256').update(body).digest('hex').slice(0,24)+'"'
  res.setHeader('Cache-Control','private, no-cache')
  res.setHeader('ETag',tag)
  res.setHeader('Vary','Accept-Encoding')
  if(req.headers['if-none-match']===tag){res.writeHead(304);return res.end()}
  res.setHeader('Content-Type','application/json; charset=utf-8')
  return reply(req,res,body,body.length>750)
 }
 if(req.method==='GET'&&local==='/rooms'){
  res.setHeader('Content-Type','application/json; charset=utf-8')
  const data=JSON.stringify(directory())
  return reply(req,res,data,data.length>750)
 }
 if(req.method==='GET'&&/^\/faces\/(?:[0-9]|[1-9][0-9]|1[01][0-9])\.webp$/.test(local)){
  res.setHeader('Content-Type','image/webp')
  res.setHeader('Cache-Control','public, max-age=86400')
  return fs.createReadStream(path.join(__dirname,local)).on('error',()=>{res.statusCode=404;res.end()}).pipe(res)
 }
 if(req.method==='GET'&&local==='/status'){
  res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(JSON.stringify(summary()))
 }
 if(req.method!=='POST'||local!=='/api'||req.headers['content-type']!=='application/json'){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','application/json')
 try{
  req.setEncoding('utf8');let data='';for await(let c of req){data+=c;check(data.length<3000)}
  const b=JSON.parse(data),out=request(b)
  const changed=b.op!=='observe'&&rooms.get(out.code||b.code)
  if(changed)checkpoint(changed)
  if(!b.full&&b.light&&out.g&&!out.token&&out.g.rev===b.rev&&b.seat===out.me){
   out.keep=out.g.rev;delete out.g
  }else if(!b.full&&out.g&&!out.token&&b.seat===out.me&&b.tail?.round===out.g.round){
   const g=out.g,n=b.tail.n,events=g.journal.at(-1)
   if(Number.isInteger(n)&&n>=0&&n<events.length&&g.rev-b.rev===events.length-n){
    out.patch={base:b.rev,n,events:events.slice(n)}
    delete g.journal;delete g.openings;delete g.starters
   }
  }
  const body=JSON.stringify(out)
  reply(req,res,body,!out.token&&!out.watchCode&&body.length>750)
 }catch(e){res.end(JSON.stringify({error:e.code?'儲存異常，請房主檢查磁碟空間和權限':e.message}))}
}).listen(Number(process.env.PORT)||3090,'0.0.0.0',()=>console.log('潮汐圖騰 http://localhost:'+(process.env.PORT||3090)))
try{
for(const group of Object.values(require('node:os').networkInterfaces())){
 for(const ip of group)if(ip.family==='IPv4'&&!ip.internal)console.log('同網路邀請網址 http://'+ip.address+':'+(process.env.PORT||3090))
}
}catch{console.log('請以房主區域網路 IPv4 地址取代 localhost 供朋友連線')}
