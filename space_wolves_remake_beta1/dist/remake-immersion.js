/* Alpha 8: original cabin visual identities, local task theatre and machinery motion.
   All decorations are rendered only; no new props/geometry, task rules or network identity data. */
'use strict';
globalThis.RemakeImmersion=(()=>{
 const themes={
  '駕駛艙':{tone:'#58acf4',pattern:'runway',note:'艦首航行控制'},
  '通訊室':{tone:'#b5b3f7',pattern:'waves',note:'星際訊號轉接'},
  '導航室':{tone:'#80baff',pattern:'orbit',note:'星圖與航線資料'},
  '醫療室':{tone:'#8ff5d9',pattern:'medical',note:'生命掃描與醫療'},
  '氧氣室':{tone:'#8ee7ad',pattern:'biosphere',note:'生態循環與氧氣'},
  '觀測站':{tone:'#cbb4ff',pattern:'orbit',note:'全景星空觀測'},
  '生活艙':{tone:'#e4b693',pattern:'quarters',note:'船員休憩空間'},
  '電力室':{tone:'#ffca7b',pattern:'circuit',note:'全艦配電'},
  '中央大廳':{tone:'#65e5d6',pattern:'hub',note:'中央全像星圖'},
  '監控室':{tone:'#80caf0',pattern:'security',note:'艙室監視'},
  '實驗室':{tone:'#dbb7ff',pattern:'lab',note:'研究與試驗'},
  '倉庫':{tone:'#e8b776',pattern:'storage',note:'補給模組'},
  '引擎室':{tone:'#82c7ff',pattern:'engine',note:'推進系統'},
  '反應爐':{tone:'#ffb66e',pattern:'reactor',note:'能源核心'},
  '冷卻室':{tone:'#83e7ff',pattern:'coolant',note:'冷卻循環'},
  '維修工坊':{tone:'#f8be79',pattern:'workshop',note:'機械與維修'},
  '貨運艙':{tone:'#d9b18b',pattern:'cargo',note:'貨物整理'},
  '機庫':{tone:'#a5dce9',pattern:'hangar',note:'穿梭機停放'}
 };
 const hash=(a,b,c=0)=>{const v=Math.sin(a*31.171+b*17.734+c*83.185)*41758.337;return v-Math.floor(v)};
 const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function stroke(g,pts,color,width=1){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.stroke()}
 function glow(g,x,y,r,c,a){g.save();g.globalAlpha*=a;const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,c);gr.addColorStop(1,c+'00');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);g.restore()}
 function rectOutline(g,x,y,w,h,c,th=.035){g.strokeStyle=c;g.lineWidth=th;g.strokeRect(x,y,w,h)}
 function ring(g,x,y,r,c,w=.04){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.lineWidth=w;g.strokeStyle=c;g.stroke()}
 // Every theme is a clipped plane on the original floor. It never changes a grid cell.
 function decorate(g,r,bounds){
  if(!inBounds(r.x+r.w/2,r.y+r.h/2,bounds,350))return;
  const conf=themes[r.name];if(!conf)return;const {tone:c,pattern}=conf,w=r.w,h=r.h,cx=w/2,cy=h/2;
  g.save();g.beginPath();for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(tile(r.x+i,r.y+j)===r){const p=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([x,y])=>iso(r.x+x,r.y+y));p.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.closePath()}
  g.clip();const [a,b]=iso(r.x,r.y);g.transform(TW,TH,-TW,TH,a,b);
  const dark='#142b3e72',soft=c+'2c',mid=c+'70',bright=c+'be';
  // A perimeter marking and small recessed strip give each cabin a consistent frame.
  rectOutline(g,.48,.48,w-.96,h-.96,soft,.10);rectOutline(g,.63,.63,w-1.26,h-1.26,'#0e243643',.035);
  switch(pattern){
   case 'hub':for(let i=0;i<8;i++){const angle=i*Math.PI/4;const x=cx+3.75*Math.cos(angle),y=cy+3.75*Math.sin(angle);g.save();g.translate(x,y);g.rotate(angle);g.fillStyle=c+'75';g.fillRect(-.36,-.08,.72,.16);g.restore()}break;
   case 'runway':for(const x of [1.18,w-1.18]){stroke(g,[[x,1],[x,h-1]],mid,.085);for(let y=1.5;y<h-1;y+=1.6){g.fillStyle=bright;g.fillRect(x-.08,y,.16,.42)}}for(let y=1.8;y<h-1.7;y+=3.5)stroke(g,[[cx-.55,y+.38],[cx,y],[cx+.55,y+.38]],mid,.065);break;
   case 'orbit':{const rad=Math.min(w,h)*.36;g.fillStyle=dark;g.beginPath();g.arc(cx,cy,rad,0,Math.PI*2);g.fill();for(const f of [1,.77,.48])ring(g,cx,cy,rad*f,mid,.045);for(let i=0;i<8;i++){let a=i*Math.PI/4;stroke(g,[[cx+Math.cos(a)*rad*.9,cy+Math.sin(a)*rad*.9],[cx+Math.cos(a)*rad*1.08,cy+Math.sin(a)*rad*1.08]],bright,.07)}break}
   case 'waves':for(let j=0;j<3;j++){const y=cy-1.25+j*1.25;const pts=Array.from({length:41},(_,i)=>[.85+i*(w-1.7)/40,y+Math.sin(i*.53+j*.7)*.25]);stroke(g,pts,mid,.06)}break;
   case 'medical':{for(const x of [1.4,w-1.4])stroke(g,[[x,1],[x,h-1]],mid,.095);for(let i=0;i<2;i++){const y=cy+(-1+i*2)*h*.24;g.fillStyle=c+'54';g.fillRect(cx-.23,y-.62,.46,1.24);g.fillRect(cx-.62,y-.23,1.24,.46);ring(g,cx,y,.96,soft,.055)}break}
   case 'biosphere':for(const x of [1.2,w-1.2]){stroke(g,[[x,1],[x,h-1]],mid,.10);for(let y=1.3;y<h-1;y+=1.25){g.save();g.translate(x,y);g.rotate(.6);g.fillStyle=c+'32';g.beginPath();g.ellipse(0,0,.38,.16,0,0,Math.PI*2);g.fill();g.restore()}}ring(g,cx,cy,Math.min(w,h)*.36,mid,.06);break;
   case 'quarters':g.fillStyle='#c48a6228';g.fillRect(1.1,1.15,w-2.2,h-2.3);rectOutline(g,1.2,1.25,w-2.4,h-2.5,mid,.09);for(let y=1.75;y<h-1.5;y+=.8)stroke(g,[[1.5,y],[w-1.5,y]],'#ffcf9a15',.045);break;
   case 'circuit':for(let i=0;i<4;i++){const x=1.25+i*(w-2.5)/3;stroke(g,[[x,1.2],[x,h*.38],[cx+(x-cx)*.48,h*.55],[cx+(x-cx)*.48,h-1.2]],i%2?mid:c+'47',.085);g.fillStyle=bright;g.fillRect(x-.11,1,.22,.28)}break;
   case 'security':for(let i=0;i<4;i++){const a=i*Math.PI/2,rad=Math.min(w,h)*.36;const x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad;stroke(g,[[x-.35,y],[x,y-.35],[x+.35,y],[x,y+.35],[x-.35,y]],mid,.065)}ring(g,cx,cy,1.2,soft,.06);ring(g,cx,cy,.6,mid,.06);break;
   case 'lab':for(let x=1.2;x<w-1;x+=1.7)for(let y=1;y<h-1;y+=1.65){const p=Array.from({length:6},(_,i)=>{const a=i*Math.PI/3;return [x+Math.cos(a)*.38,y+Math.sin(a)*.38]});p.push(p[0]);stroke(g,p,soft,.055)}break;
   case 'storage':case 'cargo':for(let x=1.05;x<w-1.5;x+=2.1)for(let y=1.05;y<h-1.5;y+=2.1){rectOutline(g,x,y,1.55,1.55,mid,.055);for(const [i,j] of [[0,0],[1.35,0],[0,1.35],[1.35,1.35]]){g.fillStyle=bright;g.fillRect(x+i,y+j,.19,.19)}}break;
   case 'engine':for(const y of [cy-2,cy+2]){stroke(g,[[.9,y],[w-.9,y]],mid,.15);for(let x=1.5;x<w-1;x+=1.7)stroke(g,[[x-.4,y-.5],[x,y],[x-.4,y+.5]],bright,.065)}break;
   case 'reactor':{const rad=Math.min(w,h)*.39;for(const f of [1,.91,.78])ring(g,cx,cy,rad*f,f===.91?mid:soft,.06);for(let i=0;i<12;i++){const a=i*Math.PI/6;stroke(g,[[cx+Math.cos(a)*rad*.98,cy+Math.sin(a)*rad*.98],[cx+Math.cos(a)*rad*1.07,cy+Math.sin(a)*rad*1.07]],bright,.075)}break}
   case 'coolant':for(let x=1.2;x<w-1;x+=1.5){stroke(g,[[x,1],[x,h*.32],[x+.42,h*.45],[x+.42,h-1]],soft,.13);g.fillStyle=mid;g.fillRect(x-.05,1,.14,.45)}break;
   case 'workshop':for(let x=1;x<w-1.8;x+=2.4){rectOutline(g,x,1.1,1.7,h-2.2,mid,.055);for(let y=1.2;y<h-1.4;y+=1.3){g.fillStyle=soft;g.fillRect(x+.12,y,.28,.45)}}break;
   case 'hangar':rectOutline(g,1.1,1.1,w-2.2,h-2.2,mid,.10);for(let x=1.2;x<w-.9;x+=.47){g.fillStyle=Math.floor(x*3)%2?bright:dark;g.fillRect(x,.9,.24,.45);g.fillRect(x,h-1.35,.24,.45)}for(let x=1.8;x<w-1.5;x+=2.7)stroke(g,[[x,cy-.5],[x+.5,cy],[x,cy+.5]],mid,.10);break;
  }
  g.restore();
 }
 // Detailed starfield and gas giant rendered once into the existing background cache.
 function sky(g,w,h,stars){
  if(!w||!h)return false;const grad=g.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#050e22');grad.addColorStop(.52,'#102b43');grad.addColorStop(1,'#090f24');g.fillStyle=grad;g.fillRect(0,0,w,h);
  const sz=Math.max(w,h);
  for(const [x,y,r,c,a] of [[.19,.26,.61,'#304d92',.43],[.68,.20,.45,'#61365d',.23],[.60,.65,.58,'#216d86',.22],[.05,.88,.4,'#30295d',.35]])glow(g,x*w,y*h,r*sz,c,a);
  const count=lowQuality()?210:530;for(let i=0;i<count;i++){const x=hash(i,7)*w,y=hash(i,11)*h,r=hash(i,29)*1.2+.35;g.globalAlpha=.19+hash(i,23)*.68;ell(g,x,y,r,r,i%5?'#d5efff':'#f5d7bd')}
  g.globalAlpha=1;for(let i=0;i<8;i++){const x=hash(i,51)*w,y=hash(i,64)*h;glow(g,x,y,8,'#a9dfff',.35);stroke(g,[[x-3,y],[x+3,y]],'#c2eaff90',.8);stroke(g,[[x,y-3],[x,y+3]],'#d9efffa0',.8)}
  const x=w*.84,y=h*.73,r=Math.min(w,h)*.19;
  g.save();g.translate(x,y);g.rotate(-.33);ell(g,0,0,r*1.64,r*.34,null,'#809cca5c',7);ell(g,0,0,r*1.48,r*.29,null,'#a4d1df45',3);g.restore();
  const planet=g.createRadialGradient(x-r*.36,y-r*.4,1,x,y,r);planet.addColorStop(0,'#a2cae2');planet.addColorStop(.33,'#547fa8');planet.addColorStop(.76,'#213c6a');planet.addColorStop(1,'#0b1431');ell(g,x,y,r,r,planet,'#7db0dca0',1.4);
  g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();g.translate(x,y);g.rotate(-.28);
  for(let i=0;i<13;i++){const yy=-r+i*r*.16;const color=['#b4d0e137','#6486b143','#7faec946','#25395e55'][i%4];g.beginPath();g.moveTo(-r*1.2,yy);g.bezierCurveTo(-r*.3,yy-r*.16,r*.2,yy+r*.16,r*1.2,yy-r*.05);g.strokeStyle=color;g.lineWidth=r*(.04+hash(i,9)*.07);g.stroke()}
  g.restore();
  const shadow=g.createRadialGradient(x+r*.15,y+r*.12,r*.48,x+r*.20,y+r*.20,r*1.13);shadow.addColorStop(0,'#070e2100');shadow.addColorStop(1,'#020615d9');ell(g,x,y,r,r,shadow);
  g.save();g.translate(x,y);g.rotate(-.33);g.beginPath();g.ellipse(0,0,r*1.64,r*.34,0,.02,Math.PI-.02);g.strokeStyle='#a8c3d28c';g.lineWidth=5;g.stroke();g.beginPath();g.ellipse(0,0,r*1.48,r*.29,0,.02,Math.PI-.02);g.strokeStyle='#d5e7ec73';g.lineWidth=2;g.stroke();g.restore();
  const mx=w*.16,my=h*.20,mr=Math.min(w,h)*.037,m=g.createRadialGradient(mx-mr*.3,my-mr*.3,0,mx,my,mr);m.addColorStop(0,'#a5bfc6');m.addColorStop(1,'#344653');ell(g,mx,my,mr,mr,m,'#748fa17c',1);return true
 }
 function exterior(g,bounds){
  const t=motionReduced()?1:clock;for(const y of [11,22,30,42]){
   if(!inBounds(-2,y,bounds,250))continue;
   const [px,py]=iso(-1.8,y),x=px-54,z=py-30,x2=x-145,z2=z+46,intensity=.67+.20*Math.sin(t*2+y);g.save();g.globalAlpha=intensity;
   const gr=g.createLinearGradient(x,z,x2,z2);gr.addColorStop(0,'#b8faffb0');gr.addColorStop(.22,'#4ac9ff80');gr.addColorStop(1,'#3879ec00');poly(g,[[x-5,z-19],[x+6,z+13],[x2,z2+4],[x2-6,z2-5]],gr);
   glow(g,x,z,30,'#80e5ff',.45);g.restore()
  }
 }
 function machine(g,p,ox=null,oy=null){
  // Healthy-device animation only; Alpha 3/4 handles all damaged sprites.
  const [sx,sy]=ox===null?iso(p.x,p.y):[ox,oy],anim=!motionReduced(),t=anim?clock+hash(p.x,p.y)*3:1.35,pulse=.52+.32*Math.sin(t*1.65);
  const low=lowQuality();g.save();g.translate(sx,sy);
  switch(p.type){
   case 'hologram':{const a=t*.65;g.save();g.translate(0,-52);g.rotate(-.22);ell(g,0,0,41,18,null,'#a1faff7e',1.1);ell(g,Math.cos(a)*41,Math.sin(a)*18,3.2,3.2,'#f7fff8','#83eeff');g.restore();glow(g,0,-48,25,'#61dfff',.18+pulse*.12);break}
   case 'engineCore':{glow(g,4,-35,42,'#69cfff',pulse*.22);for(let i=0;i<(low?2:4);i++){const k=anim?(t*.54+i/4)%1:i/4;const y=-45+k*14;g.save();g.globalAlpha=(1-k)*.72;stroke(g,[[4+k*24,y],[13+k*40,y+3]],'#c4edff',2.4);g.restore()}break}
   case 'reactor':case 'tank':{const color=p.type==='tank'?'#a4ffe7':'#ffcf7a';for(let i=0;i<(low?2:5);i++){const k=anim?(t*.26+hash(p.x,p.y,i))%1:i/5;ell(g,-11+i*5,-15-k*54,1.3+k*.6,1.7,color+'bc')}glow(g,0,-44,27,color,.10+pulse*.1);break}
   case 'powerRack':for(let i=0;i<4;i++)rr(g,-12,-61+i*12,5,3,1,(Math.floor(t*2+i)%3===0)?'#f3ffcd':'#82d9c1');glow(g,0,-43,26,'#7cf9d4',pulse*.12);break;
   case 'navigation':case 'table':{const color='#9edfff',angle=t*.7;ell(g,0,-55,23,10,null,color+'85',1.1);ell(g,Math.cos(angle)*23,-55+Math.sin(angle)*10,2.5,2.5,'#dcffff');break}
   case 'dish':{for(let i=0;i<3;i++){const k=anim?(t*.43+i/3)%1:i/3,r=6+20*k;g.save();g.globalAlpha=(1-k)*.52;g.beginPath();g.arc(8,-70-k*16,r,-2.6,-.3);g.lineWidth=1.6;g.strokeStyle='#bbdfff';g.stroke();g.restore()}break}
   case 'medPod':{const y=-73+((anim?t*.3:.4)%1)*48;stroke(g,[[-14,y],[14,y]],'#d5fff4b0',1.6);glow(g,0,y,19,'#98ffe0',.19);break}
   case 'robotArm':{const x=15+Math.sin(t*.8)*4,y=-46+Math.sin(t*1.3)*6;ell(g,x,y,3,3,'#f7daa2');glow(g,x,y,13,'#ffb86a',pulse*.24);break}
   case 'console':case 'screen':{const y=-69+((anim?t*.20:.45)%1)*31;stroke(g,[[-25,y],[-9,y+1],[8,y-1],[25,y-2]],'#8eefff63',1);for(let i=0;i<3;i++)ell(g,-13+i*12,-32,1.5,1.3,i===Math.floor(t*2)%3?'#e1ffbd':'#75eddd');break}
   case 'plant':if(!low){for(let i=0;i<3;i++)ell(g,-13+i*12,-30-((t*.22+i/3)%1)*20,1.2,1.2,'#b4ffcd8c')}break;
   case 'crate':case 'cabinet':ell(g,0,-15,3,1.3,'#b9ffd5','#387b78');break;
  }
  g.restore()
 }
 // Private local animation; no new player activity field or message is sent.
 let stage=null,lastPaint=-Infinity;
 function markup(t){return '<div class="taskTheater"><canvas id="taskTheater" width="480" height="148" aria-label="角色正在操作設備"></canvas></div>'}
 function begin(t,total){stage={node:t,version:modalVersion,total:Math.max(1,total),value:t.puzzle==='gauge'?(t.type==='coolant'?80:15):0,startedAt:clock,pulseAt:clock,mode:'idle'};player.activity='working';lastPaint=-Infinity;tickTask(true)}
 function end(){stage=null;player.activity=null;lastPaint=-Infinity}
 function progress(value,total,mode='ok'){if(!stage||stage.version!==modalVersion)return;stage.value=clamp(value,0,total);stage.total=Math.max(1,total);globalThis.RemakeFX?.taskInput(mode,stage.mode);stage.mode=mode;stage.pulseAt=clock;tickTask(true)}
 function workTool(g,x,y,face=1,scale=1){
  const t=motionReduced()?1:clock,active=stage?clamp(1-(clock-stage.pulseAt)/.55,0,1):0;
  g.save();g.translate(x,y);g.scale((face<0?-1:1)*scale,scale);
  const ax=18,ay=-35,tx=30,ty=-36-(motionReduced()?0:Math.sin(t*8)*2+active*4);
  stroke(g,[[ax,ay],[23,ay+4],[tx,ty]],'#243d51',7);stroke(g,[[ax,ay],[23,ay+4],[tx,ty]],'#a9c2c9',3.5);
  rr(g,tx-6,ty-6,15,9,3,'#163449','#82e7e3');rr(g,tx-3,ty-4,10,2,1,'#c0ffea');
  ell(g,tx,ty+3,3,3,'#e6e6dc','#40566b');if(active>.1)glow(g,tx+9,ty,15,stage?.mode==='retry'?'#ffb56d':'#94ffdf',active*.56);
  g.restore()
 }
 function stageProp(t){const linked=(t.type==='repair'?RemakeDamage.crisisLinks.get(t.id):RemakeDamage.taskLinks[tasks.indexOf(t)])||[],preferred=t.type==='repair'?({breaker:'powerRack',pump:'tank',core:'reactor',coolant:'tank'}[t.id]):null;return linked.find(p=>p.type===preferred)||linked[0]||null}
 function tickTask(force=false){
  if(!stage||stage.version!==modalVersion||$('modal').hidden)return;if(!force&&clock-lastPaint<(lowQuality()?.10:.065))return;lastPaint=clock;
  const c=$('taskTheater');if(!c||typeof c.getContext!=='function')return;const g=c.getContext('2d'),w=c.width||480,h=c.height||148,t=stage.node,frac=clamp(stage.value/stage.total,0,1),pulse=clamp(1-(clock-stage.pulseAt)/.6,0,1),mode=stage.mode;
  const room=themes[t.room]||{tone:'#8debd9'},color=room.tone,anim=motionReduced()?1:clock;g.clearRect(0,0,w,h);
  const bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#152e43');bg.addColorStop(.55,'#102336');bg.addColorStop(1,'#081724');g.fillStyle=bg;g.fillRect(0,0,w,h);
  // Actual original avatar and matching station from the same runtime, not video or mockup.
  glow(g,78,103,74,color,.16);ell(g,93,126,66,14,'#0b2135','#37637a',1.2);ell(g,215,126,61,14,'#0b2135','#37637a',1.2);
  const p=stageProp(t);
  if(p){const [px,py]=iso(p.x,p.y),fault=RemakeDamage.state().damaged.get(p);g.save();g.translate(215-px,111-py);propDraw(p,g,!!fault);g.restore();if(!fault)machine(g,p,215,111)}
  astronaut(g,87,126,player.color,anim,false,1,.94,player.outfit,player.look,'working',{actionTime:Math.max(0,clock-stage.startedAt),workPulse:pulse,workMode:mode,workStyle:t.puzzle});
  const beamColor=mode==='retry'?'#ffad75':'#a4ffdf',a=motionReduced()?.7:.35+.35*pulse;
  if(globalThis.RemakeJourney)RemakeJourney.link(g,120,90,181,65,pulse,mode,motionReduced());else{g.save();g.globalAlpha=a;stroke(g,[[120,90],[160,84],[181,65]],beamColor,1.7);g.restore()}
  const x=290,y=36,bw=w-x-17;
  rr(g,x,y,bw,76,10,'#102d3e','#42697d');g.font='bold 13px system-ui';g.textAlign='left';g.fillStyle='#e8fbff';g.fillText(t.type==='repair'?'緊急維修':'設備操作',x+13,y+20);
  g.font='12px system-ui';g.fillStyle=mode==='retry'?'#ffc08a':'#a9d9d8';g.fillText(mode==='retry'?'重新校正':t.puzzle==='gauge'?(mode==='ok'?'安全區間':'系統指標'):frac>=1?'等待完成確認':'操作進度',x+13,y+40);
  rr(g,x+13,y+49,bw-26,9,4,'#061827');if(frac>0)rr(g,x+13,y+49,(bw-26)*frac,9,4,mode==='retry'?'#efb079':color);
  g.font='bold 10px system-ui';g.fillStyle='#d9efef';g.fillText(Math.round(frac*100)+'%',x+13,y+70);globalThis.RemakeFX?.taskStage(g,w,h,stage);
 }
 const points=rooms.map(r=>{if(r.name==='機庫'&&isFree(15.5,48.5))return {x:15.5,y:48.5,room:r.name};const preferred=tasks.find(t=>t.room===r.name);if(preferred&&isFree(preferred.x,preferred.y))return {x:preferred.x,y:preferred.y,room:r.name};
  const candidates=[];for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)if(tile(x,y)===r&&isFree(x+.5,y+.5))candidates.push({x:x+.5,y:y+.5,room:r.name});
  return candidates.sort((a,b)=>Math.hypot(a.x-r.x-r.w/2,a.y-r.y-r.h/2)-Math.hypot(b.x-r.x-r.w/2,b.y-r.y-r.h/2))[0]
 });
 function chooseRoom(i){if(globalThis.SpaceNet?.active()||!Number.isInteger(i)||!points[i])return false;return RemakeDamage.tour(points[i])}
 function openTour(){if(globalThis.SpaceNet?.active())return;show('星際探索號 · 艙室巡覽','<p>選擇艙室查看正常設備與專屬裝潢。本模式不改動任務或對局。</p><div class="tourGrid">'+rooms.map((r,i)=>'<button class="netSecondary" id="tourRoom'+i+'"><strong style="color:'+themes[r.name].tone+'">'+r.name+'</strong><small>'+themes[r.name].note+'</small></button>').join('')+'</div><button id="tourExit" class="choice">結束巡覽，返回自由探索</button>');rooms.forEach((r,i)=>{$('tourRoom'+i).onclick=()=>chooseRoom(i)});$('tourExit').onclick=()=>RemakeDamage.choosePreview('exit')}
 return {decorate,sky,exterior,machine,markup,begin,end,progress,tickTask,workTool,points,themes,chooseRoom,openTour,active:()=>stage?{value:stage.value,total:stage.total,mode:stage.mode,node:stage.node.type,puzzle:stage.node.puzzle,startedAt:stage.startedAt,pulseAt:stage.pulseAt,target:stageProp(stage.node)}:null};
})();
