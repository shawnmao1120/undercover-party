'use strict'
const make=require('./engine'),assert=require('node:assert/strict')
let seed=370247
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
let privacy=0,leaderChanges=0,cutsMade=0,early=0,finalFour=0
for(const seats of [2,3,4]){
 const names=Array.from({length:seats},(_,i)=>'P'+i)
 for(let trial=0;trial<60;trial++){
  const cuts=trial%6,g=make(names,20,cuts,0)
  while(!g.done()){
   const s=g.exportState(),p=s.turn
   const run=(secret,points=s.points)=>{
    const state=structuredClone(s)
    state.points=points.slice()
    if(secret)state.goals=state.goals.map((a,i)=>i===p?a:new Proxy(a,{get(t,k){if(state.journal[0].length===s.journal[0].length)throw Error('opponent target accessed before move');return t[k]}}))
    const m=make(names,20,cuts,2,5,state)
    m.bot()
    return m.exportState().journal[0].at(-1)
   }
   const move=run(false)
   assert.deepEqual(move,run(true));privacy++
   if(move.k===4){
    assert(s.used[p].length&&move.x===s.row.at(-1))
    cutsMade++
    if(s.row.length===4)early++
   }
   if((seats===2?5+cuts:4+cuts)*seats-s.journal[0].length===4)finalFour++
   if(seats>=3&&s.journal[0].length>=seats){
    const press=q=>run(true,s.points.map((_,i)=>i===q?19:5))
    const a=press((p+1)%seats),b=press((p+2)%seats)
    if(a.x!==b.x||a.k!==b.k)leaderChanges++
   }
   g.play(p,move.k,s.row.indexOf(move.x))
  }
 }
}
assert(privacy>1000&&leaderChanges&&cutsMade&&early&&finalFour)
console.log({privacy,leaderChanges,cutsMade,early,finalFour})
