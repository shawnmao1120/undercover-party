// Public crisis coordination for bot-only agents; pure and shared by local and hosted simulation.
const SWCooperation=(()=>{
 function assign(agents,nodes,{distance=(p,n)=>SWNavigation.distance(p.x,p.y,n.x,n.y),previous=()=>null,working=()=>false,speed=()=>1}={}){
  const out=new Map();if(!agents.length||!nodes.length)return out;
  // Current crises have at most two distinct nodes. Keep a finite bound on searches.
  const targets=nodes.slice(0,2),bots=agents.slice(0,15);
  const costs=targets.map(n=>bots.map(p=>{
   const d=distance(p,n),v=Math.max(.1,speed(p));if(!Number.isFinite(d))return Infinity;
   const same=previous(p)===n.id;
   // Favor a bot already operating the same terminal. Otherwise use a modest
   // anti-thrashing margin instead of reserving a distant target indefinitely.
   return Math.max(0,d/v-(same?(working(p,n)?5:1.1):0));
  }));
  let best=null;
  function visit(j,used,chosen){
   if(j===targets.length){
    const selected=chosen.filter(c=>c.i>=0),num=selected.length,max=Math.max(0,...selected.map(c=>c.cost)),sum=selected.reduce((s,c)=>s+c.cost,0);
    const candidate={num,max,sum,chosen:chosen.slice()};
    if(!best||num>best.num||num===best.num&&(max<best.max-1e-6||Math.abs(max-best.max)<1e-6&&sum<best.sum-1e-6))best=candidate;return;
   }
   for(let i=0;i<bots.length;i++)if(!used.has(i)&&Number.isFinite(costs[j][i])){used.add(i);chosen.push({i,j,cost:costs[j][i]});visit(j+1,used,chosen);chosen.pop();used.delete(i)}
   chosen.push({i:-1,j,cost:0});visit(j+1,used,chosen);chosen.pop();
  }
  visit(0,new Set(),[]);for(const {i,j} of best?.chosen||[])if(i>=0)out.set(bots[i].id,targets[j]);return out;
 }
 // Select only targets the calling bot actually observes. Do not plan toward a
 // hidden coordinate or a target with no collision-safe path.
 function pursuit(p,targets,observes,score,claimed=new Set(),distance=(a,b)=>SWNavigation.distance(a.x,a.y,b.x,b.y)){
  const candidates=targets.filter(t=>observes(p,t)).map(t=>({t,d:distance(p,t)})).filter(x=>Number.isFinite(x.d));
  const free=candidates.filter(x=>!claimed.has(x.t.id));
  return (free.length?free:candidates).map(x=>({...x,cost:x.d+score(x.t)})).sort((a,b)=>a.cost-b.cost||String(a.t.id).localeCompare(String(b.t.id))).map(x=>x.t)
 }
 return {assign,pursuit};
})();
