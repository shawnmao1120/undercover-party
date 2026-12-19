import {listing} from './listing.mjs'
import {act} from './engine.mjs'
async function derive(code,salt){
const enc=new TextEncoder()
let k=await crypto.subtle.importKey('raw',enc.encode(code),'PBKDF2',false,['deriveBits'])
return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},k,256)))
}
export async function requestGame(s,a,t=Date.now()){
const incoming=a.op==='join'&&!s?.keys.includes(a.key)
if(incoming&&s?.closed)throw Error('房主已暫停入座，請稍後再試')
if(incoming&&a.inviteId!=null&&a.inviteId!==s?.inviteId)throw Error('邀請連結已失效，請向房主索取新連結')
if(incoming&&a.listingId!=null){
 const current=listing(s,t)
 if(!current||current.id!==a.listingId||current.status!=='open')throw Error('這間房已無法加入，請回到列表重新選擇')
}
const pass=a.pass??''
if(typeof pass!=='string'||pass.length>32)throw Error('房間密碼最多 32 字')
if(s?.lock&&a.op==='join'&&!s.keys.includes(a.key)){
if((s.lock.wait||0)>t)throw Error('多次輸入錯誤，請在 30 秒後重試')
let bits=await derive(pass||' ',s.lock.salt)
if(!pass||bits.reduce((acc,v,i)=>acc|(v^s.lock.bits[i]),0)){
s.lock.misses=(s.lock.misses||0)+1
if(s.lock.misses>=5){s.lock.wait=t+30000;s.lock.misses=0}
return {state:s,view:{error:'房間密碼不正確，請向房主確認'}}
}
s.lock.misses=0
}
// Presence uses server time. Persist heartbeats at most once per five seconds.
const status=(room,k)=>!k?'left':k.startsWith('!cpu:')?'online':t-room.seen[k]>=20000?'away':t-room.seen[k]>=10000?'slow':'online'
if(s&&!s.demo){
s.seen??=Object.fromEntries(s.keys.filter(Boolean).map(k=>[k,t]))
s.owner??=s.keys[0]
if(s.keys.includes(a.key)){
if(t-(s.seen[a.key]??-Infinity)>=5000)s.seen[a.key]=t
if(t-s.seen[s.owner]>=45000){
const successor=s.keys.find(k=>!k?.startsWith('!cpu:')&&status(s,k)==='online')
if(successor){s.owner=successor;s.roster++;s.again=[];if(s.phase==='lobby')s.ready=[]}
}
if(['start','next','rematch','transfer'].includes(a.op)){
const seats=a.op==='transfer'?[s.keys[a.value]]:s.keys
if(seats.some(k=>status(s,k)!=='online'))throw Error('請等玩家連線，或返回等待室調整座位')
if(['next','rematch'].includes(a.op)&&!s.keys.every((k,j)=>k===s.owner||s.again?.includes(j)))throw Error('請等其他玩家準備再戰')
}
}
}
let result=act(s,a,t)
const room=result.state
if(!room.demo){
room.seen??={}
for(const k of Object.keys(room.seen))if(!room.keys.includes(k))delete room.seen[k]
for(const k of room.keys)if(k)room.seen[k]??=t
const presence=room.keys.map(k=>status(room,k))
if(room.phase==='lobby')room.ready=room.ready.filter(j=>presence[j]!=='away')
if(room.phase==='end')room.again=(room.again||[]).filter(j=>!['away','left'].includes(presence[j]))
if(!result.view.left){
result.view.presence=presence
if(room.phase==='lobby')result.view.ready=room.ready
if(room.phase==='end')result.view.again=room.again
}
}
if(a.op==='create'&&pass&&!a.demo){
if(pass.trim().length<4)throw Error('房間密碼至少 4 字')
let salt=crypto.randomUUID()
result.state.lock={salt,bits:await derive(pass,salt)}
}
result.view.locked=!!result.state.lock
return result
}

// Compare only the authorized view, excluding the moving clock.
export async function syncView(view,a){
 if(a.compact!==2||view.left||view.error)return view
 const {now,...visible}=view
 const bytes=new TextEncoder().encode(JSON.stringify(visible))
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
 const tag=Array.from(digest.subarray(0,16),n=>n.toString(16).padStart(2,'0')).join('')
 if(a.op==='poll'&&a.tag===tag)return {same:true,now}
 return {...view,tag}
}
