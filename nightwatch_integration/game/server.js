const {basePath}=require('./routes')
const base=basePath(process.env.NW_BASE_PATH)
const {available,directory,validName,validAvatar}=require('./directory')
const plan=require('./clock')
const standings=require('./standings')
const chat=require('./chat')
const {refresh,hostIndex}=require('./presence')
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),make=require('./game')
const rooms=new Map(),id=()=>crypto.randomBytes(24).toString('hex')
const {load,save,remove,ttl}=require('./storage')
load(rooms,make)
for(const r of rooms.values())if(standings.settle(r))save(r)
function schedule(r){
 standings.settle(r)
 clearTimeout(r.timer)
 const delay=plan(r)
 if(r.hold||!r.g||r.g.ended()){r.until=0;r.autoUntil=0;return}

 r.until=Date.now()+delay
 const fast=r.list[r.g.actor()].autoPlay===true&&!r.list[r.g.actor()].bot
 const wait=fast?Math.min(delay,1800):delay
 r.autoUntil=fast?Date.now()+wait:0
 r.timer=setTimeout(()=>{r.g.step();r.v++;schedule(r);save(r)},wait)
}
function playerView18(r,i){
 const g=r.g?.view(i)
 if(g&&r.list[i].autoPlay&&!g.over){g.turn=false;g.prompt='';g.offer=null;g.extraPick=false;g.legal=[];g.canCall=false}
 return g
}
function api(b){
 let r=rooms.get(b.code),a=b.a,token=b.token
 if(a==='ping')return {ok:true}
 if(a==='rooms')return {rooms:directory(rooms)}
 if(a==='platformRooms')return {rooms:[...rooms.values()].flatMap(r=>{
  refresh(r);const host=r.list[hostIndex(r)];if(!host||host.away)return [];
  return [{game:'nightwatch',code:r.code,roomId117:r.roomId||r.code,name:r.title||host.name+' 的房間',host:host.name,hostAvatar:host.avatar,private:r.public!==true,count:r.list.length,capacity:r.g?6:r.config.cap,phase:r.g?(r.g.ended()?'end':'playing'):'lobby'}]
 })}
 if(a==='quick'){
  if(!validName(b.name))throw '請輸入有效暱稱'
  r=available(rooms,b.name)[0]
  if(!r)throw '目前沒有可加入的公開房間'
  a='join'
 }
 if(a==='create'||a==='join'){
 if(!validName(b.name))throw '暱稱限 1～20 個文字、數字、空格、底線或短橫線'
 if(a==='create'){
 if(rooms.size>=200)throw '房間已滿'
 let code;do{code=String(crypto.randomInt(100000,1000000))}while(rooms.has(code))
 let config={cap:6,auto:true,special:true,rank:1,turn:60,reply:20}
 if(b.config!==undefined){const {cap,auto,special,rank,turn,reply}=b.config||{};if(!Number.isInteger(cap)||cap<1||cap>6||typeof auto!=='boolean'||typeof special!=='boolean'||![0,1,2].includes(rank)||![30,45,60,90,120].includes(turn)||![10,15,20,30].includes(reply))throw '房間設定無效';config={cap,auto,special,rank,turn,reply}}
 const title=typeof b.title==='string'?b.title.trim():b.name+' 的房間'
 if(!title||title.length>60||/[\x00-\x1f]/.test(title))throw '房間名稱無效'
 if(b.platform===true&&b.public!==true&&!b.password)throw '請設定私人房密碼'
 if(b.password!==undefined&&(typeof b.password!=='string'||b.password.length>64))throw '密碼格式無效'
 r={code,roomId:id(),title,platform:b.platform===true,passwordSalt:id(),public:b.public===true,list:[],v:0,config}
 if(!r.public&&b.password)r.passwordHash=crypto.scryptSync(b.password,r.passwordSalt,32).toString('hex')
 rooms.set(code,r)
 }
 if(!r||r.g||r.list.length>=r.config.cap)throw '房號錯誤、已開局或已滿'
 if(a==='join'&&b.roomId&&b.roomId!==(r.roomId||r.code))throw '房間已變更，請重新選擇'
 if(a==='join'&&!r.public&&r.passwordHash){if(typeof b.password!=='string'||b.password.length>64||crypto.scryptSync(b.password,r.passwordSalt,32).toString('hex')!==r.passwordHash)throw '私人房密碼不正確'}
 if(a==='join'&&b.publicOnly===true&&r.public!==true)throw '公開房間已變更為私人，請重新選房'
 if(r.list.some(x=>x.name===b.name))throw '暱稱重複'
 token=id();r.list.push({name:b.name,avatar:validAvatar(b.avatar)?b.avatar:null,ready:r.list.length===0,token,seen:Date.now()});r.v++
 }
 let i=r?.list.findIndex(x=>x.token&&x.token===token)
 if(!r||!(i>=0))throw '連線已失效'
 let oldV=r.v;r.last=Date.now()
 r.list[i].seen=r.last
 refresh(r,r.last)
 i=r.list.findIndex(x=>x.token===token)
 const host=i===hostIndex(r)
 standings.init(r)
 if(a==='poll'&&(oldV!==r.v||r.last-r.saved>30000))save(r)
 if(!r.chat)chat.init(r)
 if(a==='chat'){chat.write(r,i,b);save(r);return {onlyChat:true,chat:chat.delta(r,i,b)}}
 if(a==='poll'&&b.v===r.v){let messages=chat.delta(r,i,b);return messages?{onlyChat:true,chat:messages}:null}
 if(a==='predict'){
 if(!r.g||r.match!==b.match||!r.g.predict(i,b.row))throw '身分已鎖定或對局已更新，請重新查看筆記'
 }else if(!['poll','create','join'].includes(a)){
 if(a==='leave'){
 if(r.g){r.list[i].bot=true;r.list[i].token=null;if(i===r.g.actor())schedule(r)}
 else r.list.splice(i,1)
 refresh(r)
 if(!r.list.some(x=>!x.bot)){clearTimeout(r.timer);rooms.delete(r.code);remove(r.code)}
 r.v++;if(rooms.has(r.code))save(r);return {left:true}
 }
 if(a!=='autoPlay'&&b.v!==r.v)throw '狀態已更新，請再試一次'
 if(a==='autoPlay'&&r.g&&!r.g.ended()&&b.match===r.match&&typeof b.enabled==='boolean'){
 const p=r.list[i]
 if(r.g.view(i).seats[i].out)throw '已淘汰，無法託管'
 if(!!p.autoPlay!==b.enabled){
  p.autoPlay=b.enabled
  if(r.g.actor()===i)schedule(r)
 }
 }else if(a==='visibility'&&host&&!r.g&&typeof b.public==='boolean'){
 if(!b.public&&r.platform&&!r.passwordHash){if(typeof b.password!=='string'||!b.password||b.password.length>64)throw '請設定私人房密碼';r.passwordSalt=id();r.passwordHash=crypto.scryptSync(b.password,r.passwordSalt,32).toString('hex')}
 r.public=b.public
 }else if(a==='handover'&&host&&!r.g){
 const p=r.list[b.j]
 if(!p||p.bot||p.away||p.token===r.owner)throw '只能交接給在線玩家'
 r.list[i].ready=false;r.owner=p.token;p.ready=true
 }else if(a==='resume'&&host&&r.hold&&r.g&&!r.g.ended()){
 r.hold=null;schedule(r)
 }else if(a==='pause'&&host&&r.g&&!r.g.ended()&&!r.hold){
 r.hold='break';schedule(r)
 }else if(a==='config'&&host&&!r.g){
 const {cap,auto,special,rank,turn,reply}=b.config||{}
 if(!Number.isInteger(cap)||cap<r.list.length||cap>6||typeof auto!=='boolean'||typeof special!=='boolean'||![0,1,2].includes(rank)||![30,45,60,90,120].includes(turn)||![10,15,20,30].includes(reply))throw '設定無效，真人上限不能低於已入房人數'
 let c={cap,auto,special,rank,turn,reply}
 if(Object.keys(c).some(k=>c[k]!==r.config[k])){
 r.config=c
 r.list.forEach((x,n)=>x.ready=x.token===r.owner&&!x.away)
 }
 }else if(a==='ready'&&!host&&!r.g)r.list[i].ready=!r.list[i].ready
 else if(a==='start'&&host&&!r.g&&r.list.every(x=>x.ready&&!x.away)&&(r.config.auto||r.list.length===r.config.cap)){
 while(r.list.length<6)r.list.push({name:'AI · '+['夜鷹','銀狐','黑雨','小滿','墨鏡'][r.list.length-1],bot:true})
 r.list.forEach(p=>p.autoPlay=false);r.match=id();r.g=make(r.list.map(x=>x.name),j=>r.list[j].bot,r.config.special,r.config.rank);schedule(r)
 }else if(a==='again'&&r.g?.ended()&&host){
 chat.init(r);r.g=null;r.list=r.list.filter(x=>!x.bot);r.list.forEach(p=>p.autoPlay=false);refresh(r);r.list.forEach((x,n)=>x.ready=x.token===r.owner&&!x.away)
 }else if(r.list[i].autoPlay)throw '請先停止 AI 託管'
 else if(a==='signal'){
 if(r.hold||!r.g||b.match!==r.match||!r.g.act(i,a,b.j,b.k))throw '目前不能喊話，請確認回合與對象'
 }else if(!r.hold&&r.g&&r.g.act(i,a,b.j,b.k))schedule(r)
 else throw '目前不能進行此操作'
 r.v++
 }
 if(a!=='poll')save(r)
 return {title:r.title||'',passwordProtected:!!r.passwordHash,platformRoom:!!r.platform,public:r.public===true,series:!r.g||r.g.ended()?standings.view(r,i):null,chat:chat.delta(r,i,b),hold:r.hold||null,failed:!!r.failed,config:r.config,match:r.match,code:r.code,token,i,v:r.v,seconds:Math.max(0,Math.ceil(((r.autoUntil&&!r.hold?Math.min(r.autoUntil,r.until):r.until)-Date.now())/1000)||0),host:i===hostIndex(r),owner:hostIndex(r),list:r.list.map(({name,avatar,ready,bot,away,autoPlay})=>({name,avatar:validAvatar(avatar)?avatar:null,ready,bot,away:!bot&&!!away,autoPlay:!bot&&!!autoPlay})),game:playerView18(r,i)}
}
setInterval(()=>{for(const r of rooms.values()){let v=r.v;refresh(r);if(v!==r.v)save(r)}},1000).unref()
setInterval(()=>{for(let [k,r] of rooms)if(Date.now()-r.last>ttl){clearTimeout(r.timer);rooms.delete(k);remove(k)}},60000).unref()
module.exports={api}
if(require.main===module){
const page=require('node:zlib').gzipSync(fs.readFileSync(__dirname+'/index.html'))
const integration=fs.readFileSync(__dirname+'/integration.html')
const avatars=require('node:zlib').gzipSync(fs.readFileSync(__dirname+'/platform-avatars.js'))
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 const pathname=req.url.split('?')[0]
 if(req.method==='GET'&&base!=='/'&&pathname===base.slice(0,-1)){res.writeHead(308,{Location:base+(req.url.includes('?')?'?'+req.url.split('?').slice(1).join('?'):'')});return res.end()}
 if(req.method==='GET'&&pathname===base+'platform-avatars.js'){res.writeHead(200,{'Content-Type':'application/javascript;charset=utf-8','Content-Encoding':'gzip'});return res.end(avatars)}
 if(req.method==='GET'&&pathname===base+'integration'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(integration)}
 if(req.method==='GET'&&pathname===base){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Content-Encoding':'gzip'});return res.end(page)}
 if(pathname!==base+'api'||req.method!=='POST'||req.headers['content-type']!=='application/json'){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','application/json')
 try{let body='';req.setEncoding('utf8');for await(let s of req){body+=s;if(body.length>2048)throw '請求過長'}
 res.end(JSON.stringify(api(JSON.parse(body))))}catch(e){if(typeof e!=='string')console.error(e);res.end(JSON.stringify({error:typeof e==='string'?e:'請求失敗'}))}
}).listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('Night Watch  http://localhost:'+server.address().port+(base==='/'?'':base)))

}
