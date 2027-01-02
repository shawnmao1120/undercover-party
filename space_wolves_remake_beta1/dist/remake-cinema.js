/* Alpha 8 — visual-only stage lighting and repair transitions, derived from public state.
   No interaction, hitbox, role, speed, deadlines or room rules are changed. */
'use strict';
globalThis.RemakeCinema=(()=>{
 const palettes={
  blackout:{light:'#ff7256',hot:'#ffcc83',mist:'#b5bed0'},
  oxygen:{light:'#37e7ca',hot:'#b8fff2',mist:'#baffea'},
  reactor:{light:'#ff6235',hot:'#ffcc69',mist:'#d18a71'},
  coolant:{light:'#56c5ff',hot:'#d5f6ff',mist:'#bdeaff'}
 };
 const hash=(x,y,i)=>{const a=Math.sin(x*32.17+y*93.37+i*41.613)*34879.721;return a-Math.floor(a)};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const blend=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 function stroke(g,pts,color,width=1){g.beginPath();pts.forEach((v,i)=>i?g.lineTo(...v):g.moveTo(...v));g.lineWidth=width;g.strokeStyle=color;g.lineJoin='round';g.stroke()}
 function glow(g,x,y,rad,color,alpha=1){g.save();g.globalAlpha*=alpha;const gr=g.createRadialGradient(x,y,1,x,y,rad);gr.addColorStop(0,color);gr.addColorStop(1,color+'00');g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2);g.restore()}
 // Discover genuine walkable door edges from the existing map. One wide opening per contiguous run.
 function doorsOf(r){
  const edges=[];
  for(const [axis,side] of [['x',-1],['x',1],['y',-1],['y',1]]){
   const count=axis==='x'?r.h:r.w,base=axis==='x'?r.y:r.x,fixed=axis==='x'?(side<0?r.x:r.x+r.w-1):(side<0?r.y:r.y+r.h-1);
   let start=-1;
   for(let k=0;k<=count;k++){
    const i=base+k,x=axis==='x'?fixed:i,y=axis==='x'?i:fixed,other=axis==='x'?tile(x+side,y):tile(x,y+side);
    const open=k<count&&tile(x,y)===r&&(other===corridor||other===service)&&isFree(x+.5,y+.5)&&isFree(x+.5+(axis==='x'?side:0),y+.5+(axis==='y'?side:0));
    if(open&&start<0)start=k;
    if(!open&&start>=0){
     const width=k-start,j=base+start,edge=fixed+(side>0?1:0);
     const a=axis==='x'?[edge,j]:[j,edge],b=axis==='x'?[edge,j+width]:[j+width,edge];
     edges.push({a,b,center:blend(a,b,.5),axis,side,width,room:r});start=-1;
    }
   }
  }
  return edges;
 }
 const doors=new Map(rooms.map(r=>[r.name,doorsOf(r)]));
 // Fixtures are roof/wall trim, not entities. Build their coordinates once.
 const fixtures=new Map(rooms.map(r=>{
  const out=[];
  for(const [axis,side] of [['x',-1],['x',1],['y',-1],['y',1]]){
   const len=axis==='x'?r.h:r.w;
   for(const fraction of [.28,.72]){
    const i=Math.floor(len*fraction)+.5;
    const x=axis==='x'?(side<0?r.x+.26:r.x+r.w-.26):r.x+i,y=axis==='y'?(side<0?r.y+.26:r.y+r.h-.26):r.y+i;
    if(tile(x,y)===r&&!tile(x+(axis==='x'?side*.55:0),y+(axis==='y'?side*.55:0)))out.push([x,y]);
   }
  }return [r.name,out]
 }));
 let previous=null,events=[],lastAlert='',activeScope='';
 // A pure edge detector: do not replay old repairs when joining/resetting or switching preview.
 function transitions(old,now){
  if(!old||old.scope!==now.scope)return [];
  const changed=[],prior=old.sab,next=now.sab;
  if(prior?.state==='active'&&next?.id===prior.id&&next.type===prior.type&&next.state!=='failed'){
   for(const n of SABOTAGES[next.type].nodes)if(!(prior.mask&n.bit)&&(next.mask&n.bit))changed.push({kind:'crisis',node:n,partial:next.state==='active'});
  }
  const removed=old.faults&~now.faults;
  for(let i=0;i<tasks.length;i++)if(removed&(1<<i))changed.push({kind:'task',node:tasks[i],partial:false});
  return changed;
 }
 function urgency(ctx){return ctx?.sabotage?.state!=='active'?0:ctx.remaining==null?1:ctx.remaining<=12?3:ctx.remaining<=25?2:1}
 function update(d,context){
  const raw=context||{},s=raw.sabotage;
  const snapshot={scope:raw.scope||'unknown',faults:d.faults,sab:s?{id:s.id,type:s.type,state:s.state,mask:s.mask}:null};
  if(snapshot.scope!==activeScope){events=[];activeScope=snapshot.scope;}
  if(previous&&clock<previous.clock){events=[];previous=null}
  for(const t of transitions(previous,snapshot)){
   const restored=[...(previous?.damaged||[])].filter(([p,info])=>info.anchor===t.node&&!d.damaged.has(p)).map(([p])=>p);
   events.push({...t,at:clock,restored});
  }
  previous={...snapshot,clock,damaged:d.damaged};events=events.filter(t=>clock-t.at<2.5).slice(-12);
  const level=d.active?(d.critical?3:urgency(raw)):0;
  const alert=raw.paused?'paused':String(level),panel=$('emergencyPanel');
  if(alert!==lastAlert){lastAlert=alert;if(panel){panel.classList.toggle('cinema-urgent',level===3&&!raw.paused);panel.classList.toggle('cinema-warning',level===2&&!raw.paused);panel.classList.toggle('cinema-paused',!!raw.paused)}}
  return {damage:d,level,paused:!!raw.paused,events:[...events],time:motionReduced()||raw.paused?1.25:clock,animate:!motionReduced()&&!raw.paused,low:lowQuality()||globalThis.RemakeFX?.budget()===0};
 }
 function lamp(g,pos,color,t,intensity){
  const [x,y]=iso(...pos),a=.28+.52*intensity;g.save();g.translate(x,y);
  glow(g,0,-20,61,color,a*.66);glow(g,0,0,52,color,a*.44);
  poly(g,[[-12,0],[0,-5],[12,0],[0,5]],'#233746','#738a94',1);
  poly(g,[[-7,-9],[-7,0],[0,3],[7,0],[7,-9],[0,-13]],'#142634','#6f8189',1);
  rr(g,-6,-22,12,16,4,'#482a2c','#c18f7a');rr(g,-4,-20,8,11,3,color,'#ffe1ca',.7);
  glow(g,0,-14,20,color,a*.75);
  // Long shallow hazard beam, limited to floor-side detail.
  g.globalAlpha=.11+a*.15;ell(g,0,3,24,9,color);g.restore();
 }
 function gate(g,d,color,level,phase,extension=1){
  const A=iso(...d.a),B=iso(...d.b),L=Math.hypot(B[0]-A[0],B[1]-A[1]),depth=10;
  if(L<12)return;
  const side=[-(B[1]-A[1])/L*depth,(B[0]-A[0])/L*depth],p=(t,k=0)=>{const v=blend(A,B,t);return [v[0]+side[0]*k,v[1]+side[1]*k]};
  // Amber pressure seal threshold and two retracted shutter panels. Centre always remains walkable.
  poly(g,[p(0,-.5),p(1,-.5),p(1,.5),p(0,.5)],'#263c47','#94aab0',1);
  for(let i=0;i<Math.max(3,Math.floor(L/12));i++){const n=Math.max(3,Math.floor(L/12)),u=i/n,v=Math.min(1,u+.5/n);poly(g,[p(u,-.45),p(v,-.45),p(v,.45),p(u,.45)],i%2?'#f0b15e':'#405360')}
  const f=(d.width===1?.13:.21)*Math.max(.05,extension); // at narrow entrances keep panels visibly retracted
  for(const [a,b] of [[0,f],[1-f,1]]){
    const q1=p(a),q2=p(b),h=(14+level*3)*Math.max(.1,extension);
    poly(g,[q1,q2,[q2[0],q2[1]-h],[q1[0],q1[1]-h]],'#344b58','#7c98a9',1.3);
    stroke(g,[[q1[0],q1[1]-h+6],[q2[0],q2[1]-h+6]],color,2);
    const z=blend(q1,q2,.5);glow(g,z[0],z[1]-h,22,color,.35+.15*phase);
  }
  const c=p(.5);ell(g,c[0],c[1],6,2.8,'#c4fff2','#608481',1);
 }
 function environment(g,bounds,st){
  // Reopen only the completed cabin's passage indicators, with no collision change.
  for(const e of st.events){
   if(e.kind!=='crisis'||st.damage.crises.some(c=>c.anchor.room===e.node.room))continue;
   const t=clamp((clock-e.at)/1.5,0,1);if(t>=1)continue;const ext=st.animate?1-t:0;
   g.save();g.globalAlpha=1-t;for(const d of doors.get(e.node.room)||[])if(inBounds(...d.center,bounds,70))gate(g,d,'#87f2c9',1,.65,ext);g.restore()
  }
  if(!st.level)return;
  const {damage,level,time,animate}=st,strength=animate?.58+.33*Math.sin(time*1.55):.75;
  const affected=new Map(damage.crises.map(c=>[c.anchor.room,c.kind]));
  // Blackout has network-wide red emergency lighting; other alerts localize to affected cabin.
  for(const r of rooms){
   const kind=affected.get(r.name)||(damage.blackout?'blackout':null);
   if(!kind||!inBounds(r.x+r.w/2,r.y+r.h/2,bounds,290))continue;
   const cfg=palettes[kind];
   for(const [i,pos] of (fixtures.get(r.name)||[]).entries()){
    if(inBounds(...pos,bounds,65)){lamp(g,pos,cfg.light,time,strength);if(level===3)glow(g,...iso(...pos),72,cfg.light,.09+.06*strength)}
   }
   if(affected.has(r.name)){
    for(const d of doors.get(r.name)||[])if(inBounds(...d.center,bounds,70))gate(g,d,cfg.light,level,strength,animate?.82+.18*strength:1);
    // Chase indicator stripes on safe floor; slow fade, no screen shake/flash.
    const a=damage.crises.find(c=>c.anchor.room===r.name)?.anchor;if(!a)continue;
    const [x,y]=iso(a.x,a.y),rad=44+level*6;
    g.save();g.globalAlpha=.55;ell(g,x,y,rad,rad*.45,null,cfg.light,2);g.restore();
    for(let i=0;i<6;i++){
     const phase=animate?(time*.24+i/6)%1:i/6,angle=i*Math.PI/3;
     const ax=x+Math.cos(angle)*rad,ay=y+Math.sin(angle)*rad*.45;
     g.save();g.globalAlpha=.28+.57*phase;stroke(g,[[ax-3,ay+2],[ax,ay-5],[ax+3,ay+2]],cfg.hot,2.2);g.restore()
    }
   }
  }
 }
 function equipment(g,p,info,st){
  if(!st.level||info.kind==='task')return;
  const cfg=palettes[info.kind]||palettes.reactor,[x,y]=iso(p.x,p.y),{level,time,low,animate}=st;
  g.save();g.translate(x,y);
  // Independent vent plumes: soft layers of gas, cooler mist or exhaust smoke.
  const gas=info.kind==='oxygen'||info.kind==='coolant',n=low?3:(level===3?8:5);
  for(let i=0;i<n;i++){
   const k=animate?(time*(gas?.23:.20)+hash(p.x,p.y,i))%1:(i+.5)/n;
   const dx=(gas?25:5)+(gas?55:26)*k+Math.sin(i*2.7+k*3)*(4+18*k);
   const dy=-34-(gas?38:79)*k,rad=(gas?10:7)+(gas?22:20)*k;
   const gr=g.createRadialGradient(dx,dy,0,dx,dy,rad);gr.addColorStop(0,cfg.mist);gr.addColorStop(.58,cfg.mist+'7a');gr.addColorStop(1,cfg.mist+'00');
   g.save();g.globalAlpha=(1-k)*(gas?.38:.30)+(level===3?.09:0);ell(g,dx,dy,rad,rad*(gas?.58:.7),gr);g.restore()
  }
  if(info.kind==='reactor'){
   glow(g,0,-47,76,cfg.light,level===3?.33:.18);
   const a=animate?.7+.25*Math.sin(time*1.8):.8;
   for(let i=0;i<(low?3:7);i++){
    const k=animate?(time*.57+hash(p.x,p.y,i+30))%1:(i+.5)/7,dx=(hash(p.y,p.x,i+20)-.5)*(22+45*k),dy=-39-60*k;
    g.save();g.globalAlpha=a*(1-k);stroke(g,[[dx-4,dy+6],[dx,dy],[dx+2,dy-5]],cfg.hot,1.9);g.restore()
   }
  }else if(info.kind==='coolant'){ell(g,12,8,37,12,'#72cbe328','#a8e9fe75',1.4);}
  g.restore();
 }
 function restoration(g,bounds,st){
  for(const e of st.events){
   const n=e.node,age=clock-e.at;if(age<0||!inBounds(n.x,n.y,bounds,100)||!visible(n))continue;
   const [x,y]=iso(n.x,n.y),t=clamp(age/2.5,0,1),u=st.animate?t:.28;
   const color='#82ffd7';g.save();g.globalAlpha=Math.min(1,(1-t)*1.6);
   glow(g,x,y-10,58,color,.27);ell(g,x,y,22+42*u,10+18*u,null,color,2.5);
   ell(g,x,y-2,35+42*u,15+20*u,null,'#ddfff3',1.3);
   for(let i=0;i<(st.low?4:9);i++){
    const a=i*Math.PI*2/(st.low?4:9),rad=10+40*u;
    ell(g,x+Math.cos(a)*rad,y-14-43*u+Math.sin(a)*rad*.43,2.2,3.8,'#ddfff1')
   }
   for(const p of e.restored||[]){
    if(!inBounds(p.x,p.y,bounds,100)||!visible(p,p))continue;
    const [px,py]=iso(p.x,p.y),sy=py-48+45*u;
    glow(g,px,py-31,53,color,.35);
    ell(g,px,py+4,26+14*u,10+6*u,null,color,1.6);
    stroke(g,[[px-20,sy],[px+20,sy]],'#c8ffee',2.1);
    ell(g,px,py-20,3,3,'#dbfff2');
   }
   const title=e.kind==='task'?(st.damage.roomFaults.has(n.room)?'普通任務已完成':'設備恢復'):e.partial?'維修點已復原':'危機維修完成';
   const yy=y-82-12*u;
   rr(g,x-61,yy-15,122,27,8,'#102e35ee','#71f2c8',1.3);
   g.font='bold 12px system-ui';g.textAlign='center';g.fillStyle='#dcfff5';g.fillText('✓ '+title,x,yy+3);
   g.restore();
  }
 }
 return {update,environment,equipment,restoration,urgency,transitions,doors,events:()=>[...events]};
})();
