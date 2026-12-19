const assert=require('node:assert/strict')
async function req(user,op,b={}){
 const res=await fetch('http://127.0.0.1:'+(process.env.PORT||3090)+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:user?.code,token:user?.token,op,...b})})
 return res.json()
}
async function run(){
 for(let size of [2,3,4]){
 const rounds=[3,5,7][size-2]
 const h=await req(null,'create',{size,rounds,limit:0,time:size===2?15:45,fill:false,name:'甲'})
 assert.equal(h.rounds,rounds)
 assert((await req(h,'settings',{size,rounds:4,time:30,limit:0})).error)
 const users=[h]
 for(let p=1;p<size;p++)users.push(await req(h,'join',{name:'客'+p}))
 assert((await req(h,'start')).error)
 for(let u of users.slice(1))await req(u,'ready',{ready:true})
 assert((await req(users[1],'start')).error)
 let s=await req(h,'start')
 await new Promise(done=>setTimeout(done,3100))
 for(let n=0;n<rounds;n++){
 for(let p=0;p<size;p++){
 let x=await req(users[p],'sync')
 assert.equal(x.g.scores.length,n)
 assert(x.g.goals[p].length===3&&x.g.goals.filter(Boolean).length===1)
 assert(!JSON.stringify(x).includes(h.token))
 }
 assert((await req(h,'vote',{yes:true,rev:s.g.rev})).error)
 if(!n){
  assert((await req(h,'chat',{text:'字'.repeat(81)})).error)
  const c=await req(h,'chat',{text:'嗨 🌊 <b>測試</b>'})
  assert.equal(c.g.rev,s.g.rev)
  assert((await req(h,'react',{icon:0})).error)
  assert((await req(users[1],'react',{icon:6})).error)
  const reacted=await req(users[1],'react',{icon:3})
  assert.equal(reacted.chat.at(-1).text,'😭')
  assert.equal(reacted.chat.at(-1).sticker,true)
  assert.equal(reacted.g.rev,s.g.rev)
  assert.equal(reacted.g.goals.filter(Boolean).length,1)
  assert.equal((await req(users[1],'sync')).chat[0].text,'嗨 🌊 <b>測試</b>')
 }
 let prev=s.g.points
 while(!s.g.revealed){
 let g=s.g,u=users[g.turn],mine=(await req(u,'sync')).g
 let k=(size===2?[3,4,2,1,0,0,4]:[3,4,2,1,0,4])[mine.used[g.turn].length]
 if(!mine.used[g.turn].length){
  for(let [card,index] of [[2,2],[1,1],[0,0],[3,g.row.length-1],[4,g.row.length-1]])assert((await req(u,'play',{rev:g.rev,k:card,i:index})).error)
 }
 let b={rev:g.rev,i:k===4?g.row.length-1:k===3?0:k+1,k}
 assert((await req(users[(g.turn+1)%size],'play',b)).error)
 s=await req(u,'play',b);assert(!s.error,s.error)
 const expected=g.row.slice(),[x]=expected.splice(b.i,1)
 if(k===3)expected.push(x)
 else if(k!==4)expected.unshift(x)
 assert.deepEqual(s.g.row,expected)
 assert((await req(u,'play',b)).error)
 if(!s.g.revealed)assert.deepEqual(s.g.points,prev)
 }
 assert.equal(s.g.scores.length,n+1)
 assert.deepEqual(s.g.scores[n],s.g.points)
 assert.deepEqual((await req(users[1],'sync')).g.scores,s.g.scores)
 assert.equal(s.g.journal[n].length,size===4?22:size*(size===2?7:6))
 assert.equal(s.g.goals.filter(Boolean).length,size)
 if(n<rounds-1)s=await req(h,'next',{rev:s.g.rev})
 }
 assert(s.g.finished)
 const rev=s.g.rev
 const vote=(u,yes)=>req(u,'vote',{yes,rev})
 assert.equal((await vote(h,true)).votes.length,1)
 assert.equal((await vote(h,true)).votes.length,1)
 assert.equal((await vote(h,false)).votes.length,0)
 for(const [i,u] of users.entries()){
  s=await vote(u,true)
  assert.equal(s.g.finished,i<size-1)
 }
 assert.equal(s.g.scores.length,0);assert.equal(s.rounds,rounds);assert.equal(s.g.round,1);assert(s.g.points.every(v=>v===0))
 assert.equal(s.g.goals.filter(Boolean).length,1)
 assert((await vote(h,true)).error)
 await req(h,'back');for(let u of users)await req(u,'leave')
 console.log(size+' seats, '+rounds+' rounds OK')
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
