'use strict'
const assert=require('node:assert/strict')
const mount=require('./mount-tide'),m=require('./party-world.json')
const base='http://127.0.0.1:'+process.env.PREVIEW_PORT
async function run(){
 for(const url of ['/','/api','/party-world/mine/','/party-world/tide/other','/party-world/tide2/rooms','/party-world/sgs/api']){
  for(const method of ['GET','POST'])assert.equal(mount({method,url},{}),false)
 }
 let matched=false
 for(let i=0;i<10&&!matched;i++){
  const res=await fetch(base+m.hub)
  const tag=res.headers.get('etag'),body=await res.json()
  assert.equal(body.id,m.id);assert.equal(body.version,m.version)
  assert.equal(body.joinable,body.tables.length)
  assert(tag)
  const next=await fetch(base+m.hub,{headers:{'If-None-Match':tag}})
  if(next.status===304){assert.equal(await next.text(),'');matched=true}
 }
 assert(matched)
 console.log('Hub counts, conditional GET and route isolation OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
