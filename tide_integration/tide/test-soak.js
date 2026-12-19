'use strict'
const assert=require('node:assert/strict')
const root='http://127.0.0.1:'+process.env.PREVIEW_PORT+'/party-world/tide/'
const sleep=n=>new Promise(r=>setTimeout(r,n))
async function api(u,op,b={}){
 const res=await fetch(root+'api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:u?.code,token:u?.token,op,...b})})
 const state=await res.json()
 assert(!state.error,state.error)
 return state
}
async function run(){
 const a=await api(null,'create',{name:'潮星',listed:true,limit:20,size:2,time:0})
 const first=await fetch(root+'hub'),tag=first.headers.get('etag')
 assert(tag&&(await first.json()).tables.some(t=>t.host==='潮星'))
 const poll=()=>fetch(root+'hub',{headers:{'If-None-Match':tag}})
 assert.equal((await poll()).status,304)
 const b=await api(a,'join',{name:'海岸'})
 assert.equal((await poll()).status,200)
 await api(b,'ready',{ready:true})
 const initial=await api(a,'start')
 const start=Date.now(),seats=[a,b]
 let rev=initial.g.rev,checks=0,plays=0
 for(let i=1;i<=20;i++){
  await sleep(6000)
  const states=await Promise.all(seats.map(u=>api(u,'sync',{full:true})))
  for(const [j,x] of states.entries()){
   assert(x.list.every(m=>m.online&&!m.substitute))
   assert.equal(x.g.goals[1-j],null)
   assert.equal(x.g.rev,rev)
   assert.equal(x.g.journal[0].length,plays)
   checks++
  }
  assert.deepEqual(states[0].g.row,states[1].g.row)
  if(i%5===0){
   const p=states[0].g.turn,k=plays<2?3:0
   const cmd={k,i:k===3?0:1,rev,actionId:'soak-step-'+i}
   const r=await api(seats[p],'play',cmd)
   const duplicate=await api(seats[p],'play',cmd)
   assert.equal(duplicate.g.rev,r.g.rev)
   assert.equal(r.g.journal[0].length,++plays)
   rev=r.g.rev
  }
 }
 for(const u of seats)await api(u,'leave')
 console.log({elapsedMs:Date.now()-start,checks,plays})
}
run().catch(e=>{console.error(e);process.exitCode=1})
