const assert=require('node:assert/strict'),game=require('./engine')
const players=['a','b']
const sample=game(players,20,0)
const data=sample.exportState()
function finish(points,limit=20,round=1){
 const x=game(players,limit,0,1,3,{...structuredClone(data),round,points,turn:1,goals:[[0,1,4],[2,3,5]],tide:4,
 row:[1,0,2,3,4,5,6,7,8],journal:Array.from({length:round},()=>[]),
 used:[[0,0,1,2,3],[0,1,2,3]]},'trailing')
 assert.throws(()=>x.play(1,0,0))
 x.play(1,0,1)
 assert(x.done());assert.throws(()=>x.play(1,0,2))
 return x
}
const tie=finish([11,19])
assert.deepEqual(tie.view(0).points,[20,20]);assert(!tie.view(0).finished);tie.next()
assert.equal(tie.turn(),1);assert.equal(tie.view(0).goals[1],null)
const win=finish([13,20]);assert(win.view(0).finished);assert.deepEqual(win.view(0).points,[22,21]);assert.throws(()=>win.next())
const fixed=finish([11,19],0,3);assert(fixed.view(0).finished);assert.throws(()=>fixed.next())
const low=finish([0,0]);low.next();assert.equal(low.turn(),1)
const g=game(players,20,5)
assert.throws(()=>g.play(0,4,8));assert.throws(()=>g.play(1,3,0))
for(let p=0;p<2;p++){
 const top=g.view(p).row[0]
 g.play(p,3,0);assert.equal(g.view(p).row.at(-1),top)
}
for(let j=0;j<6;j++){
 const p=g.turn(),before=g.view(p)
 assert.throws(()=>g.play(p,4,0));g.play(p,4,before.row.length-1)
 assert.equal(g.view(p).removed.at(-1),before.row.at(-1))
 if(j<5)assert.deepEqual(g.view(p).points,[0,0])
}
assert(g.done());assert.equal(g.view(0).row.length,3)
for(const p of [0,1]){
 const state=g.view(p)
 assert.equal(state.points[p],state.goals[p].reduce((v,id)=>v+([4,3,1][state.row.indexOf(id)]||0),0))
}
console.log('Ties, sudden death, scoring, push and cuts OK')
