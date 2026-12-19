// A public seat count is independent of every player's private game view.
export function listing(s,now=Date.now()){
 if(!s?.listingId||s.closed||s.demo||s.lock||!s.keys.length)return null
 const owner=s.owner||s.keys[0]
 if(!s.keys.includes(owner)||!(s.seen?.[owner]>now-20000))return null
 const count=s.keys.length
 const status=s.phase==='lobby'?(count<s.capacity?'open':'full'):s.phase==='end'?'end':'playing'
 return {id:s.listingId,code:s.code,name:s.roomName||s.names[0]+' 的房間',count,capacity:s.capacity,bots:s.keys.filter(k=>k?.startsWith('!cpu:')).length,seconds:s.seconds,wolves:s.double?2:1,status}
}
export function directory(states,now=Date.now()){
 const order={open:0,full:1,playing:2,end:3}
 return states.map(s=>listing(s,now)).filter(Boolean).sort((a,b)=>order[a.status]-order[b.status]||b.count-a.count||a.code.localeCompare(b.code)).slice(0,100)
}
