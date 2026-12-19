const {refresh,hostIndex}=require('./presence')
const validName=n=>typeof n==='string'&&n.trim()===n&&n.length>0&&/^[\p{L}\p{N}_ -]{1,20}$/u.test(n)
const validAvatar=n=>(Number.isInteger(n)&&n>=0&&n<60)||(typeof n==='string'&&/^(?:a(?:[0-9]|[1-9][0-9]|1[01][0-9])|pw(?:[0-9]|[1-5][0-9]))f[0-7]$/.test(n))
function available(rooms,name){
 const result=[]
 for(const r of rooms.values()){
  if(r.public!==true||r.g)continue
  refresh(r)
  const host=r.list[hostIndex(r)]
  if(!host||host.away||r.list.length>=r.config.cap||r.list.some(p=>p.name===name))continue
  result.push(r)
 }
 return result.sort((a,b)=>b.list.length-a.list.length||a.code.localeCompare(b.code))
}
function directory(rooms){
 return available(rooms).map(r=>({code:r.code,title:r.title,host:r.list[hostIndex(r)].name,hostAvatar:validAvatar(r.list[hostIndex(r)].avatar)?r.list[hostIndex(r)].avatar:null,people:r.list.length,capacity:r.config.cap,auto:r.config.auto,special:r.config.special,turn:r.config.turn}))
}
module.exports={available,directory,validName,validAvatar}
