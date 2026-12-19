'use strict'
const assert=require('node:assert/strict')
const url='http://127.0.0.1:'+(process.env.PORT||3090)+'/party-world/tide/api'
async function req(who,op,payload={}){
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code:who?.code,token:who?.token,...payload})})
 return response.json()
}
async function run(){
 const opts={size:3,limit:20,time:15,fill:false,cuts:2}
 const h=await req(null,'create',{...opts,name:'藍海'})
 const u=await req(h,'join',{name:'小葵'})
 assert.equal(u.setup,h.setup)
 assert((await req(u,'settings',{...opts,fill:true})).error)
 assert((await req(u,'ready',{ready:true,setup:u.setup})).list[1].ready)
 const same=await req(h,'settings',opts)
 assert(same.list[1].ready)
 assert.equal(same.setup,h.setup)
 assert((await req(h,'start')).error)
 const changed=await req(h,'settings',{...opts,fill:true,cuts:4})
 assert(!changed.list[1].ready)
 assert((await req(u,'ready',{ready:true,setup:u.setup})).error)
 assert((await req(h,'start')).error)
 const e=await req(h,'react',{icon:4})
 assert.equal(e.setup,changed.setup)
 assert.equal(e.chat.at(-1).text,'🔥')
 assert((await req(u,'ready',{ready:true,setup:e.setup})).list[1].ready)
 const g=await req(h,'start')
 assert.equal(g.g.handSize,8)
 assert.equal(g.list.filter(p=>p.ai).length,1)
 assert(g.launch>0)
 console.log('Room settings, stale ready, reactions and fill OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
