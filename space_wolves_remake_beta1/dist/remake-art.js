/* Alpha 8 production sprites: composited original raster art; collision geometry is untouched. */
'use strict';
globalThis.RemakeArt=(()=>{
 const source=globalThis.RemakeArtData, images={gear:[],crew:[],floor:[],damage:[],special:[],scenery:[],presentation:[]},variants=new Map();
 let complete=0,failed=0;
 const work=[];
 for(const kind of Object.keys(images))for(const [i,asset] of source[kind].entries()){
  const im=new Image(),item={...asset,im,ready:false};images[kind].push(item);
  work.push(new Promise(resolve=>{im.onload=()=>{item.ready=true;complete++;resolve()};im.onerror=()=>{failed++;resolve()};im.src=asset.src}));
 }
 const ready=Promise.all(work);
 const special={powerRack:[0,87,118],engineCore:[2,121,106],navigation:[4,104,109],dish:[6,95,111],medPod:[8,108,112],robotArm:[10,95,111]};
 const mapping={hologram:[0,129,118],console:[1,102,95],screen:[1,100,94],plant:[2,82,100],bench:[3,107,76],bed:[4,100,100],medPod:[4,100,100],reactor:[5,86,119],tank:[7,74,108],crate:[6,99,87],cabinet:[7,76,110],powerRack:[5,83,118],engineCore:[5,85,120],navigation:[8,88,103],dish:[8,78,97],robotArm:[8,85,99],table:[8,74,87],cover:[6,100,90]};
 function sceneAsset(p,damage){
  if(damage)return null;
  if(p.type==='shuttle')return [0,130,103];
  if(p.type==='bed'&&p.room?.kind==='quarters')return [2,110,100];
  if(p.type==='screen'&&p.room?.kind==='observation')return [3,93,114];
  return null;
 }
 function drawAsset(g,a,x,y,w,h){const ratio=Math.min(w/a.w,h/a.h),ww=a.w*ratio,hh=a.h*ratio;
  g.save();g.translate(x,y);ell(g,0,3,Math.min(43,ww*.43),15,'#030a147a');g.drawImage(a.im,-ww/2,17-hh,ww,hh);g.restore()
 }
 function prop(p,g,damage=false){
  const sc=sceneAsset(p,damage),scene=sc&&images.scenery[sc[0]];
  if(scene?.ready){drawAsset(g,scene,...iso(p.x,p.y),sc[1],sc[2]);return true}
  const q=mapping[p.type];if(!q)return false;let [i,w,h]=q,a=damage&&images.damage[i]?.ready?images.damage[i]:images.gear[i];const spec=special[p.type],extra=spec&&images.special[spec[0]+(damage?1:0)];if(extra?.ready){a=extra;w=spec[1];h=spec[2]}if(!a.ready)return false;
  drawAsset(g,a,...iso(p.x,p.y),w,h);return true;
 }
 function exteriorPod(g,x,y){const a=images.scenery[1];if(!a?.ready)return false;drawAsset(g,a,x,y,190,145);return true}
 function deck(g,r,x,y){
  const kind=r.kind,i=['bridge','observation','security','comms'].includes(kind)?1:['med','lab','oxygen','coolant'].includes(kind)?3:['corridor','service','storage','workshop','reactor','engine','power','hangar'].includes(kind)?2:0,a=images.floor[i];if(!a.ready)return false;
  const [px,py]=iso(x,y);g.save();g.transform(TW,TH,-TW,TH,px,py);const span=2,s=a.w/span,sy=a.h/span;
  g.globalAlpha=.97;g.drawImage(a.im,(x%span)*s,(y%span)*sy,s,sy,0,0,1.004,1.004);
  g.globalAlpha=(kind==='corridor'||kind==='service')?.09:.14;g.fillStyle=r.c;g.fillRect(0,0,1,1);g.restore();return true;
 }
 function wallTexture(g,r,a,b,h,front){
  const f=images.floor[r.kind==='bridge'?1:0];if(!f.ready)return false;
  const dx=b[0]-a[0],dy=b[1]-a[1];g.save();g.transform(dx,dy,0,-h,a[0],a[1]);g.drawImage(f.im,0,0,f.w,f.h,0,0,1,1);g.fillStyle=front?'#0b17273d':'#162c3e44';g.fillRect(0,0,1,1);g.restore();return true;
 }
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const clamp=v=>Math.max(0,Math.min(255,v));
 const hairMap=[0,2,1,3,4,5,6,7];
 const fixedCostumes=Object.freeze({'#d23f47':['30210331','rescue'],'#244a9b':['25101453','pilot'],'#98602f':['11331342','mining'],'#237d53':['57021121','bio'],'#78429f':['66320413','astro'],'#3b4354':['74030043','guard'],'#a6be35':['43552412','hazard']});
 const ease=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
 function tintPixel(p,k,t,l,m){const scaled=t.map(v=>clamp(v*l));for(let c=0;c<3;c++)p[k+c]=p[k+c]*(1-m)+scaled[c]*m}
 // Source coordinates are calibrated against crew[0]; the original crops have
 // different widths because of hairstyles. Map through the shared atlas cell.
 const sourcePoint=(a,x,y)=>{const base=source.crew[0].origin;return [(base[0]+x/188*base[2]-a.origin[0])*a.w/a.origin[2],(base[1]+y/300*base[3]-a.origin[1])*a.h/a.origin[3]]};
 const armShapes=[
  {shoulder:[66,173],elbow:[52,204],points:[[32,162],[83,162],[82,180],[74,194],[69,211],[66,223],[65,242],[35,242],[30,225],[33,194]]},
  {shoulder:[139,173],elbow:[150,204],points:[[132,162],[168,162],[174,197],[171,228],[164,242],[137,242],[139,222],[140,204],[135,186]]}
 ];
 function polygon(g,points){g.beginPath();points.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.closePath()}
 function cutArm(cv,a,points,from,to){
  const pts=points.map(q=>sourcePoint(a,...q)),y0=Math.max(0,Math.floor(sourcePoint(a,0,from)[1])),y1=Math.min(a.h,Math.ceil(sourcePoint(a,0,to)[1])),x0=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[0])))),x1=Math.min(a.w,Math.ceil(Math.max(...pts.map(p=>p[0]))));
  const layer=document.createElement('canvas');layer.width=Math.max(1,x1-x0);layer.height=Math.max(1,y1-y0);const g=layer.getContext('2d');g.translate(-x0,-y0);polygon(g,pts);g.clip();g.drawImage(cv,0,0);return {layer,x:x0,y:y0,w:layer.width,h:layer.height}
 }
 function rigFor(cv,a,pixels){
  const split=Math.floor(a.h*.548),leg=Math.floor(a.h*.80),torso=document.createElement('canvas');torso.width=a.w;torso.height=leg-split;const g=torso.getContext('2d');g.drawImage(cv,0,split,a.w,leg-split,0,0,a.w,leg-split);
  g.globalCompositeOperation='destination-out';
  for(const [i,s] of armShapes.entries()){const pts=s.points.map(([x,y])=>sourcePoint(a,x+(i===0?-3:3),y));polygon(g,pts.map(([x,y])=>[x,y-split]));g.fill()}
  g.globalCompositeOperation='source-over';
  const arms=armShapes.map(s=>({shoulder:sourcePoint(a,...s.shoulder),elbow:sourcePoint(a,...s.elbow),wrist:sourcePoint(a,...(s.shoulder[0]<100?[49,226]:[151,226])),upper:cutArm(cv,a,s.points,162,208),lower:cutArm(cv,a,s.points,199,242)}));
  // Sample the recolored cheek itself for eyelids; avoids a mismatched skin tone.
  const cheeks=[[94,125],[140,115]].map(([x,y])=>{
   const [ax,ay]=sourcePoint(a,x,y);let n=0,r=0,gr=0,b=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const k=(Math.round(ay+dy)*a.w+Math.round(ax+dx))*4;if(pixels[k+3]>180){r+=pixels[k];gr+=pixels[k+1];b+=pixels[k+2];n++}}
   return n?'#'+[r,gr,b].map(v=>Math.round(v/n).toString(16).padStart(2,'0')).join(''):'#efba96'
  });
  return {torso,arms,cheeks}
 }
 function armDraw(g,arm,W,H,a,rot,elbowRot){
  const k=H/a.h,point=p=>[p[0]*k-W/2,p[1]*k-H],s=point(arm.shoulder),e=point(arm.elbow);
  const part=(p,pivot)=>g.drawImage(p.layer,p.x*k-W/2-pivot[0],p.y*k-H-pivot[1],p.w*k,p.h*k);
  g.save();g.translate(...s);g.rotate(rot);part(arm.upper,s);g.translate(e[0]-s[0],e[1]-s[1]);g.rotate(elbowRot);part(arm.lower,e);g.restore()
 }
 function handPoint(arm,W,H,a,rot,elbowRot){
  const k=H/a.h,point=p=>[p[0]*k-W/2,p[1]*k-H],s=point(arm.shoulder),e=point(arm.elbow),w=point(arm.wrist),r=(x,y,t)=>[x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t)];
  const u=r(e[0]-s[0],e[1]-s[1],rot),v=r(w[0]-e[0],w[1]-e[1],rot+elbowRot);return [s[0]+u[0]+v[0],s[1]+u[1]+v[1]]
 }
 function heldTool(g,x,y,style,pulse,mode){
  const color=mode==='retry'?'#ffb47b':'#94f7df';g.save();g.translate(x,y);g.rotate(-.18);const active=Math.max(0,Math.min(1,pulse));
  if(style==='gauge'){rr(g,-2,-9,14,14,4,'#234359','#b9e0dd');ell(g,5,-3,4.5,4.5,'#112936',color,1);g.strokeStyle=color;g.beginPath();g.moveTo(5,-3);g.lineTo(5+3*Math.cos(active*2),-3-3*Math.sin(active*2));g.stroke()}
  else if(style==='match'){rr(g,-2,-9,15,11,3,'#25485d','#b7e5e3');rr(g,6,-6,4,5,1,color);rr(g,0,-6,3,4,1,'#d5e6eb')}
  else if(style==='switch'){rr(g,-2,-6,15,7,2,'#425562','#c1d2d5');ell(g,12,-2,4.7,4.7,null,color,2);rr(g,-4,-8,6,12,3,'#2a3c4c','#b3dae0')}
  else{rr(g,-2,-9,17,12,3,'#173b50','#a4dedf');for(let i=0;i<3;i++)rr(g,1,-6+i*2.5,10-i*2,1.1,.5,color)}
  if(active>.2){g.globalAlpha*=active*.7;ell(g,14,-4,4,2.4,color)}g.restore()
 }
 function eyelid(g,x,y,skin,closure,small=false){
  if(closure<.025)return;const rx=small?4.55:5.15,ry=5.05;g.save();g.globalAlpha*=Math.min(1,closure*1.35);
  const lid=g.createLinearGradient(x,y-ry,x,y+ry);lid.addColorStop(0,shade(skin,.91));lid.addColorStop(.62,skin);lid.addColorStop(1,shade(skin,1.035));ell(g,x,y,rx,ry,lid);
  if(closure>.22){g.globalAlpha*=Math.min(1,(closure-.22)*2.2);g.strokeStyle='#60433c';g.lineWidth=1.25;g.lineCap='round';g.beginPath();g.moveTo(x-rx*.76,y+.2);g.quadraticCurveTo(x,y+1.5,x+rx*.77,y-.1);g.stroke()}g.restore()
 }
 function variant(color,look){
  const v=validLook(look),key=color+'|'+v.slice(0,3)+v[7];
  if(variants.has(key)){const c=variants.get(key);variants.delete(key);variants.set(key,c);return c}
  const [hair,ht,sk,,,,,suit]=v.split('').map(Number),a=images.crew[hairMap[hair]];if(!a.ready)return null;
  const cv=document.createElement('canvas');cv.width=a.w;cv.height=a.h;const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(a.im,0,0);const px=g.getImageData(0,0,a.w,a.h),p=px.data,ct=rgb(color),hairRGB=rgb(HAIR_TINTS[ht]),skinRGB=rgb(SKIN_TINTS[sk]),[ox,oy,ow,oh]=a.origin;
  for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
   const k=4*(y*a.w+x);if(p[k+3]<10)continue;const [r,gr,b]=[p[k],p[k+1],p[k+2]],lum=.299*r+.587*gr+.114*b,u=ox+x/a.w*ow,z=oy+y/a.h*oh;
   const warmth=r-gr,blue=b-r,faceZone=u>.335&&u<.765&&z>.125&&z<.53;
   if(z>.54){
    // Preserve silver knee / shoulder plates; hue of suit fabric and luminous piping is player identification.
    const fabric=ease(blue,0,20)*ease(165-lum,0,70),trim=ease(gr-r,10,55)*ease(b-r,8,55);
    if(fabric>.04||trim>.04)tintPixel(p,k,ct,Math.max(.30,Math.min(1.3,lum/118)),Math.max(fabric*.83,trim*.77));
    if(suit!==0&&Math.abs(r-gr)<34&&Math.abs(gr-b)<44&&lum>95){let metal=suit===1?[222,226,230]:suit===2?[188,143,94]:[75,87,120];tintPixel(p,k,metal,lum/155,.42)}
   }else if(faceZone&&r>145&&warmth>12&&gr-b>8&&r>b+24){
    let m=ease(warmth,12,32)*ease(gr-b,8,24)*ease(z,.125,.19)*ease(.55-z,0,.07);if(sk!==0)tintPixel(p,k,skinRGB,lum/193,m*.8);
   }else if(z<.51&&u>.21&&u<.76){
    // Hair mask: protect glass rim and the face. Silver hair uses the same anchored tint zone.
    const brown=ease(warmth,1,16)*ease(gr-b,0,14),dark=(hair===4||hair===7)?ease(185-lum,0,100)*ease(25-Math.abs(r-b),0,24):0;
    const protectFace=1-ease(z,.25,.36)*ease(u,.39,.52),m=Math.max(brown,dark)*ease(z,.025,.10)*ease(.53-z,0,.075)*protectFace;
    if(m>.03)tintPixel(p,k,hairRGB,Math.max(.25,Math.min(1.35,lum/(hair===7?175:hair===3?155:105))),m*.76);
   }
  }
  g.putImageData(px,0,0);const out={cv,a,rig:rigFor(cv,a,p)};variants.set(key,out);if(variants.size>64)variants.delete(variants.keys().next().value);return out
 }
 function astronautSprite(g,x,y,c,phase,move,face,scale,outfit,look,pose,motion){
  const v=validLook(look),[hair,ht,skin,eyes,shape,accessory,emblem,suit]=v.split('').map(Number);
  const asset=variant(c,v);if(!asset)return false;const {cv,a,rig}=asset,anim=!motionReduced();
  const act=RemakeActing.sample({pose,ambient:phase,elapsed:motion?.actionTime??Math.max(.3,phase),gait:motion,move,workPulse:motion?.workPulse??0,workMode:motion?.workMode,reduced:!anim});
  const weight=act.weight,run=act.run,phi=motion?.phase??phase*13,sine=Math.sin(phi),stride=act.step;
  const breathe=anim?Math.sin(phase*2.4)*(1-weight):0,bob=weight*sine*sine*(2.1+1.8*run)+breathe*.62+act.lift;
  const H=94,W=H*a.w/a.h,top=-H,[ox,oy,ow,oh]=a.origin;
  const coord=(u,z)=>[(u-ox)/ow*W-W/2,(z-oy)/oh*H-H];
  const side=anim?(motion?.face??face):face,turnWidth=anim?(motion?.turnScale??1):1;
  g.save();g.translate(x,y);g.scale(scale,scale);ell(g,0,1,Math.max(17,25-bob*.38),Math.max(4,8-bob*.16),'#0007');
  g.translate(0,-bob);g.scale((side<0?-1:1)*turnWidth,1);
  if(anim)g.rotate((motion?.lean!=null?motion.lean*(side<0?-1:1):weight*(.035+.07*run))+stride*.027+breathe*.005+act.tilt);
  const split=Math.floor(a.h*.548),topH=H*split/a.h,shapeScale=[1,.96,1.065,.925][shape];
  const leg=Math.floor(a.h*.80),midH=H*(leg-split)/a.h,half=Math.floor(a.w/2),legH=H*(a.h-leg)/a.h,legY=top+topH+midH-.65;
  const lift=(3.5+2.1*run)*weight,spread=(1.0+1.2*run)*stride;
  g.drawImage(cv,0,leg,half,a.h-leg,-W/2+spread,legY-Math.max(0,sine)*lift,W*half/a.w,legH+.8);
  g.drawImage(cv,half,leg,a.w-half,a.h-leg,-W/2+W*half/a.w-spread,legY-Math.max(0,-sine)*lift,W*(a.w-half)/a.w,legH+.8);
  // Layer the farther arm, reconstructed suit torso and visible near arm.
  // The baked original textures carry through outfit and skin recolors.
  const still=Math.abs(act.left)+Math.abs(act.right)+Math.abs(act.leftElbow)+Math.abs(act.rightElbow)<.018;
  if(still)g.drawImage(cv,0,split,a.w,leg-split,-W/2,top+topH,W,midH+.45);
  else{armDraw(g,rig.arms[1],W,H,a,act.right,act.rightElbow);g.drawImage(rig.torso,-W/2,top+topH,W,midH+.45);armDraw(g,rig.arms[0],W,H,a,act.left,act.leftElbow)}
  if(pose==='working'){const [hx,hy]=handPoint(rig.arms[1],W,H,a,act.right,act.rightElbow);heldTool(g,hx,hy,motion?.workStyle,act.workPulse,act.workMode)}
  const [bx,by]=coord(.57,.614);
  if(emblem===0)starPath(g,bx,by,3.5,'#c6fff5','#426878');else if(emblem===1)poly(g,[[bx,by-4],[bx+4,by],[bx,by+4],[bx-4,by]],'#93fff0');else if(emblem===2)ell(g,bx,by,3.5,3.5,null,'#b9fff2',1.6);else if(emblem===3){rr(g,bx-1,by-4,2,8,1,'#c5fff4');rr(g,bx-4,by-1,8,2,1,'#c5fff4')}else if(emblem===4)poly(g,[[bx,by-4],[bx+4,by+3],[bx-4,by+3]],'#c5fff4');else{ell(g,bx,by,3.5,3.5,'#cbfff2');ell(g,bx+1.6,by-1.2,3.3,3.3,'#40536a')}
  // Beta 2 original uniforms: independent cosmetic trim, keyed to the exact fixed character palette.
  // Legacy characters and old custom looks are not modified.
  const costume=fixedCostumes[String(c).toLowerCase()];
  if(costume&&costume[0]===v){
   const pt=(u,z)=>coord(u,z),mark=(u,z,w,h,r,f,s)=>{const [x,y]=pt(u,z);rr(g,x-w/2,y-h/2,w,h,r,f,s)};
   const line=(a,b,c,wd=1.7)=>{g.save();g.beginPath();g.moveTo(...pt(...a));g.lineTo(...pt(...b));g.strokeStyle=c;g.lineWidth=wd;g.lineCap='round';g.stroke();g.restore()};
   const st=costume[1];
   if(st==='rescue'){line([.43,.665],[.66,.665],'#FBE8CA',2.4);mark(.46,.700,6,5,1.3,'#E5ECEF','#A9BECD');line([.43,.704],[.49,.704],'#D83F42',1.5)}
   if(st==='pilot'){line([.44,.585],[.51,.66],'#9ADBF7',2.25);line([.66,.586],[.62,.665],'#9ADBF7',2.25);mark(.55,.692,6,4,1,'#24374A','#8BB9DC')}
   if(st==='mining'){mark(.47,.687,7,7,1.4,'#4D342A','#DCAC6E');mark(.65,.687,7,7,1.4,'#4D342A','#DCAC6E');line([.49,.705],[.64,.705],'#D3A453',2.3)}
   if(st==='bio'){line([.43,.655],[.65,.655],'#C6EDC5',2.3);mark(.62,.685,5,7,2,'#BCE5C0','#315846');line([.60,.677],[.64,.698],'#508B56',1)}
   if(st==='astro'){line([.45,.585],[.65,.66],'#D3B3ED',2.2);mark(.62,.691,7,6,1.4,'#402B67','#B994F3');starPath(g,...pt(.62,.691),2,'#FFF0AB')}
   if(st==='guard'){mark(.47,.598,9,6,2,'#454F64','#849AAC');mark(.66,.598,9,6,2,'#454F64','#849AAC');line([.45,.67],[.63,.67],'#8594AC',2.6);mark(.55,.694,9,5,1,'#2B3444','#637C98')}
   if(st==='hazard'){line([.43,.65],[.66,.65],'#E1F580',3.4);for(const i of [0,1,2])line([.45+i*.06,.637],[.48+i*.06,.665],'#414944',1.6);mark(.62,.696,6,5,1,'#343B31','#D1E363')}
  }
  g.save();g.translate(stride*.9,breathe*.20+act.headY);g.translate(0,top+topH);g.rotate(act.head);g.translate(0,-(top+topH));
  g.save();g.translate(0,-9);drawHeadwear(g,outfit,c);g.restore();
  g.drawImage(cv,0,0,a.w,split,-W*shapeScale/2,top,W*shapeScale,topH+.45);
  const [ex1,ey1]=coord(.510,.355),[ex2,ey2]=coord(.650,.333);
  if(eyes!==0&&eyes!==4){const shadeEye=EYE_TINTS[eyes];for(const [ex,ey] of [[ex1,ey1],[ex2,ey2]]){ell(g,ex*shapeScale+.8,ey+1,2,2.4,shadeEye+'84');ell(g,ex*shapeScale-.8,ey-.9,.8,.9,'#fff8')}}
  eyelid(g,ex1*shapeScale,ey1,rig.cheeks[0],act.blink,false);eyelid(g,ex2*shapeScale,ey2,rig.cheeks[1],eyes===4?1:act.blink,true);
  // The eyelids are painted underneath eyewear.
  if(accessory===1){for(const [ex,ey] of [[ex1,ey1],[ex2,ey2]])ell(g,ex*shapeScale,ey,6.4,6.1,null,'#29334b',1.2);g.strokeStyle='#29334b';g.lineWidth=1.1;g.beginPath();g.moveTo(ex1*shapeScale+6,ey1);g.lineTo(ex2*shapeScale-6,ey2);g.stroke()}
  else if(accessory===2){const [hx,hy]=coord(.39,.19);rr(g,hx,hy,9,2.7,1,'#f7d59b','#8a6941')}
  else if(accessory===3){const [fx,fy]=coord(.52,.445);for(let i=0;i<3;i++)ell(g,fx-4+i*2.6,fy+(i%2),.7,.6,'#965940')}
  else if(accessory===4){const [hx,hy]=coord(.39,.19);starPath(g,hx,hy,4.6,'#f9e5a0','#997d52')}
  if(pose==='celebrate'||pose==='triumph'){const [cx,cy]=coord(.52,.434),[dx,dy]=coord(.67,.405);g.save();g.globalAlpha*=.34;ell(g,cx*shapeScale,cy,3.1,1.45,'#f89a93');ell(g,dx*shapeScale,dy,2.5,1.25,'#f89a93');g.restore()}
  if(pose==='working'||pose==='strike'||pose==='defeat'||pose==='ejected'||pose==='alert'){g.save();g.strokeStyle='#5c443caa';g.lineWidth=1.25;g.lineCap='round';for(const [ex,ey,sign] of [[ex1,ey1,1],[ex2,ey2,-1]]){g.beginPath();g.moveTo(ex*shapeScale-3,ey-5-sign);g.lineTo(ex*shapeScale+3,ey-5+((pose==='defeat'||pose==='ejected')?-sign:sign));g.stroke()}g.restore()}
  g.restore();
  if(pose==='celebrate'||pose==='triumph'){if(anim)for(const k of [-1,1])starPath(g,k*(W*.57+3),-74+Math.sin(phase*8)*4,3,'#ffe39d','#fff5c4')}
  g.restore();return true
 }
 function shuttle(g,x,y,size){const a=images.scenery[0];if(!a?.ready)return false;const h=size*a.h/a.w;g.drawImage(a.im,x-size/2,y-h/2,size,h);return true}
 function banner(g,i,w,h){const a=images.presentation[i];if(!a?.ready)return false;const s=Math.max(w/a.w,h/a.h),dw=a.w*s,dh=a.h*s;g.drawImage(a.im,(w-dw)/2,(h-dh)/2,dw,dh);return true}
 return {banner,shuttle,ready,prop,exteriorPod,hasExteriorPod:()=>!!images.scenery[1]?.ready,deck,wallTexture,astronautSprite,hasProp:p=>!!mapping[p.type]&&images.gear[mapping[p.type][0]].ready,status:()=>({complete,failed,total:Object.values(images).reduce((n,list)=>n+list.length,0),variants:variants.size,special:images.special.filter(a=>a.ready).length,scenery:images.scenery.filter(a=>a.ready).length}),specialTypes:Object.keys(special)};
})();
