const make=require('./engine'),assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/engine.js','utf8')
const html=fs.readFileSync(__dirname+'/index.html','utf8')
for(const [a,b] of [['function endgame3','function hint3'],['function plan3','function bot()']]){
 const start=html.indexOf(a),end=html.indexOf(b,start)
 assert(start>=0&&end>start&&src.includes(html.slice(start,end).trim()))
}
let seed=29801
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
let checks=0,finals=0
for(const n of [2,3,4])for(let trial=0;trial<100;trial++){
 const names=Array.from({length:n},(_,i)=>'P'+i)
 const cuts=trial%2,g=make(names,20,cuts,0)
 while(g.view(0).used.reduce((t,u)=>t+g.view(0).handSize-u.length,0)>3)g.bot()
 const run=state=>make(names,20,cuts,2,5,structuredClone(state))
 let a=run(g.exportState())
 while(!a.done()){
  const before=structuredClone(a.exportState()),p=a.turn(),alt=structuredClone(before)
  alt.goals=alt.goals.map((x,i)=>i===p?x:x.map(v=>(v+1)%9))
  const b=run(alt)
  a.bot();b.bot()
  assert.deepEqual(a.view(p).journal,b.view(p).journal)
  checks++
  if(a.done()){
   let best=-1
   for(let k=0;k<5;k++)for(let i=0;i<before.row.length;i++){
    const clone=run(before)
    try{clone.play(p,k,i)}catch(e){assert.equal(e.message,'無效出牌');continue}
    best=Math.max(best,clone.view(p).points[p])
   }
   assert.equal(a.view(p).points[p],best)
   finals++
  }
 }
}
console.log({checks,finals})
