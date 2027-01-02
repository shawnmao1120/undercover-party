/* Alpha 8: visual-only actor motion, private reveal, public meeting and finished-result presentation. */
'use strict';
globalThis.RemakePresentation=(()=>{
 const walkers=new Map(),portraits=new Map(),scenes=new Map();
 let scope,preview=null,assetReady=false;
 const colorsafe=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:'#54c8df';
 const publicActor=p=>({id:String(p?.id??''),name:String(p?.name??'').slice(0,80),color:colorsafe(p?.color),look:validLook(p?.look),outfit:validOutfit(p?.outfit),alive:p?.alive!==false});
 const people=list=>(Array.isArray(list)?list:[]).slice(0,15).map(publicActor);
 const previewActors=()=>[0,1,2,3,4].map(i=>publicActor({id:'demo'+i,name:['星星','海藍','小夜','橘子','白霧'][i],color:colors[i],look:String(i)+String(i)+'000000'}));
 function resetMotion(){walkers.clear();scope=undefined}
 function forgetMotion(id){walkers.delete(String(id))}
 function motion(p,isMe=false){
  const current=globalThis.RemakeDamage?.context()?.scope??'free';
  if(scope!==current){walkers.clear();scope=current}
  const key=isMe?'self':String(p.id??p.name??'');let a=walkers.get(key);
  if(!a){a=new RemakeMotion.Gait(p,clock);walkers.set(key,a)}
  const sample=a.update(p,clock);
  if(walkers.size>48)walkers.delete(walkers.keys().next().value);
  return sample
 }
 function avatarHTML(raw){
  const p=publicActor(raw),key=[p.color,p.look,p.outfit].join('|');
  let src=portraits.get(key);
  if(!src&&assetReady){try{const c=document.createElement('canvas');c.width=96;c.height=96;const g=c.getContext('2d');const bg=g.createLinearGradient(0,0,96,96);bg.addColorStop(0,shade(p.color,.67));bg.addColorStop(1,'#101a2b');g.fillStyle=bg;g.fillRect(0,0,96,96);astronaut(g,48,143,p.color,0,false,1,1.54,p.outfit,p.look);src=c.toDataURL?c.toDataURL('image/png'):c.canvas.toDataURL('image/png');if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src)){portraits.set(key,src);if(portraits.size>72)portraits.delete(portraits.keys().next().value)}else src=null}catch{}}
  return '<span class="ballotAvatar portraitAvatar" style="background:'+p.color+'">'+(src?'<img alt="" draggable="false" src="'+src+'">':OUTFITS[p.outfit].icon)+'</span>';
 }
 function put(id,key,data){
  const prev=scenes.get(id);scenes.set(id,{key,data,started:prev?.key===key?prev.started:clock,paint:-Infinity,signature:prev?.key===key?prev.signature:null});
  // Retain transition time, not the identities or votes of a previous round.
  if(prev?.key===key&&JSON.stringify(prev.data)===JSON.stringify(data)){const s=scenes.get(id);s.paint=prev.paint;s.signature=prev.signature}
  paint(id,false,false);
 }
 function role(p,role){const faction=role==='wolf'?'wolf':'crew';put('roleHero','role:'+faction+':'+clock,{kind:'role',faction,actors:[publicActor(p)]})}
 function meeting(raw){
  const stage=['discussion','voting','result'].includes(raw.stage)?raw.stage:'discussion',actors=people(raw.roster);
  const voted=(Array.isArray(raw.voters)?raw.voters:[]).filter(v=>v?.voted===true).map(v=>String(v.id)).filter(id=>actors.some(p=>p.id===id));
  const r=stage==='result'&&raw.result?raw.result:null,outcome=r&&['ejected','tie','skip','abstain','none'].includes(r.outcome)?r.outcome:'none';
  put('meetingHero',String(raw.id)+':'+stage,{kind:stage,actors,reporter:String(raw.reporter??''),victim:String(raw.victim??''),voted,outcome,ejectedId:r&&outcome==='ejected'?String(r.ejectedId):null});
 }
 function result(r,roster,me,id){
  const faction=r?.winner==='wolf'?'wolf':'crew',winners=Array.isArray(roster)?roster.filter(p=>p.role===faction):[];
  const won=me?.role===faction;
  $('resultCard').classList.toggle('personalDefeat',!won);
  const failure=r?.reason==='critical'&&['reactor','oxygen'].includes(r.crisisType)?r.crisisType:null;put('resultHero',String(id)+':'+faction+(failure||''),{kind:failure?'critical':'victory',failure,faction,actors:people(winners),won,self:publicActor((Array.isArray(roster)?roster:[]).find(p=>p.id===me?.id)??me)});
 }
 function beacon(g,x,y,rad,color,t){g.save();g.globalAlpha=.42;ell(g,x,y,rad,rad*.23,null,color,2);g.globalAlpha=.16;ell(g,x,y,rad+7+Math.sin(t*3)*3,(rad+7)*.26,null,color,2);g.restore()}
 function strikeWorld(g,x,y,face,left){
  if(motionReduced())return;const progress=Math.max(0,Math.min(1,1-left/.85));if(progress>0.72)return;
  g.save();g.translate(x,y-39);g.scale(face<0?-1:1,1);g.globalAlpha=(1-progress/.72)*.80;
  g.strokeStyle='#ff9aab';g.lineWidth=5;g.lineCap='round';g.beginPath();g.arc(5,-4,40,-1.15+progress*.8,.33+progress*.9);g.stroke();
  g.globalAlpha*=.45;g.strokeStyle='#ffd6c3';g.lineWidth=2;g.beginPath();g.arc(5,-4,46,-.95+progress,.14+progress);g.stroke();g.restore();
 }
 function lostWorld(g,x,y){if(motionReduced())return;const f=(clock%1.8)/1.8;g.save();g.globalAlpha=(1-f)*.52;ell(g,x,y+2,38+f*22,16+f*9,null,'#ffc381',1.8);g.restore()}
 function renderScene(g,w,h,d,elapsed,ambient=elapsed){
  const t=motionReduced()?1:Math.max(0,elapsed),z=motionReduced()?0:ambient,base=h/206;
  const red=d.faction==='wolf'||d.kind==='strike'||d.kind==='lost',gold=d.kind==='victory'&&!red,c=red?'#ff8d9d':gold?'#ffe0a0':'#85f4ee';
  const art=red?2:gold?1:0;
  g.clearRect(0,0,w,h);g.fillStyle='#101f33';g.fillRect(0,0,w,h);if(d.kind==='critical'&&globalThis.RemakeFX?.resultArt(g,w,h,d.failure,elapsed,ambient))return;RemakeArt.banner(g,art,w,h);
  const fade=g.createLinearGradient(0,0,0,h);fade.addColorStop(0,'#07152713');fade.addColorStop(.58,'#06142320');fade.addColorStop(1,'#050f1bc9');g.fillStyle=fade;g.fillRect(0,0,w,h);
  const center=w/2,feet=h*.89;
  const drawActor=(p,x,y,scale,opt={})=>{
   if(!p)return;g.save();g.globalAlpha=opt.alpha??1;const ghost=opt.pose==='ghost'?RemakeActing.ghost(z,motionReduced()):null;beacon(g,x,y+1,27*scale,opt.color??c,z);
   const acting={phase:z*(opt.run?19:13),running:!!opt.run,weight:opt.move?1:0,runMix:opt.run?1:0,actionTime:opt.actionTime??t,workPulse:opt.workPulse??0,workStyle:opt.workStyle,workMode:opt.workMode};
   astronaut(g,x,y-(ghost?.hover??0)*scale,p.color,opt.ambient??z+Number(opt.index||0)*.41,!!opt.move,opt.face??1,scale,p.outfit,p.look,opt.pose??'idle',acting);g.restore()
  };
  const kind=d.kind,actors=d.actors||[];
  if(kind==='departure'){RemakeJourney.launch(g,w,h,motionReduced()?1.35:t%3.1,motionReduced());return}
  if(kind==='role'&&!motionReduced()&&t<2.12){RemakeJourney.launch(g,w,h,t,false);if(t>1.86){g.save();g.globalAlpha=RemakeActing.smooth((t-1.86)/.26);g.fillStyle='#081323';g.fillRect(0,0,w,h);g.restore()}return}
  if(kind==='alarmReaction'){drawActor(actors[0],center,feet,1.55*base,{pose:'alert',actionTime:motionReduced()?0:t%1.8});RemakeJourney.alert(g,center+72*base,feet,'reactor',motionReduced()?1:.65+.35*Math.sin(t*2),motionReduced());}
  else if(kind==='role')drawActor(actors[0],center,feet+Math.max(0,1-t)*10*base,1.61*base);
  else if(kind==='discussion'){
   const reporter=actors.find(p=>p.name===d.reporter)||actors.find(p=>p.alive),victim=actors.find(p=>p.name===d.victim);
   if(victim){drawActor(reporter,center-74*base,feet,1.35*base);drawActor(victim,center+74*base,feet,1.19*base,{alpha:.52,color:'#ffbf8c'});g.strokeStyle='#ffc999';g.lineWidth=2*base;g.beginPath();g.moveTo(center+49*base,feet-50*base);g.lineTo(center+65*base,feet-50*base);g.lineTo(center+74*base,feet-62*base);g.lineTo(center+82*base,feet-44*base);g.lineTo(center+99*base,feet-44*base);g.stroke()}
   else drawActor(reporter,center,feet,1.42*base);
  }else if(kind==='voting'){
   // Public readiness only, not selection or targets; the actual ballot remains interactive DOM.
   const alive=actors.filter(p=>p.alive),list=alive.slice(0,5),step=Math.min(w/(list.length+1),105*base);
   list.forEach((p,i)=>{const x=center+(i-(list.length-1)/2)*step;drawActor(p,x,feet,1.14*base,{index:i});if(d.voted.includes(p.id)){ell(g,x+32*base,feet-82*base,10*base,10*base,'#125649','#94ffe6',1.8);g.strokeStyle='#e5fff0';g.lineWidth=2*base;g.beginPath();g.moveTo(x+27*base,feet-82*base);g.lineTo(x+31*base,feet-78*base);g.lineTo(x+37*base,feet-87*base);g.stroke()}});
  }else if(kind==='result'){
   const ev=d.outcome==='ejected'?actors.find(p=>p.id===d.ejectedId):null;
   if(ev){const x=center+Math.min(t,2)*15*base,y=feet-Math.min(t,2)*9*base;rr(g,x-52*base,y-143*base,104*base,149*base,42*base,'#25455877','#93c9dbb0');drawActor(ev,x,y-4*base,1.14*base,{alpha:.78,pose:'ejected'})}
   else{for(const x of [center-35*base,center+35*base])ell(g,x,feet-65*base,30*base,30*base,'#1a4553a0','#a7e9e5',2*base);g.strokeStyle='#c9f6e9';g.lineWidth=4*base;g.beginPath();g.moveTo(center-13*base,feet-70*base);g.lineTo(center+13*base,feet-70*base);g.moveTo(center-13*base,feet-60*base);g.lineTo(center+13*base,feet-60*base);g.stroke()}
  }else if(kind==='victory'){
   const list=actors.slice(0,5),step=Math.min(w/(list.length+1),116*base),won=d.won!==false;
   if(!won&&d.self){const side=Math.min(110*base,w*.24);list.slice(0,2).forEach((p,i)=>drawActor(p,center+side+(i-.5)*65*base,feet-13*base,.9*base,{index:i,alpha:.62,pose:'triumph'}));drawActor(d.self,center-side*.60,feet,1.54*base,{pose:'defeat',face:1,color:'#b4c6db'})}
   else list.forEach((p,i)=>drawActor(p,center+(i-(list.length-1)/2)*step,feet-(i%2)*5*base,(list.length===1?1.64:1.28)*base,{index:i,pose:'triumph'}));
   if(won&&!motionReduced()){g.save();for(let i=0;i<24;i++){const x=((i*97+z*(red?8:19))%w+w)%w,y=((i*39-z*(red?12:26))%h+h)%h;g.globalAlpha=.22+.18*Math.sin(i+z);g.fillStyle=c;g.fillRect(x,y,2*base,3*base)}g.restore()}
  }else if(kind==='walk'||kind==='run'){
   const speed=kind==='run'?1.52:.95,x=center+Math.sin(z*speed)*Math.min(w*.18,135*base);drawActor(actors[0],x,feet,1.5*base,{move:true,run:kind==='run',face:Math.cos(z*speed)>0?1:-1});
  }else if(kind==='work'){
   const pulse=motionReduced()?.45:Math.pow(Math.max(0,Math.sin(t*5.7)),3);
   const panelX=center+72*base,panelY=feet-72*base;rr(g,panelX-32*base,panelY-34*base,73*base,65*base,8*base,'#184052','#7ae8d7',1.5);rr(g,panelX-22*base,panelY-24*base,52*base,26*base,5*base,'#092635','#82d8d8',1);for(let i=0;i<4;i++)rr(g,panelX-18*base+i*13*base,panelY+11*base,7*base,7*base,3*base,i<Math.ceil(pulse*4)?'#91f5e1':'#436373');
   drawActor(actors[0],center-55*base,feet,1.44*base,{pose:'working',workPulse:pulse,workStyle:'gauge'});
  }else if(kind==='blink'){
   drawActor(actors[0],center,feet,1.65*base,{ambient:motionReduced()?0:2.34+t%1.7});
  }else if(kind==='ghost'||kind==='lost'){
   drawActor(actors[0],center,feet,1.5*base,{pose:'ghost',alpha:.58,color:'#b7e5ff'});
   g.save();g.translate(center,feet);g.scale(base,base);lostWorld(g,0,0);g.restore()
  }else if(kind==='strike'){
   const cycle=motionReduced()?1.2:t%2.4,p=RemakeActing.fall(Math.max(0,cycle-.34),motionReduced());
   drawActor(actors[0],center-68*base,feet,1.32*base,{pose:cycle<.85?'strike':'idle',actionTime:cycle});
   g.save();g.translate(center+67*base,feet-14*base*p.progress);g.rotate(Math.PI*.43*p.progress);drawActor(actors[1],0,0,1.15*base,{pose:'defeat',actionTime:cycle,alpha:1-.25*p.progress,color:'#ffc598'});g.restore();
   if(cycle<.85){g.save();g.translate(center-68*base,feet-50*base);g.scale(base,base);strikeWorld(g,0,39,1,.85-cycle);g.restore()}
  }
  if(kind==='role'&&!motionReduced()&&t<2.45){g.save();g.globalAlpha=1-RemakeActing.smooth((t-2.12)/.33);g.fillStyle='#081323';g.fillRect(0,0,w,h);g.restore()}
  // No strobe or camera resize; subdued fixed edge markings.
  g.strokeStyle=c+'7b';g.lineWidth=1.2;g.strokeRect(.6,.6,w-1.2,h-1.2);
 }
 const visible=id=>id==='roleHero'? !$('roleOverlay').hidden:id==='meetingHero'? !$('meetingOverlay').hidden:id==='resultHero'? !$('resultOverlay').hidden:preview&&preview.version===modalVersion&&!$('modal').hidden;
 function paint(id,force=false,ignoreVisibility=false){
  const s=scenes.get(id);if(!s||(!ignoreVisibility&&!visible(id)))return;
  const cv=$(id);if(!cv?.getContext)return;
  const interval=motionReduced()?999999:framePacer.fps(prefs.quality)===30?.033:.016;
  const signature=String(motionReduced())+'|'+assetReady;
  if(!force&&signature===s.signature&&clock>=s.paint&&clock-s.paint<interval)return;
  if(force&&signature===s.signature&&s.paint===clock)return;
  s.signature=signature;s.paint=clock;renderScene(cv.getContext('2d'),cv.width,cv.height,s.data,clock-s.started,clock);
 }
 function tick(){if(preview&&(!visible('presentationPreview'))){preview=null;scenes.delete('presentationPreview')}for(const id of scenes.keys()){if(id!=='presentationPreview'&&!visible(id)){scenes.delete(id);continue}paint(id)}}
 const options=[['departure','太空船啟航'],['alarmReaction','危機反應'],['walk','走路'],['run','奔跑'],['work','設備維修'],['blink','自然眨眼'],['strike','暗殺／倒地'],['ghost','幽靈漂浮'],['lost','失訊提示'],['crewRole','船員身分'],['wolfRole','狼人身分'],['discussion','緊急會議'],['voting','秘密投票'],['ejected','淘汰結果'],['tie','平票／棄權'],['crewWin','船員勝利'],['wolfWin','狼人勝利'],['defeat','個人敗北'],['reactorFail','反應爐失控結算'],['oxygenFail','氧氣危機結算']];
 function chooseDemo(kind){
  if(!preview||!visible('presentationPreview')||globalThis.SpaceNet?.active()||!options.some(o=>o[0]===kind))return false;
  const actors=previewActors(),self=publicActor(player);actors[0]={...self,id:'demo0'};
  let d={kind,actors,faction:'crew'};
  if(kind==='crewRole'||kind==='wolfRole')d={kind:'role',actors:[self],faction:kind==='wolfRole'?'wolf':'crew'};
  if(kind==='discussion')d={kind:'discussion',actors,reporter:actors[0].name,victim:actors[1].name};
  if(kind==='voting')d={kind:'voting',actors,voted:['demo0','demo2']};
  if(kind==='ejected'||kind==='tie')d={kind:'result',actors,outcome:kind==='ejected'?'ejected':'tie',ejectedId:kind==='ejected'?'demo1':null};
  if(kind==='reactorFail'||kind==='oxygenFail'){d={kind:'critical',failure:kind==='reactorFail'?'reactor':'oxygen',faction:'wolf',actors:[],won:false};globalThis.RemakeFX?.sound('failure')}
  if(kind==='crewWin'||kind==='wolfWin')d={kind:'victory',actors:kind==='wolfWin'?actors.slice(0,2):actors,faction:kind==='wolfWin'?'wolf':'crew',won:true};
  if(kind==='defeat')d={kind:'victory',actors:actors.slice(1,3),self:actors[0],faction:'wolf',won:false};
  preview.kind=kind;$('presentationLabel').textContent=options.find(o=>o[0]===kind)[1];for(const [id] of options){const b=$('present-'+id);b.classList.toggle('selected',id===kind);b.setAttribute('aria-pressed',String(id===kind))}
  put('presentationPreview','demo:'+kind+':'+clock,d);return true;
 }
 function openPreview(){if(globalThis.SpaceNet?.active())return false;show('人物與對局演出預覽','<div class="presentationDemo"><canvas id="presentationPreview" width="960" height="260" aria-hidden="true"></canvas><h3 id="presentationLabel"></h3><div class="presentationChoices">'+options.map(([id,title])=>'<button id="present-'+id+'" class="netSecondary" aria-pressed="false">'+title+'</button>').join('')+'</div><p class="ballotNote">獨立預演，不開局、不消耗任務或改變角色身分。</p></div>');preview={version:modalVersion,kind:'walk'};for(const [id] of options)$('present-'+id).onclick=()=>chooseDemo(id);chooseDemo('walk');return true}
 RemakeArt.ready.then(()=>{assetReady=true;for(const id of scenes.keys())paint(id,true)});
 return {motion,resetMotion,forgetMotion,avatarHTML,role,meeting,result,tick,strikeWorld,lostWorld,openPreview,chooseDemo,snapshot:id=>scenes.get(id)?.data??null};
})();
