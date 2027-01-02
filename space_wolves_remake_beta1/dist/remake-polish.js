// Pure visual polish: no new collision, task, visibility or simulation state.
globalThis.RemakePolish=(()=>{
 const fixtures=[];
 for(const r of rooms){
  // Place deck lamps only on genuine cabin floor edges and avoid obstacles.
  for(let j=r.y;j<r.y+r.h;j++)for(let i=r.x;i<r.x+r.w;i++){
   const x=i+.5,y=j+.5;if(tile(x,y)!==r||!isFree(x,y))continue;
   for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    if(tile(x+dx,y+dy)||((i+j)%3!==0))continue;
    const a=x+dx*.32,b=y+dy*.32;
    fixtures.push({x:a,y:b,a:iso(a-(dy?.29:0),b-(dx?.29:0)),b:iso(a+(dy?.29:0),b+(dx?.29:0)),r});
   }
  }
 }
 function deck(g,bounds,damage){
  g.save();g.lineCap='round';
  for(const p of fixtures){
   if(!inBounds(p.x,p.y,bounds,45))continue;
   const fault=damage?.roomFaults?.get(p.r.name),alarm=damage?.blackout||fault&&fault!=='task';
   const color=alarm?'#cc7071':fault==='task'?'#e2ae66':p.r.c,[x,y]=iso(p.x,p.y);
   g.strokeStyle='#06111a';g.lineWidth=6;g.beginPath();g.moveTo(...p.a);g.lineTo(...p.b);g.stroke();
   g.strokeStyle=color+(alarm?'60':'ac');g.lineWidth=2;g.stroke();
   if(!lowQuality()&&!alarm){const glow=g.createRadialGradient(x,y,0,x,y,21);glow.addColorStop(0,color+'30');glow.addColorStop(1,color+'00');g.fillStyle=glow;g.fillRect(x-21,y-21,42,42)}
  }g.restore();
 }
 function fog(g,points){
  if(lowQuality()||points.length<3)return;
  // The feather is strictly clipped to the already revealed polygon.
  g.save();g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.clip();g.strokeStyle='rgba(2,8,19,.13)';g.lineWidth=20;g.stroke();g.strokeStyle='rgba(2,8,19,.15)';g.lineWidth=9;g.stroke();g.restore();
 }
 function route(g,path){
  if(!path.length||paused)return;let x=player.x,y=player.y,travel=0;const points=[];
  // Mark only the visible first 3.5 world units; no route marker beyond a wall.
  for(const [a,b] of path){const d=Math.hypot(a-x,b-y),steps=Math.max(1,Math.ceil(d/.40));
   for(let i=1;i<=steps;i++){const f=i/steps,tx=x+(a-x)*f,ty=y+(b-y)*f;if(travel+d*f>3.5||!visible({x:tx,y:ty})){travel=4;break}points.push(iso(tx,ty))}
   if(travel>3.5)break;travel+=d;x=a;y=b;
  }
  g.save();for(let i=0;i<points.length;i++){const [a,b]=points[i];g.globalAlpha=.8;ell(g,a,b,4.8,2.7,'#9ffde2','#153e4a',1)}
  const target=path[path.length-1];if(visible({x:target[0],y:target[1]})&&Math.hypot(target[0]-player.x,target[1]-player.y)<=3.5){const [a,b]=iso(...target);ell(g,a,b,15,7,null,'#a9ffe2',2)}
  g.restore();
 }
 return {deck,fog,route};
})();
