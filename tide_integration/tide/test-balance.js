const make=require('./engine'),assert=require('node:assert/strict')
let seed=19374
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(const n of [2,3,4])for(const mode of ['rotate','random','trailing']){
 let wins=0,turns=0,firstWins=0,draws=0
 const runs=500
 for(let t=0;t<runs;t++){
  const g=make(Array.from({length:n},(_,i)=>'P'+i),20,2,1,5,null,mode)
  let first=g.turn()
  for(;;){
   const s=g.view(0)
   assert.equal(s.starters.at(-1),s.turn)
   if(mode==='rotate')assert.equal(s.turn,(s.round-1)%n)
   if(mode==='trailing')assert.equal(s.points[s.turn],Math.min(...s.points))
   assert(s.round<200)
   const starter=g.turn()
   while(!g.done())g.bot()
   const end=g.view(0)
   turns++
   const scores=end.points.map((v,i)=>v-s.points[i])
   if(scores[starter]===Math.max(...scores))firstWins+=1/scores.filter(v=>v===scores[starter]).length
   if(end.finished){
    assert.equal(end.points.filter(v=>v===Math.max(...end.points)).length,1)
    wins+=Number(end.points[first]===Math.max(...end.points))
    break
   }
   g.next()
  }
 }
 console.log(n,mode,runs,turns,(100*wins/runs).toFixed(1),(100*firstWins/turns).toFixed(1))
}
