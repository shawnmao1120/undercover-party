/* Alpha 8 — visual/audio presentation only; never issues actions or modifies match data. */
'use strict';
globalThis.RemakeFX=(()=>{
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n)),rand=(a,b,i)=>{const v=Math.sin(a*219.21+b*77.12+i*13.873)*43758.5453;return v-Math.floor(v)};
 const config={reactor:{color:'#ff8c52',hot:'#ffe3a5'},coolant:{color:'#72cfff',hot:'#defbff'},oxygen:{color:'#61ecd3',hot:'#c9fff2'},blackout:{color:'#ff7166',hot:'#ffd3a0'}};
 let last=null,bursts=[],local=null,lastTaskSound=-Infinity,autoBudget=2,lastBudgetSample=null,stable=0,frameBudget=0;
 const level=(raw)=>raw?.sabotage?.state==='active'?(raw.remaining==null?1:raw.remaining<=12?3:raw.remaining<=25?2:1):0;
 function transitions(before,raw){
  const old=before?.sabotage,s=raw?.sabotage;
  if(!before||before.scope!==raw?.scope||!old||!s||old.id!==s.id||old.type!==s.type)return [];
  if(old.state==='active'&&s.state==='failed'&&raw.critical&&['reactor','oxygen'].includes(s.type))return [{kind:'failure',type:s.type,mask:s.mask}];
  if(old.state==='active'&&s.state==='active'&&level(raw)>level(before)&&!raw.paused)return [{kind:'escalation',type:s.type,level:level(raw)}];
  return [];
 }
 function budget(sample=frameSample){
  if(motionReduced()||prefs.fxQuality==='low')return 0;
  if(prefs.fxQuality==='high')return lowQuality()?1:2;
  if(sample&&sample!==lastBudgetSample){lastBudgetSample=sample;if(sample.drawMs>25||sample.fps<24){autoBudget=0;stable=0}else if(sample.drawMs>15||sample.fps<33){autoBudget=Math.min(autoBudget,1);stable=0}else if(++stable>=3){autoBudget=Math.min(2,autoBudget+1);stable=0}}
  return lowQuality()||framePacer.slow?Math.min(1,autoBudget):autoBudget;
 }
 function beginFrame(raw){
  const next={scope:raw?.scope,sabotage:raw?.sabotage?{...raw.sabotage}:null,remaining:raw?.remaining,critical:!!raw?.critical,paused:!!raw?.paused,preview:!!raw?.preview};
  if(last?.scope!==next.scope||clock<(last?.clock??-1)){bursts=[];local=null;last=null;lastTaskSound=-Infinity;lastSound={}}
  for(const e of transitions(last,next)){
   if(e.kind==='failure'){
    const nodes=(SABOTAGES[e.type]?.nodes||[]).filter(n=>!(e.mask&n.bit));
    bursts=nodes.map(n=>({...e,x:n.x,y:n.y,at:clock})).slice(0,2);sound('failure');
   }else if(!next.paused)sound('urgent');
  }
  last={...next,clock};
  bursts=bursts.filter(b=>clock-b.at<3.4);if(local&&clock-local.at>1.5)local=null;
  frameBudget=budget();audioTick(next);return frameBudget;
 }
 function glow(g,x,y,r,c,a){g.save();g.globalAlpha*=a;const v=g.createRadialGradient(x,y,0,x,y,r);v.addColorStop(0,c);v.addColorStop(1,c+'00');g.fillStyle=v;g.fillRect(x-r,y-r,r*2,r*2);g.restore()}
 function line(g,pts,c,w){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';g.stroke()}
 function ambientFloor(g,bounds,damage){
  if(frameBudget===0||damage?.blackout)return;
  const r=tile(player.x,player.y);if(!r||!rooms.includes(r)||damage?.roomFaults.has(r.name)&&damage?.active)return;
  const anchors=tasks.filter(t=>t.room===r.name&&visible(t)).slice(0,1);
  for(const a of anchors){if(!inBounds(a.x,a.y,bounds,70))continue;const [x,y]=iso(a.x,a.y),pulse=.5+.22*Math.sin(clock*1.3);g.save();g.globalAlpha=.55;ell(g,x,y,32,13,null,r.c,1.1);if(!motionReduced()){const sweep=clock*.7;const xx=x+Math.cos(sweep)*29,yy=y+Math.sin(sweep)*12;glow(g,xx,yy,13,r.c,.30+pulse*.2);ell(g,xx,yy,2.7,1.4,r.c)}g.restore()}
 }
 function equipment(g,p,fault,cinema){
  if(frameBudget===0||!fault||fault.kind==='task'||!cinema?.level||cinema.paused)return;
  const cfg=config[fault.kind];if(!cfg)return;
  const [x,y]=iso(p.x,p.y),n=frameBudget===2?6:3,t=motionReduced()?1:clock,intensity=cinema.level===3?1:.52;
  g.save();g.translate(x,y);glow(g,0,-18,42,cfg.color,.17*intensity);
  // Compact trails and steam only over the specific visible damaged device.
  for(let i=0;i<n;i++){
   const q=(t*.47+rand(p.x,p.y,i))%1,a=rand(p.y,p.x,i+4)*Math.PI*2;
   const dx=Math.cos(a)*(9+q*34),dy=-32-q*44+Math.sin(a)*q*10;
   g.globalAlpha=(1-q)*(.32+intensity*.4);
   if(fault.kind==='reactor'||fault.kind==='blackout')line(g,[[dx-4,dy+5],[dx,dy],[dx+Math.sin(a)*4,dy-5]],cfg.hot,1.5);
   else{ell(g,dx+q*25,dy,5+q*8,2.5+q*4,null,cfg.color,1.2)}
  }
  g.restore()
 }
 function explosion(g,x,y,age,type,scale=1,quality=2){
  const cfg=config[type]||config.reactor,a=clamp(age/3.4,0,1),u=motionReduced()?.35:Math.min(1,a*2.1);
  g.save();g.translate(x,y);g.scale(scale,scale);
  // No screen-wide flash, shake, input lock, geometry change, or new physical damage.
  glow(g,0,-32,80+u*50,cfg.color,(1-a)*.43);
  g.globalAlpha=(1-a)*.75;
  ell(g,0,1,24+u*91,11+u*38,null,cfg.hot,2.5);
  const n=quality===2?18:quality===1?9:3;
  for(let i=0;i<n;i++){
   const ang=rand(x,y,i)*Math.PI*2,r=18+u*(40+rand(y,x,i)*54),dx=Math.cos(ang)*r,dy=Math.sin(ang)*r*.36-u*45-22;
   if(type==='reactor'){line(g,[[dx*.88,dy+5],[dx,dy],[dx+Math.cos(ang)*6,dy-3]],cfg.hot,2);ell(g,dx,dy,2.5,2.1,cfg.color)}
   else{ell(g,dx,dy,8+u*12,4+u*6,null,cfg.hot,1.3)}
  }
  g.restore()
 }
 function world(g,bounds){
  for(const b of bursts){if(inBounds(b.x,b.y,bounds,150)&&visible(b)){const [x,y]=iso(b.x,b.y);explosion(g,x,y,clock-b.at,b.type,1,frameBudget)}}
  if(local&&inBounds(player.x,player.y,bounds,70)){
   const [x,y]=iso(player.x,player.y),t=clamp((clock-local.at)/1.5,0,1),v=motionReduced()?.3:t;
   g.save();g.globalAlpha=1-t;ell(g,x,y,23+22*v,9+11*v,null,'#a1ffde',2);
   const yy=y-104-12*v;ell(g,x,yy,12,12,'#145142','#b4ffdc',1.5);line(g,[[x-5,yy],[x-1,yy+4],[x+6,yy-5]],'#e0fff2',2.5);
   g.restore()
  }
 }
 function resultArt(g,w,h,type,elapsed,ambient){
  const red=type==='reactor',cfg=config[type];if(!cfg)return false;
  if(!RemakeArt.banner(g,red?3:4,w,h))RemakeArt.banner(g,2,w,h);
  const bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#07142312');bg.addColorStop(1,'#091523ba');g.fillStyle=bg;g.fillRect(0,0,w,h);
  const t=motionReduced()?1:Math.max(0,elapsed),q=budget(),scale=h/250;
  if(t<3.4||motionReduced())explosion(g,w*.50,h*.71,Math.min(t,3.35),type,scale*1.55,q);
  if(q>0&&!motionReduced()){for(let i=0;i<(q===2?15:6);i++){const z=(ambient*.17+rand(i,4,5))%1,x=w*(.1+.8*rand(i,8,9)),y=h*(.92-z*.70);g.fillStyle=cfg.hot;g.globalAlpha=.35*(1-z);ell(g,x,y,1.8+z,1.3+z*.8,cfg.hot)}g.globalAlpha=1}
  return true
 }
 function confirmed(t){if(!t)return;local={at:clock,type:String(t.type??'task')};sound('confirmed')}
 function taskInput(mode,previous){
  if(mode==='retry'&&clock-lastTaskSound>.13){lastTaskSound=clock;sound('retry')}
  else if(mode==='ok'&&previous==='adjust'&&clock-lastTaskSound>.3){lastTaskSound=clock;sound('ready')}
 }
 function taskStage(g,w,h,stage){
  const t=clamp(1-(clock-stage.pulseAt)/.58,0,1);if(t<=0||stage.mode==='idle')return;
  const retry=stage.mode==='retry',adjust=stage.mode==='adjust',color=retry?'#ff9d78':adjust?'#f3cb84':'#8fffd5';
  g.save();g.globalAlpha=.38+.48*t;g.strokeStyle=color;g.lineWidth=2.5;g.strokeRect(2,2,w-4,h-4);
  if(budget()>0&&!motionReduced()&&!adjust){const x=145+(1-t)*95;glow(g,x,93,29,color,.22*t);for(let i=0;i<5;i++)ell(g,x+Math.sin(i*3)*14,89-(1-t)*23+i*5,2,1.4,color)}
  g.restore()
 }
 // Web Audio: original generated engine ambience, using the game's existing mute & effect bus.
 let buffer=null,loading=null,source=null,gain=null,filter=null,sourceContext=null,lastSound={},humFault=false;
 function stopHum(){if(source){try{source.stop();source.disconnect()}catch{}}source=null;try{gain?.disconnect();filter?.disconnect()}catch{}gain=null;filter=null}
 function decodeHum(){
  if(buffer||loading||!audio||!globalThis.RemakeAmbienceWav)return;
  try{const data=Uint8Array.from(atob(globalThis.RemakeAmbienceWav),c=>c.charCodeAt(0));loading=audio.decodeAudioData(data.buffer).then(b=>{buffer=b;loading=null}).catch(()=>{loading=null;humFault=true})}catch{humFault=true}
 }
 function audioTick(raw=last){
  const inGame=!!raw&&!document.hidden&&$('launchPanel').hidden&&$('meetingOverlay').hidden&&$('resultOverlay').hidden&&$('roleOverlay').hidden&&$('netPanel').hidden;
  const on=inGame&&prefs.sound&&prefs.ambientSound&&prefs.ambientVolume>0&&prefs.sfxVolume>0&&audioUnlocked&&audio?.state==='running'&&!humFault;
  if(!on){stopHum();return}
  if(sourceContext!==audio){stopHum();buffer=null;loading=null;sourceContext=audio}
  if(!buffer){decodeHum();return}
  if(!source){try{source=audio.createBufferSource();gain=audio.createGain();filter=audio.createBiquadFilter();filter.type='lowpass';source.buffer=buffer;source.loop=true;source.connect(filter);filter.connect(gain);gain.connect(effectBus);gain.gain.value=0;source.start()}catch{stopHum();humFault=true;return}}
  const cabin=tile(player.x,player.y)?.name??'',eng=['引擎室','反應爐','電力室','冷卻室'].includes(cabin),crisis=level(raw)>0&&!raw.paused;
  try{gain.gain.setTargetAtTime(prefs.ambientVolume/100*(eng?.58:.36)*(crisis?.8:1),audio.currentTime,.18);filter.frequency.setTargetAtTime(eng?1450:850,audio.currentTime,.22)}catch{}
 }
 function sound(kind){
  if(!prefs.sound||prefs.sfxVolume===0||document.hidden)return;
  const t0=lastSound[kind];if(t0!=null&&clock>=t0&&clock-t0<.18)return;lastSound[kind]=clock;
  unlockAudio();if(!audio||audio.state!=='running'||!effectBus)return;
  const now=audio.currentTime;
  if(kind==='retry')tone(168,now,.17,.14,effectBus,'triangle',106);
  else if(kind==='ready')tone(730,now,.10,.13,effectBus,'sine',880);
  else if(kind==='confirmed')tone(980,now+.2,.20,.11,effectBus,'sine',1170);
  else if(kind==='urgent'){tone(260,now,.21,.16,effectBus,'triangle',330);tone(260,now+.31,.25,.15,effectBus,'triangle',190)}
  else if(kind==='failure'){tone(93,now,.83,.18,effectBus,'triangle',36);tone(186,now+.08,.48,.12,effectBus,'triangle',68)}
 }
 return {beginFrame,transitions,budget,ambientFloor,equipment,world,resultArt,confirmed,taskInput,taskStage,audioTick,stopHum,sound,snapshot:()=>({bursts:bursts.map(b=>({...b})),local:local&&{...local},budget:frameBudget})};
})();
