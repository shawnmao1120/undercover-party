// Shared browser/worker geometry. All route legs are collision checked.
const SWNavigation=(()=>{
 const cache=new Map();let graph=null;const center=i=>[i%W+.5,Math.floor(i/W)+.5];
 function clearSegment(x,y,tx,ty){
  if(![x,y,tx,ty].every(Number.isFinite)||!isFree(x,y)||!isFree(tx,ty))return false;
  const d=Math.hypot(tx-x,ty-y),n=Math.max(1,Math.ceil(d/.09));
  for(let i=1;i<n;i++)if(!isFree(x+(tx-x)*i/n,y+(ty-y)*i/n))return false;return true;
 }
 function build(){
  if(graph)return graph;const free=new Uint8Array(W*H),edges=new Uint8Array(W*H);
  for(let i=0;i<free.length;i++)free[i]=+isFree(...center(i));
  for(let i=0;i<free.length;i++)if(free[i]){
   const x=i%W;const ns=[x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W];
   for(let k=0;k<4;k++)if(free[ns[k]]&&clearSegment(...center(i),...center(ns[k])))edges[i]|=1<<k;
  }return graph={free,edges};
 }
 function near(x,y){
  const {free}=build(),out=[];
  for(let j=Math.max(0,Math.floor(y)-2);j<=Math.min(H-1,Math.floor(y)+2);j++)for(let i=Math.max(0,Math.floor(x)-2);i<=Math.min(W-1,Math.floor(x)+2);i++){
   const k=j*W+i;if(free[k]&&clearSegment(x,y,i+.5,j+.5))out.push(k);
  }return out.sort((a,b)=>Math.hypot(center(a)[0]-x,center(a)[1]-y)-Math.hypot(center(b)[0]-x,center(b)[1]-y));
 }
 function field(goals){
  const key=goals.slice().sort((a,b)=>a-b).join(',');if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);return v}
  const {edges}=build(),next=new Int32Array(W*H),depth=new Int16Array(W*H),q=new Int32Array(W*H);next.fill(-1);depth.fill(-1);let n=0;
  for(const g of goals){next[g]=g;depth[g]=0;q[n++]=g}
  for(let j=0;j<n;j++){const a=q[j],ns=[a-1,a+1,a-W,a+W];for(let k=0;k<4;k++){const b=ns[k];if((edges[a]&(1<<k))&&depth[b]===-1){next[b]=a;depth[b]=depth[a]+1;q[n++]=b}}}
  const v={next,depth};cache.set(key,v);if(cache.size>48)cache.delete(cache.keys().next().value);return v;
 }
 function plan(x,y,tx,ty){
  if(![x,y,tx,ty].every(Number.isFinite)||!isFree(x,y)||!isFree(tx,ty))return null;
  if(Math.hypot(tx-x,ty-y)<.001)return [];
  if(clearSegment(x,y,tx,ty))return [[tx,ty]];
  const starts=near(x,y),goals=near(tx,ty);if(!starts.length||!goals.length)return null;
  const {next,depth}=field(goals);const startsOK=starts.filter(i=>depth[i]>=0);
  startsOK.sort((a,b)=>depth[a]+Math.hypot(center(a)[0]-x,center(a)[1]-y)-depth[b]-Math.hypot(center(b)[0]-x,center(b)[1]-y));
  if(!startsOK.length)return null;
  const raw=[];let i=startsOK[0];for(let n=0;n<W*H;n++){raw.push(center(i));if(next[i]===i)break;i=next[i];if(i<0)return null}raw.push([tx,ty]);
  // Greedy corner smoothing: only skip waypoints when the entire segment is free.
  const result=[];let ax=x,ay=y,j=0;
  while(j<raw.length){let k=Math.min(raw.length-1,j+12);while(k>j&&!clearSegment(ax,ay,...raw[k]))k--;if(!clearSegment(ax,ay,...raw[k]))return null;
   [ax,ay]=raw[k];result.push(raw[k]);j=k+1;
  }return result;
 }
 function distance(x,y,tx,ty){const route=plan(x,y,tx,ty);if(!route)return Infinity;let d=0;for(const [a,b] of route){d+=Math.hypot(a-x,b-y);x=a;y=b}return d}
 function follow(p,route,budget,trace=null){
  let moved=0,blocked=false;budget=Math.max(0,budget);
  while(route.length&&budget>1e-8){const [x,y]=route[0],dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<1e-7){route.shift();continue}
   const step=Math.min(d,budget),nx=p.x+dx/d*step,ny=p.y+dy/d*step;if(!clearSegment(p.x,p.y,nx,ny)){blocked=true;break}
   p.x=nx;p.y=ny;trace?.(p);moved+=step;budget-=step;if(Math.abs(dx-dy)>.01)p.face=dx-dy>0?1:-1;if(step>=d-1e-7)route.shift();
  }return {moving:moved>1e-5,blocked,distance:moved};
 }
 function manual(p,dx,dy,trace=null){
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
  const x=p.x,y=p.y,budget=Math.hypot(dx,dy);
  if(budget<1e-10)return false;
  if(clearSegment(x,y,x+dx,y+dy)){p.x+=dx;p.y+=dy;trace?.(p)}
  else{
   // Keep the actual two slide legs, in their executed order. Never substitute
   // a diagonal chord near a corner, and do not exceed the input speed budget.
   let remaining=budget;
   const axes=Math.abs(dx)>=Math.abs(dy)?[[dx,0],[0,dy]]:[[0,dy],[dx,0]];
   for(const [a,b] of axes){
    const d=Math.hypot(a,b);if(!d||remaining<1e-10)continue;
    const step=Math.min(d,remaining),nx=p.x+a/d*step,ny=p.y+b/d*step;
    if(clearSegment(p.x,p.y,nx,ny)){p.x=nx;p.y=ny;remaining-=step;trace?.(p)}
   }
  }
  return Math.hypot(p.x-x,p.y-y)>1e-5;
 }
 // Transport uses the very same collision-tested coordinates, without rounding
 // near a wall. Only merge consecutive collinear, revalidated unsent legs.
 function appendTrail(trail,anchor,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!anchor)return false;
  const last=trail.at(-1),from=last||anchor;
  if(x===from.x&&y===from.y)return false;
  const point={x,y};
  if(last){
   const before=trail.at(-2)||anchor;
   const direct=Math.hypot(x-before.x,y-before.y),legs=Math.hypot(last.x-before.x,last.y-before.y)+Math.hypot(x-last.x,y-last.y);
   if(direct<=1.25&&legs-direct<=1e-9&&clearSegment(before.x,before.y,x,y)){trail[trail.length-1]=point;return true}
  }
  trail.push(point);return true;
 }

 const roomCache=new Map();
 function roomPoint(r,seed=0){
  if(!roomCache.has(r)){const a=[];for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)if(tile(x+.5,y+.5)===r&&isFree(x+.5,y+.5))a.push({x:x+.5,y:y+.5});a.sort((a,b)=>Math.hypot(a.x-r.x-r.w/2,a.y-r.y-r.h/2)-Math.hypot(b.x-r.x-r.w/2,b.y-r.y-r.h/2));roomCache.set(r,a.slice(0,24))}
  const choices=roomCache.get(r);return choices[Math.min(choices.length-1,Math.floor(Math.max(0,Math.min(.999999,seed))*choices.length))]||null;
 }
 return {clearSegment,plan,distance,follow,manual,appendTrail,roomPoint};
})();
