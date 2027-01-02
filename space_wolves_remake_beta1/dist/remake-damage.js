/* Alpha 8: authoritative task-condition and crisis scenery; visual only, no geometry edits. */
'use strict';
globalThis.RemakeDamage=(()=>{
 const taskTypes={
  nav:['console','screen'],power:['powerRack','cabinet','console'],reactor:['reactor','powerRack','tank'],comms:['console','screen','dish'],med:['medPod','bed'],oxygen:['tank','plant'],cargo:['crate'],coolant:['tank','reactor'],engine:['engineCore','reactor','console'],storage:['crate']
 };
 const crisisTypes={
  breaker:['powerRack','cabinet','console'],pump:['tank','plant'],core:['reactor','powerRack'],coolant:['tank','reactor']
 };
 const modes={
  task:{label:'待修設備',color:'#ffbe67',soft:'#ff9a3435',accent:'#ffdb91',kind:'spark'},
  blackout:{label:'電力中斷',color:'#ff765f',soft:'#ff382f35',accent:'#ffb36a',kind:'spark'},
  oxygen:{label:'氧氣外洩',color:'#86efd8',soft:'#70e1cd3b',accent:'#d0fff2',kind:'gas'},
  reactor:{label:'核心過熱',color:'#ff6542',soft:'#ff552f55',accent:'#ffdc7a',kind:'heat'},
  coolant:{label:'冷卻液外洩',color:'#77c9ff',soft:'#42c8f747',accent:'#d0faff',kind:'cool'}
 };
 // Do not depend on sprite decode at script startup (the same static props are rendered by the fallback).
 function candidates(anchor,types,count){return props.filter(p=>p.room.name===anchor.room&&types.includes(p.type)).sort((a,b)=>Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y)).slice(0,count)}
 const taskLinks=tasks.map(t=>{const preferred={med:'medPod',comms:'dish',power:'powerRack',engine:'engineCore',oxygen:'tank',reactor:'reactor',coolant:'tank'}[t.type];const named=preferred?candidates(t,[preferred],1):[];return named.length?named:candidates(t,taskTypes[t.type]||[],1)});
 const crisisLinks=new Map(Object.values(SABOTAGES).flatMap(s=>s.nodes).map(n=>[n.id,candidates(n,crisisTypes[n.id]||[],n.id==='core'?3:2)]));
 let preview=null,previewRun=0,previewDemo=null,freeRun=0,lastKey='',memoState=null,lastHUD='',lastMapText='';
 const taskFaults=()=>tasks.reduce((m,t,i)=>m|((taskAssignment&(1<<i))&&!t.done?1<<i:0),0);
 function rawState(){
  if(globalThis.SpaceNet?.active()){preview=null;previewDemo=null;const d=globalThis.SpaceNet.damageState?.();return {...d,faults:d?.faults??0,sabotage:d?.sabotage??null,critical:!!d?.critical,preview:false}}
  if(preview)return {...preview,preview:true,scope:'preview:'+previewRun};
  return {faults:taskFaults(),sabotage:null,critical:false,preview:false,scope:'free:'+freeRun};
 }
 function state(){
  const r=rawState(),s=r.sabotage,active=!!s&&(s.state==='active'||r.critical&&s.state==='failed');
  const key=[r.faults,s?.type,s?.state,s?.mask,r.critical,r.preview].join('|');
  if(key===lastKey&&memoState)return memoState;
  const faults=(Number(r.faults)||0)&STATION_MASK,damaged=new Map(),roomFaults=new Map(),pending=[];
  tasks.forEach((t,i)=>{if(faults&(1<<i)){const info={kind:'task',anchor:t,task:i};for(const p of taskLinks[i])damaged.set(p,info);roomFaults.set(t.room,'task');pending.push(t)}});
  const crises=active?(SABOTAGES[s.type]?.nodes||[]).filter(n=>!(s.mask&n.bit)).map(n=>({anchor:n,kind:n.id==='coolant'?'coolant':s.type})):[]; 
  for(const c of crises){for(const p of crisisLinks.get(c.anchor.id)||[])damaged.set(p,c);roomFaults.set(c.anchor.room,c.kind)}
  lastKey=key;memoState={...r,faults,damaged,roomFaults,pending,crises,blackout:active&&s.type==='blackout',active};
  return memoState;
 }
 const hash=(x,y,i)=>{let v=Math.sin(x*57.11+y*31.43+i*163.71)*43758.5453;return v-Math.floor(v)};
 function stroke(g,pts,color,width=1.5){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.stroke()}
 function glow(g,x,y,r,color,alpha=.45){const gr=g.createRadialGradient(x,y,1,x,y,r);gr.addColorStop(0,color);gr.addColorStop(1,color.slice(0,7)+'00');g.save();g.globalAlpha=alpha;g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);g.restore()}
 function ring(g,x,y,color,urgent){
  const r=urgent?30:22;ell(g,x,y,r,r*.46,urgent?'#0a142c77':'#1625367d',color,urgent?2.6:1.6);
  for(let j=0;j<6;j++){const a=j*Math.PI/3,b=a+.23;stroke(g,[[x+Math.cos(a)*r,y+Math.sin(a)*r*.46],[x+Math.cos(b)*(r+7),y+Math.sin(b)*(r+7)*.46]],color,urgent?2.2:1.5)}
  // Low-profile fixture on the actual interactive tile, does not introduce new collision.
  poly(g,[[x-10,y],[x,y-5],[x+10,y],[x,y+5]],color+'65',color,1);
 }
 function roomHalos(g,bounds,s){
  if(s.blackout){
   g.fillStyle='#03091870';g.fillRect(bounds.left,bounds.top,bounds.w,bounds.h);
   for(const r of rooms){if(!inBounds(r.x+r.w/2,r.y+r.h/2,bounds,225))continue;const [x,y]=iso(r.x+r.w/2,r.y+r.h/2);
    glow(g,x,y,160,'#fa402d',.17);for(const q of [[r.x+1.2,r.y+1.2],[r.x+r.w-1.2,r.y+r.h-1.2]]){if(tile(...q)!==r)continue;const [a,b]=iso(...q);glow(g,a,b,43,'#ff4733',.55);ell(g,a,b,7,3,'#ffc09f','#ff795b',1)}
   }
  }
  // Clip each crisis's spill to actual floor cells in the impacted room.
  for(const {anchor:n,kind} of s.crises){const r=rooms.find(r=>r.name===n.room),cfg=modes[kind];if(!r||!inBounds(n.x,n.y,bounds,240))continue;
   g.save();g.beginPath();
   for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)if(tile(x,y)===r){const a=iso(x,y),b=iso(x+1,y),c=iso(x+1,y+1),d=iso(x,y+1);g.moveTo(...a);g.lineTo(...b);g.lineTo(...c);g.lineTo(...d);g.closePath()}
   g.clip();const [x,y]=iso(n.x,n.y);glow(g,x,y,Math.max(225,r.w*TW*.65),cfg.color,kind==='reactor'?.32:.22);
   // Actual room floor hazard stripes; no impassable rubble.
   for(let i=0;i<r.w;i++){const q=r.x+i+.25;for(const yy of [r.y+.25,r.y+r.h-.45])if(tile(q,yy)===r)poly(g,[[q,yy],[q+.42,yy],[q+.42,yy+.13],[q,yy+.13]].map(v=>iso(...v)),i%2?cfg.color:'#172232')}
   if(kind==='reactor'||kind==='coolant'){
    const leak=kind==='reactor'?'#ff9a3a':'#65dfff';for(let i=0;i<8;i++){const a=hash(n.x,n.y,i)*Math.PI*2,l=12+hash(n.y,n.x,i)*52;const v=[[x,y],[x+Math.cos(a)*l*.45,y+Math.sin(a)*l*.22],[x+Math.cos(a+.20)*l,y+Math.sin(a+.20)*l*.48]];stroke(g,v,'#121c26c7',3.8);stroke(g,v,leak+'a0',1.25)}
   }else if(kind==='oxygen'){for(let i=0;i<6;i++){const dx=(hash(n.x,n.y,i)-.5)*130,dy=(hash(n.y,n.x,i)-.5)*45;ell(g,x+dx,y+dy,25+hash(n.y,n.x,i+20)*27,8+hash(n.x,n.y,i+10)*8,'#91e8d420')}}
   g.restore()
  }
  for(const t of s.pending){if(inBounds(t.x,t.y,bounds,50)){const [x,y]=iso(t.x,t.y);ring(g,x,y,modes.task.color,false)}}
  for(const c of s.crises){if(inBounds(c.anchor.x,c.anchor.y,bounds,50)){const [x,y]=iso(c.anchor.x,c.anchor.y);ring(g,x,y,modes[c.kind].color,true)}}
 }
 function effect(g,p,info,s){
  if(!info)return;
  const cfg=modes[info.kind]||modes.task,[x,y]=iso(p.x,p.y),anim=!motionReduced(),t=anim?clock:1.35,low=lowQuality()||globalThis.RemakeFX?.budget()===0,seed=p.x*1.41+p.y*2.3;
  // Render visible damage over the actual equipment sprite after the depth-sorted draw.
  g.save();g.translate(x,y);
  if(info.kind==='reactor'){
   glow(g,0,-48,59,'#ff6329',.40);glow(g,0,-11,35,'#f47829',.30);
   for(let i=0;i<(low?3:7);i++){const k=(t*.54+hash(p.x,p.y,i))%1,dx=Math.sin(i*3.17+k*5+seed)*14*k;
    g.globalAlpha=.34*(1-k);ell(g,dx,-46-k*42,11+k*10,8+k*8,'#c9543155');g.globalAlpha=1;ell(g,dx,-40-k*44,2.1*(1-k)+.5,2.8*(1-k)+.5,'#ffd26d');
   }
   stroke(g,[[-19,-50],[-7,-46],[0,-63],[9,-48],[15,-58]],'#fff2b5bc',1.8)
  }else if(info.kind==='oxygen'||info.kind==='coolant'){
   const leak=info.kind==='oxygen'?'#9ef4db':'#95d6ff';
   glow(g,10,-30,40,leak,.24);
   if(info.kind==='coolant'){ell(g,11,4,31,11,'#63c8e644','#91e5ff9c',1.5);stroke(g,[[-10,-20],[4,-14],[11,-1],[26,6]],'#adeeffb0',2.4)}
   // Directional puffs with restrained movement; reduce-motion mode is static.
   for(let i=0;i<(low?4:9);i++){const k=(t*.40+hash(p.x,p.y,i))%1;const dx=8+k*66+(hash(p.y,p.x,i)-.5)*13,dy=-31-k*22+Math.sin(k*7+i)*6;
    const rr=6+k*11;g.globalAlpha=(1-k)*.42;const gr=g.createRadialGradient(dx,dy,1,dx,dy,rr);gr.addColorStop(0,leak);gr.addColorStop(1,leak+'00');ell(g,dx,dy,rr,rr*.58,gr);g.globalAlpha=1;
   }
   stroke(g,[[10,-31],[26,-33],[36,-29]],leak+'b0',1.6);
  }else{
   glow(g,0,-39,32,cfg.color,info.kind==='blackout'?.42:.23);
   const pulse=anim?.45+.22*Math.sin(t*2.1+seed):.6;
   // Amber status lamp + distinct short-circuit sparks; no rapid screen flashes.
   ell(g,0,-14,3.4,2.8,'#ffe3a0',cfg.color,1.6);
   for(let i=0;i<(low?2:5);i++){const k=(t*.52+hash(p.x,p.y,i))%1,a=hash(p.y,p.x,i)*Math.PI*2,dx=Math.cos(a)*k*26,dy=-43-k*20;g.globalAlpha=(1-k)*pulse;stroke(g,[[dx,dy],[dx+Math.cos(a)*6,dy-5],[dx+Math.cos(a)*9,dy-3]],'#ffe6a4',1.7);g.globalAlpha=1}
   stroke(g,[[-7,-47],[-1,-39],[4,-45],[11,-34]],cfg.accent+'c0',1.1)
  }
  g.restore();
 }
 function map(g,ox,oy,size,labels,s=state()){
  const d=labels?Math.max(3.4,size*.42):2.3;
  tasks.forEach((t,i)=>{const x=ox+t.x*size,y=oy+t.y*size,broken=!!(s.faults&(1<<i)),c=broken?'#ffac60':'#81e1cb';poly(g,[[x-d,y],[x,y-d],[x+d,y],[x,y+d]],'#142b40',c,labels?1.7:1.1)});
  for(const c of s.crises){const n=c.anchor,x=ox+n.x*size,y=oy+n.y*size,rad=d+2;ell(g,x,y,rad,rad,'#331d29','#ff715c',1.8)}
  const sum=$('stationSummary'),list=$('stationFaultList');
  if(labels&&sum&&list){const msg='設備待修 '+s.pending.length+' / '+tasks.length+(s.crises.length?' · 緊急故障 '+s.crises.length:'');
   if(sum.textContent!==msg)sum.textContent=msg;
   const key=s.pending.map(t=>t.type).join(',')+'|'+s.crises.map(c=>c.anchor.id).join(',');
   if(key!==lastMapText||!list.textContent){lastMapText=key;list.textContent=[...s.crises.map(c=>'緊急：'+c.anchor.room+'・'+c.anchor.name),...s.pending.map(t=>t.room+'・'+t.name)].join('　／　')||'所有設備正常。'}
  }
 }
 function updateUI(s){
  const cabin=tile(player.x,player.y)||corridor,kind=s.roomFaults.get(cabin.name),label=(kind?' · '+modes[kind].label:'')+(s.preview?(previewDemo?.stage===3?'（預演修復完成）':preview?.remaining!=null?'（預覽 '+Math.ceil(preview.remaining)+' 秒）':'（預覽）'):'');
  const key=cabin.name+'|'+label+'|'+(s.critical?s.sabotage?.type:'');
  if(key===lastHUD)return;lastHUD=key;
  const node=$('roomLabel');if(node){node.textContent=cabin.name+label;node.classList.toggle('equipment-warning',kind==='task');node.classList.toggle('equipment-critical',!!kind&&kind!=='task')}
  const result=$('resultOverlay');if(result){result.classList.toggle('criticalReactor',!!s.critical&&s.sabotage?.type==='reactor');result.classList.toggle('criticalOxygen',!!s.critical&&s.sabotage?.type==='oxygen')}
 }
 function jump(anchor){if(!anchor||!isFree(anchor.x,anchor.y))return;player.x=anchor.x;player.y=anchor.y;const [x,y]=iso(player.x,player.y);camera={x,y:y-25};autoRoute=[];visibilityPoly=[];near=null;closeModal()}
 function clearPreview(){preview=null;previewDemo=null;freeRun++;lastKey='';lastHUD=''}
 // An isolated, staged demo advances presentation only, never task, AI, or network state.
 function advancePreview(){
  if(!previewDemo)return;
  if(globalThis.SpaceNet?.active()){clearPreview();return}
  if(paused){previewDemo.start+=Math.max(0,clock-previewDemo.last);previewDemo.last=clock;return}
  const d=previewDemo,elapsed=Math.max(0,clock-d.start);d.last=clock;
  if(d.failure){const stage=elapsed>=5?1:0;preview={faults:0,sabotage:{id:d.id,type:d.failure,state:stage?'failed':'active',mask:0},critical:!!stage,remaining:Math.max(0,5-elapsed)};if(d.stage!==stage){d.stage=stage;if(stage)toast('預覽：危機逾時，設備失控（不影響對局）')}return}
  const stage=elapsed<5?0:elapsed<7?1:elapsed<12?2:3;
  if(d.stage!==stage){d.stage=stage;const mask=stage===0?0:stage===3?3:1;
   preview={faults:0,sabotage:{id:d.id,type:'reactor',state:stage===3?'repaired':'active',mask},critical:false,remaining:stage===3?0:Math.max(1,16-elapsed)};
   if(stage===2)jump(SABOTAGES.reactor.nodes[1]);
   if(stage===3)toast('預覽：反應爐與冷卻室已恢復正常');
  }
  if(preview)preview.remaining=Math.max(0,16-elapsed);
 }
 function choosePreview(kind){
  if(globalThis.SpaceNet?.active())return false;
  if(kind==='exit'){clearPreview();closeModal();return true}
  previewDemo=null;previewRun++;
  if(kind==='failed-reactor'||kind==='failed-oxygen'){const failure=kind==='failed-reactor'?'reactor':'oxygen';previewDemo={start:clock,last:clock,stage:-1,id:'failure-'+previewRun,failure};jump(SABOTAGES[failure].nodes[0]);advancePreview();return true}
  if(kind==='demo'){previewDemo={start:clock,last:clock,stage:-1,id:'demo-'+previewRun};jump(SABOTAGES.reactor.nodes[0]);advancePreview();return true}
  if(kind==='urgent'){preview={faults:0,sabotage:{id:'preview-'+previewRun,type:'reactor',state:'active',mask:0},remaining:8,critical:false};jump(SABOTAGES.reactor.nodes[0]);return true}
  const type=kind==='coolant'||kind==='partial'?'reactor':kind;
  if(type==='all'||type==='normal'){preview={faults:type==='all'?STATION_MASK:0,sabotage:null,critical:false};jump(tasks[0]);return true}
  if(!SABOTAGES[type])return false;
  const mask=kind==='partial'?1:0,anchor=kind==='coolant'||kind==='partial'?SABOTAGES.reactor.nodes[1]:SABOTAGES[type].nodes[0];
  preview={faults:0,sabotage:{id:'preview-'+previewRun,type,state:'active',mask},remaining:Math.ceil(SABOTAGES[type].duration/1000*.66),critical:false};jump(anchor);return true
 }
 function tour(anchor){
  if(globalThis.SpaceNet?.active()||!anchor||!isFree(anchor.x,anchor.y))return false;
  previewDemo=null;previewRun++;preview={faults:0,sabotage:null,critical:false};jump(anchor);return true;
 }
 function openPreview(){
  if(globalThis.SpaceNet?.active())return;
  show('故障場景預覽','<p>獨立美術測試，不改動對局、任務或勝負。選擇場景後會前往對應艙室。真正維修請在單人 AI 或多人對局進行。</p><div class="damageChoices">'+[
   ['demo','動態危機演出','依序觀看核心故障、分段修復與冷卻室恢復'],['urgent','最後倒數場景','剩餘 8 秒的強化警報與熱氣'],['failed-reactor','反應爐失控演出','5 秒後展示核心爆發與餘燼'],['failed-oxygen','氧氣系統崩潰','5 秒後展示壓力失控與外洩'],['all','全部待修','十項任務設備皆呈現故障'],['normal','全部正常','查看修復後的設備'],['blackout','電力故障','全艦暗燈、紅色應急照明'],['oxygen','氧氣危機','氧氣室罐體破裂、氣體外洩'],['reactor','反應爐警報','核心裂紋、熱光與火花'],['coolant','冷卻室故障','冷卻液積水與冷霧'],['partial','核心已修復','觀察只剩冷卻室待修']
  ].map(([id,title,desc])=>'<button id="damage-'+id+'" class="netSecondary"><strong>'+title+'</strong><small>'+desc+'</small></button>').join('')+'</div><button class="choice" id="damage-exit">結束場景預覽，返回自由探索</button>');
  for(const id of ['demo','urgent','failed-reactor','failed-oxygen','all','normal','blackout','oxygen','reactor','coolant','partial','exit'])$('damage-'+id).onclick=()=>choosePreview(id);
 }
 return {state,context:rawState,advancePreview,tour,roomHalos,effect,map,updateUI,openPreview,choosePreview,clearPreview,taskLinks,crisisLinks};
})();
