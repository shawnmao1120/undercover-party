// Keep seat indices stable throughout a match. In the lobby, only expired seats may be removed.
function hostIndex(r){return r.list.findIndex(p=>!p.bot&&p.token===r.owner)}
function refresh(r,now=Date.now()){
 let changed=false
 for(let p of r.list){
  if(p.bot)continue
  const away=now-p.seen>=15000
  if(Boolean(p.away)!==away){
   p.away=away;changed=true
   if(!r.g&&away)p.ready=false
  }
 }
 let old=r.list[hostIndex(r)]
 let live=r.list.find(p=>!p.bot&&!p.away)
 if(!old||(old.away&&now-old.seen>=30000&&live)){
  const next=live||r.list.find(p=>!p.bot)
  if(next&&next.token!==r.owner){r.owner=next.token;changed=true}
 }
 if(!r.g){
  const owner=r.list[hostIndex(r)]
  if(owner&&!owner.away)owner.ready=true
  if(live){
   const kept=r.list.filter(p=>!p.away||now-p.seen<60000)
   if(kept.length!==r.list.length){r.list=kept;changed=true}
  }
 }
 if(changed)r.v++
}
module.exports={refresh,hostIndex}
