const assert=require('node:assert/strict')
const url='http://127.0.0.1:'+(process.env.PORT||3090)+'/party-world/tide/'
const count=32,times=[]
let totalBytes=0,full=0,slim=0,requests=0
async function api(u,op,b={}){
 const start=performance.now()
 const res=await fetch(url+'api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:u?.code,token:u?.token,op,...b})})
 assert.equal(res.status,200)
 const size=+res.headers.get('content-length')
 const x=await res.json()
 totalBytes+=size;times.push(performance.now()-start);requests++
 return {x,size}
}
async function run(i){
 const h=(await api(null,'create',{size:4,name:'甲'+i,limit:0,time:0,rounds:3,cuts:2})).x
 const players=[h]
 for(let p=1;p<4;p++){
  const member=(await api(h,'join',{name:'客'+p})).x
  players.push(member);assert(!(await api(member,'ready',{ready:true})).x.error)
 }
 let g=(await api(h,'start')).x.g
 await new Promise(done=>setTimeout(done,3100))
 for(let r=1;r<=3;r++){
  let n=0
  while(!g.revealed){
   const p=g.turn,u=players[p],k=[3,4,2,1,0,4][g.used[p].length]
   const b={rev:g.rev,k,i:k===4?g.row.length-1:k===3?0:k+1,seat:p,tail:{round:r,n}}
   const reply=await api(u,'play',b)
   const {x}=reply
   assert.equal(x.code,h.code);assert.equal(x.list[0].name,'甲'+i)
   assert.equal(x.patch.base,g.rev);assert.equal(x.patch.n,n)
   if(!n)assert((await api(u,'play',b)).x.error)
   if(!x.g.revealed)assert(x.g.goals.every((v,j)=>j===p||v===null))
   const journal=g.journal.slice()
   journal[r-1]=journal[r-1].concat(x.patch.events)
   g={...x.g,journal,openings:g.openings,starters:g.starters}
   n++
   if(n%5===0||g.revealed){
    const check=await api(u,'sync')
    assert.deepEqual(check.x.g,g)
    full+=check.size;slim+=reply.size
   }
  }
  assert.equal(n,22)
  if(r!==3)g=(await api(h,'next',{rev:g.rev})).x.g
 }
 assert(g.finished);assert.equal(g.scores.length,3)
 for(const u of players)assert((await api(u,'leave')).x.leftRoom)
}
async function main(){
 const res=await fetch(url)
 const bytes=+res.headers.get('content-length')
 const html=await res.text()
 assert(html.includes('V1.1 Final'))
 assert.equal((await fetch(url,{headers:{'If-None-Match':res.headers.get('etag')}})).status,304)
 const now=Date.now()
 await Promise.all(Array.from({length:count},(_,i)=>run(i)))
 const status=await (await fetch(url+'status')).json()
 assert.equal(status.playing+status.waiting,0)
 times.sort((a,b)=>a-b)
 console.log({rooms:count,seats:count*4,requests,elapsedMs:Date.now()-now,p95ms:Math.round(times[Math.floor(times.length*.95)]),htmlBytes:Buffer.byteLength(html),compressed:bytes,totalBytes,full,slim})
}
main().catch(e=>{console.error(e);process.exitCode=1})
