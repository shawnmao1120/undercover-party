const make=require('./engine'),assert=require('node:assert/strict')
let rounds=0
for(const n of [2,3,4]){
 for(let c=0;c<=5;c++){
  for(let level=0;level<3;level++)for(let z=0;z<10;z++){
   const g=make(Array.from({length:n},(_,i)=>'P'+i),0,c,level)
   for(let r=1;r<=5;r++){
    const h=(n===2?5:4)+c
    let t=0,previous=[...g.view(0).points]
    while(!g.done()){
     let p=g.turn(),s=g.view(p)
     assert.equal(s.handSize,h)
     assert.deepEqual(s.points,previous)
     assert(s.goals.every((goal,i)=>i===p?goal.length===3:goal===null))
     assert.equal(s.turn,(r-1+t)%n)
     if(s.used[p].filter(k=>k===4).length===c || s.used[p].length===0)assert.throws(()=>g.play(p,4,s.row.length-1))
     g.bot();assert(++t<=h*n)
    }
    let s=g.view(0)
    assert.equal(s.removed.length,Math.min(6,n*c))
    assert(s.row.length===3||s.used.every(x=>x.length===h))
    for(let j=0;j<n;j++){
     const goals=s.goals[j]
     const base=[4,3,1].reduce((sum,v,i)=>sum+(goals.includes(s.row[i])?v:0),0)
     const bonus=goals.includes(s.row[s.tide])?2:0
     assert.equal(s.points[j],previous[j]+base+bonus)
     assert.deepEqual(s.scores[r-1],s.points)
     let moves=g.view(j).used[j]
     assert(moves.filter(x=>x===4).length<=c)
     assert(moves.filter(x=>x===0).length<=(n===2?2:1))
    }
    rounds++;if(r<5)g.next()
   }
  }
 }
}
for(const bad of [-1,1.5,6,'2',null])assert.throws(()=>make(['A','B'],20,bad))
console.log(rounds,'rounds passed')
