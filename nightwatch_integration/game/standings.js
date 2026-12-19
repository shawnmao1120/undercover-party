// Seat numbers can change between games. Each new admission receives its own room-local number.
function init(r){
 const s=r.series??={next:1,played:0,rows:[],history:[],last:null}
 for(const p of r.list)if(!p.bot&&!p.member)p.member=s.next++
 return s
}
function settle(r){
 const s=init(r)
 if(!r.g?.ended()||!r.match||r.match===s.last)return false
 const outcome=r.g.outcome()
 if(!outcome)return false
 const results=[]
 r.list.forEach((p,i)=>{
  if(!p.member)return
  let row=s.rows.find(x=>x.id===p.member)
  if(!row){row={id:p.member,name:p.name,win:0,loss:0,draw:0,left:0,points:0,streak:0,best:0};s.rows.push(row)}
  const status=p.bot?'left':outcome.status[i]
  const gain=status==='win'?3:status==='draw'?1:0
  row[status]++;row.points+=gain
  row.streak=status==='win'?row.streak+1:0
  row.best=Math.max(row.best,row.streak)
  results.push({id:p.member,status})
 })
 s.last=r.match
 s.history.unshift({n:++s.played,title:outcome.title,rounds:outcome.rounds,special:r.config.special,results})
 s.history.length=Math.min(10,s.history.length)
 return true
}
function view(r,i){
 const s=init(r),active=new Set(r.list.filter(p=>!p.bot).map(p=>p.member))
 const rows=s.rows.slice().sort((a,b)=>b.points-a.points||a.id-b.id)
 let rank=0
 return {played:s.played,me:r.list[i].member,rows:rows.map((p,n)=>{
  if(!n||p.points!==rows[n-1].points)rank=n+1
  return {...p,rank,active:active.has(p.id)}
 }),history:s.history}
}
module.exports={init,settle,view}
