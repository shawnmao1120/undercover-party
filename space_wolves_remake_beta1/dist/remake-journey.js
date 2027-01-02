/* Alpha 12: original shuttle departure, local public-crisis reaction and bounded scene lighting.
   No network writes, rule changes, private-player activity disclosure or new game entities. */
'use strict';
globalThis.RemakeJourney=(()=>{
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const tone={blackout:'#ffa06c',oxygen:'#9df6e4',reactor:'#ffb67d'};
 const hash=(i,k)=>{const v=Math.sin((i+1)*32.17+k*21.19)*41758.37;return v-Math.floor(v)};
 const duration=1.4;
 // A local event tracker observes public snapshots only. New scope starts clean; a repeated
 // poll, repair, paused deadline or a reconnect into an existing event cannot restart the pose.
 class CrisisReaction {
  constructor(){this.scope=null;this.key=null;this.at=-Infinity;this.type=null;this.seen=new Set()}
  observe(raw,now,available=true){
   const scope=String(raw?.scope??'free'),s=raw?.sabotage,type=s?.state==='active'&&Object.hasOwn(tone,s.type)?s.type:null;
   const key=type?String(s.id??s.startedAt??s.started??type)+'|'+type:null;
   if(scope!==this.scope){this.scope=scope;this.key=key;this.at=-Infinity;this.type=null;this.seen.clear();if(key)this.seen.add(key);return null}
   if(!available||raw?.paused){this.key=key;this.at=-Infinity;this.type=null;if(key)this.seen.add(key);return null}
   if(key!==this.key){this.key=key;this.at=-Infinity;this.type=null;if(key&&!this.seen.has(key)){this.at=now;this.type=type;this.seen.add(key);if(this.seen.size>32)this.seen.delete(this.seen.values().next().value)}}
   return this.current(now)
  }
  current(now){const age=now-this.at;return this.type&&age>=0&&age<duration?{type:this.type,age,strength:smooth(age/.18)*(1-smooth((age-.7)/.7))}:null}
 }
 const reaction=new CrisisReaction();
 function observe(raw,now,available){return reaction.observe(raw,now,available)}
 const current=now=>reaction.current(now);
 // Stable merge of pre-sorted static equipment and dynamic actors. Same stable z order as
 // the original props.concat(actors).sort(), including equal-depth ties.
 function mergeDepth(fixed,dynamic){const out=[];let i=0,j=0;while(i<fixed.length&&j<dynamic.length)out.push(fixed[i].z<=dynamic[j].z?fixed[i++]:dynamic[j++]);while(i<fixed.length)out.push(fixed[i++]);while(j<dynamic.length)out.push(dynamic[j++]);return out}
 let launchCache=null,shadowCache=null;
 function canvasOf(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 function starBackdrop(w,h){
  if(launchCache?.w===w&&launchCache?.h===h)return launchCache.c;
  const c=canvasOf(w,h),g=c.getContext('2d');if(globalThis.RemakeImmersion?.sky(g,w,h,[])){launchCache={w,h,c};return c}const b=g.createLinearGradient(0,0,w,h);b.addColorStop(0,'#071226');b.addColorStop(.58,'#172d49');b.addColorStop(1,'#090f22');g.fillStyle=b;g.fillRect(0,0,w,h);
  const planet=g.createRadialGradient(w*.76,h*.75,0,w*.81,h*1.17,h*.91);planet.addColorStop(0,'#9fc7e4');planet.addColorStop(.30,'#456d9a');planet.addColorStop(.78,'#1a2d55');planet.addColorStop(1,'#0b152b');g.fillStyle=planet;g.beginPath();g.arc(w*.81,h*1.17,h*.89,0,Math.PI*2);g.fill();g.strokeStyle='#a6dbf378';g.lineWidth=1.4;g.stroke();
  for(let i=0;i<130;i++){const x=hash(i,1)*w,y=hash(i,2)*h;if(Math.hypot(x-w*.81,y-h*1.17)<h*.89)continue;g.globalAlpha=.23+hash(i,3)*.55;g.fillStyle=i%6?'#cae5ff':'#f8d5a9';const r=.65+hash(i,4)*1.25;g.fillRect(x,y,r,r)}
  g.globalAlpha=1;launchCache={w,h,c};return c
 }
 function launch(g,w,h,t,reduced=false){
  const time=reduced?1.35:Math.max(0,t),p=smooth(time/2.25),cx=w*(.74-.35*p),cy=h*(.34+.19*p),scale=h*.69;
  g.save();g.drawImage(starBackdrop(w,h),0,0);const intensity=.65+.24*(reduced?.5:Math.sin(time*7)*.5+.5);
  // The ship is the actual original hangar shuttle sprite, not a concept mock-up.
  g.save();g.translate(cx,cy);g.rotate(-.055-.055*p);
  for(const [ex,ey] of [[.28,-.13],[.07,-.29]]){g.save();g.translate(scale*ex,scale*ey);g.rotate(-.56);const plume=g.createLinearGradient(0,0,scale*.95,0);plume.addColorStop(0,'#d0feffed');plume.addColorStop(.22,'#7cdaffb3');plume.addColorStop(1,'#398cff00');g.globalAlpha=intensity;g.fillStyle=plume;g.beginPath();g.moveTo(0,-scale*.07);g.quadraticCurveTo(scale*.35,-scale*.075,scale*.95,0);g.quadraticCurveTo(scale*.35,scale*.075,0,scale*.07);g.closePath();g.fill();g.restore()}
  if(!RemakeArt.shuttle(g,0,0,scale)){poly(g,[[-scale*.49,-scale*.13],[scale*.48,-scale*.1],[scale*.65,0],[scale*.44,scale*.14],[-scale*.49,scale*.11]],'#8aaac2','#b9ebf7',2)}
  g.restore();
  const shade=g.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#0510218a');shade.addColorStop(.40,'#05102100');shade.addColorStop(1,'#051021e3');g.fillStyle=shade;g.fillRect(0,0,w,h);
  g.fillStyle='#c9f7fa';g.font='bold '+Math.max(12,h*.078)+'px system-ui';g.textAlign='left';g.fillText('星際探索號',w*.045,h*.20);
  g.fillStyle='#d5f0fa';g.font='bold '+Math.max(14,h*.10)+'px system-ui';g.fillText('任務啟航',w*.045,h*.83);
  g.fillStyle='#91bfce';g.font=Math.max(10,h*.049)+'px system-ui';g.fillText('航行準備完成',w*.045,h*.92);
  g.fillStyle='#7cebd3';g.fillRect(w*.045,h*.96,w*.24*Math.max(.15,p),2);g.restore()
 }
 function ground(g,x,y,{ghost=false,dark=false,low=false,color='#9fdde3'}={}){
  // Only visible players call this, after fog visibility has been applied. A cached
  // alpha texture produces soft contact shadow; never illuminates outside the sight radius.
  if(ghost)return;
  if(!shadowCache){shadowCache=canvasOf(96,48);const a=shadowCache.getContext('2d');a.save();a.translate(48,24);a.scale(1,.5);const r=a.createRadialGradient(0,0,1,0,0,46);r.addColorStop(0,'#030915ae');r.addColorStop(.55,'#03091570');r.addColorStop(1,'#03091500');a.fillStyle=r;a.fillRect(-48,-48,96,96);a.restore()}
  g.save();g.globalAlpha*=.65;g.drawImage(shadowCache,x-32,y-11,76,26);g.restore();
  if(dark||low)return;g.save();g.globalAlpha*=.36;ell(g,x+3,y+1,29,10,null,color+'50',1);g.restore()
 }
 function link(g,x1,y1,x2,y2,pulse,mode='idle',reduced=false){
  if(![x1,y1,x2,y2].every(Number.isFinite)||Math.hypot(x2-x1,y2-y1)>280)return;
  const c=mode==='retry'?'#ffbd85':'#a0f5da',a=reduced?.65:Math.max(.28,clamp(pulse)*.75);
  g.save();g.globalAlpha*=a;g.strokeStyle=c;g.lineWidth=1.4;g.lineCap='round';g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo((x1+x2)/2,(y1+y2)/2-9,x2,y2);g.stroke();ell(g,x2,y2,4,3,null,c,1.5);
  if(!reduced&&pulse>.12){for(let i=0;i<3;i++){const p=clamp(1-pulse+i*.18);ell(g,x1+(x2-x1)*p,y1+(y2-y1)*p-18*p*(1-p),1.5,1.5,c)}}
  g.restore()
 }
 function alert(g,x,y,type,strength,reduced=false){
  const c=tone[type];if(!c||strength<=0)return;
  g.save();g.globalAlpha*=reduced?.75:Math.max(.15,strength);const yy=y-72;
  poly(g,[[x-9,yy+7],[x,yy-9],[x+9,yy+7]],'#16283de6',c,1.4);g.fillStyle=c;g.font='bold 13px system-ui';g.textAlign='center';g.fillText('!',x,yy+5);g.restore()
 }
 return {CrisisReaction,observe,current,mergeDepth,launch,ground,link,alert,tone,duration};
})();
