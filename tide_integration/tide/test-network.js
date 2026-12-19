'use strict'
const assert=require('node:assert/strict')
const url='http://127.0.0.1:'+(process.env.PORT||3090)+'/party-world/tide/api'
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n))
async function req(who,op='sync',data={}){
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code:who?.code,token:who?.token,...data})})
 return res.json()
}
async function run(){
 const h=await req(null,'create',{name:'海風',size:2,time:15,limit:20,fill:false})
 const g=await req(h,'join',{name:'沙灘'})
 await req(g,'ready',{ready:true})
 const initial=await req(h,'start')
 await sleep(3150)
 const cmd={k:3,i:0,rev:initial.g.rev,actionId:'test-play-01'}
 const replies=await Promise.all(Array.from({length:8},()=>req(h,'play',cmd)))
 assert(replies.every(x=>x.receipt?.id===cmd.actionId&&x.g.journal[0].length===1&&!x.receipt.late))
 assert((await req(h,'play',{...cmd,i:1})).error)
 assert((await req(h,'play',{...cmd,actionId:'test-play-02'})).error)
 const other=await req(g)
 assert(!other.receipt)
 const full=await req(h,'sync',{light:true,full:true,v:other.v,rev:other.g.rev,seat:0})
 assert(full.g&&full.receipt.id===cmd.actionId&&!full.keep&&!full.patch)
 // Wait past both the offline threshold and the turn deadline.
 await sleep(17000)
 const resumed=await req(g)
 assert(resumed.ms>=4700&&resumed.ms<=15000)
 assert.equal(resumed.g.journal[0].length,1)
 await sleep(700)
 const recovered=await req(h,'recover',{key:h.key})
 assert.equal(recovered.g.journal[0].length,1)
 assert.equal(recovered.receipt.id,cmd.actionId)
 assert((await req(h)).error)
 assert((await req(h,'recover',{key:h.key})).error)
 const next=await req(g,'play',{k:3,i:0,rev:resumed.g.rev,actionId:'guest-move-01'})
 assert.equal(next.g.journal[0].length,2)
 assert.equal((await req(recovered)).receipt.id,cmd.actionId)
 await req(recovered,'back');await req(g,'leave');await req(recovered,'leave')
 console.log('8 duplicate sends, private receipt, full sync, offline clock, key rotation OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
