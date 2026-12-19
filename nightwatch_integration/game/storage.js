const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const dir=path.resolve(process.env.NW_DATA_DIR||path.join(__dirname,'.nightwatch'))
const file=code=>path.join(dir,code+'.json')
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const ttl=3600000
function save(r){
 const {code,owner,config,match,last,list,v}=r
 try{
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const body=JSON.stringify({public:r.public===true,title:r.title,roomId:r.roomId,platform:r.platform,passwordHash:r.passwordHash,passwordSalt:r.passwordSalt,series:r.series,chat:r.chat,format:17,code,owner,config,match,last,list,v,game:r.g?.snapshot()})
  const name=file(code),tmp=name+'.tmp'
  const fd=fs.openSync(tmp,'w',0o600)
  try{fs.writeFileSync(fd,JSON.stringify({body,sha:hash(body)}));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  fs.renameSync(tmp,name)
  if(r.failed)r.v++
  r.failed=false;r.saved=Date.now()
 }catch(e){
  if(!r.failed){console.warn('Room checkpoint unavailable',e.code);r.v++}
  r.failed=true;r.saved=Date.now()
 }
}
function remove(code){
 for(const suffix of ['', '.tmp'])try{fs.rmSync(file(code)+suffix,{force:true})}catch(e){console.error('Checkpoint removal failed',e.code)}
}
function load(rooms,make){
 if(!fs.existsSync(dir))return
 for(const name of fs.readdirSync(dir)){
  if(!/^\d{6}\.json$/.test(name))continue
  const code=name.slice(0,6)
  try{
   const {body,sha}=JSON.parse(fs.readFileSync(file(code),'utf8'))
   if(hash(body)!==sha)throw Error('checksum')
   const {game,format,...r}=JSON.parse(body),now=Date.now()
   if(format!==17||r.code!==code||!r.list.length||r.list.length>6||!Number.isFinite(r.last))throw Error('format')
   if(now-r.last>=ttl){remove(code);continue}
   for(const p of r.list)if(!p.bot){p.autoPlay=false;p.away=true;p.seen=now-15000;if(!game)p.ready=false}
   if(game){
    if(r.list.length!==6)throw Error('seats')
    r.g=make(r.list.map(x=>x.name),j=>r.list[j].bot,r.config.special,r.config.rank,game)
    if(!r.g.ended())r.hold='restart'
   }
   r.v+=2;r.saved=now;r.until=0
   rooms.set(code,r)
  }catch(e){console.warn('Skipped unreadable room',name)}
 }
}
module.exports={save,remove,load,ttl}
