'use strict'
// Isolated virtual-time test. Only this test process uses a simulated clock.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events'),http=require('node:http')
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tide-clock-'))
process.env.TIDE_DATA_DIR=folder
const real=Date.now,interval=global.setInterval,make=http.createServer
let now=real(),loop,srv
Date.now=()=>now
global.setInterval=(cb,ms,...args)=>{
 if(ms!==250)return interval(cb,ms,...args)
 loop=cb
 return {unref(){}}
}
http.createServer=(...args)=>{
 srv=make(...args)
 const listen=srv.listen.bind(srv)
 srv.listen=()=>listen(0,'127.0.0.1')
 return srv
}
require('./server')
http.createServer=make
global.setInterval=interval
async function run(){
 await once(srv,'listening')
 const url='http://127.0.0.1:'+srv.address().port+'/api'
 async function req(u,op,data={}){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:u?.code,token:u?.token,op,...data})})
  const x=await res.json()
  assert(!x.error,x.error);return x
 }
 const a=await req(null,'create',{size:2,name:'甲',time:0,limit:20})
 const b=await req(a,'join',{name:'乙'})
 await req(b,'ready',{ready:true})
 const initial=await req(a,'start')
 const seats=[a,b],version=[initial.v,initial.v]
 for(let i=1;i<=1200;i++){
  for(let j=0;j<24;j++){now+=250;loop()}
  for(let p=0;p<2;p++){
   const x=await req(seats[p],'sync',{v:version[p],full:i%100===0})
   if(!x.same){
    assert(x.list.every(m=>m.online&&!m.substitute))
    assert.equal(x.g.goals[1-p],null)
    assert.equal(x.g.rev,initial.g.rev)
    assert.equal(x.host,0)
    version[p]=x.v
   }
  }
 }
 const x=await req(a,'play',{k:3,i:0,rev:initial.g.rev,actionId:'clock-play-01'})
 assert.equal(x.g.journal[0].length,1)
 assert.deepEqual((await req(b,'sync')).g.row,x.g.row)
 await req(a,'leave');await req(b,'leave')
 assert.equal(fs.readdirSync(folder).length,0)
 console.log('Virtual 2 hours, 2400 syncs, one post-idle play and room cleanup OK')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 Date.now=real;srv.close();fs.rmSync(folder,{recursive:true,force:true})
})
