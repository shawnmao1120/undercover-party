const assert=require('node:assert/strict')
async function req(user,op='sync',data={}){
 const res=await fetch('http://127.0.0.1:'+(process.env.PORT||3090)+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:user?.code,token:user?.token,op,...data})})
 const x=await res.json()
 assert(!x.error,x.error);return x
}
async function run(){
 const h=await req(null,'create',{size:2,limit:20,time:0,fill:false,name:'甲'})
 const u=await req(h,'join',{name:'乙'})
 await req(u,'ready',{ready:true})
 const start=await req(h,'start')
 assert.equal(start.ms,null)
 const sleep=n=>new Promise(resolve=>setTimeout(resolve,n))
 for(let i=1;i<=8;i++){
  await sleep(4000)
  const s=await req(u)
  if(i===4){assert(!s.list[0].online&&!s.list[0].substitute);assert.equal(s.g.rev,start.g.rev)}
  if(i===8){assert(s.list[0].substitute);assert.equal(s.host,1);assert.equal(s.g.journal[0][0].by,'離線代打');assert.equal(s.g.turn,1)}
 }
 const joined=await req(h)
 assert(joined.list[0].online&&!joined.list[0].substitute)
 assert.deepEqual(joined.g.goals[0],start.g.goals[0]);assert.equal(joined.g.goals[1],null)
 assert.equal(joined.g.journal[0].length,1)
 await req(u,'back');await req(h,'leave');await req(u,'leave')
 console.log('away, substitute, host migration and restore OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
