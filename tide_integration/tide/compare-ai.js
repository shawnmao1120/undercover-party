const prev=require(require('node:path').resolve(process.argv[2]||'../beta11c/engine.js')),next=require('./engine')
let seed=4711
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
let win=0,loss=0,tie=0,margin=0
const names=['a','b']
for(let t=0;t<100;t++){
 const base=next(names,20,2,2).exportState()
 for(let seat=0;seat<2;seat++){
  let s=structuredClone(base)
  while(!s.revealed){
   let m=(s.turn===seat?next:prev)(names,20,2,2,5,s)
   m.bot();s=m.exportState()
  }
  const diff=s.points[seat]-s.points[1-seat]
  margin+=diff
  if(diff>0)win++;else if(diff<0)loss++;else tie++
 }
}
console.log({win,loss,tie,margin})
