/* Alpha 12: purely visual character performance; independent of rules and network authority. */
'use strict';
globalThis.RemakeActing=(()=>{
 const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,Number.isFinite(x)?x:0));
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const mix=(a,b,t)=>a+(b-a)*t;
 const pulse=(t,a,b,c)=>smooth((t-a)/Math.max(.001,b-a))*(1-smooth((t-b)/Math.max(.001,c-b)));
 function seed(key){let h=2166136261;for(const c of String(key??'')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)%4200/1000}
 function blink(t){
  // Infrequent, short, continuous eyelids. An occasional second blink, no strobe.
  const k=Math.floor(t/4.8),q=((t%4.8)+4.8)%4.8;
  return Math.max(pulse(q,2.68,2.775,2.93),k%3===1?pulse(q,3.14,3.23,3.38):0)
 }
 function sample({pose='idle',ambient=0,elapsed=0,gait=null,move=false,workPulse=0,workMode='idle',reduced=false}={}){
  const t=Math.max(0,Number(elapsed)||0),a=Number(ambient)||0,weight=reduced?0:clamp(gait?.weight??(move?1:0)),run=reduced?0:clamp(gait?.runMix??(gait?.running?1:0)),step=Math.sin(gait?.phase??a*13)*weight;
  const o={pose,left:step*(.24+.20*run),right:-step*(.24+.20*run),leftElbow:-step*.11,rightElbow:step*.11,tilt:0,lift:0,head:0,headY:0,blink:reduced?0:blink(a),weight,run,step,workPulse:clamp(workPulse),workMode};
  const layer=(w,v)=>{for(const [k,val] of Object.entries(v))o[k]=mix(o[k],val,w)};
  if(pose==='working'){
   const w=reduced?1:smooth(t/.18),tap=reduced?.45:clamp(workPulse),scan=reduced?0:Math.sin(a*5.4);
   layer(w,{left:-.19-.10*scan,right:-.63-.23*tap-.06*scan,leftElbow:-.23,rightElbow:-.32-.20*tap,tilt:.035,head:.07,headY:1.1,weight:0,step:0});
   o.blink=Math.max(o.blink,reduced?0:.12*tap)
  } else if(pose==='alert'){
   const w=reduced?0:pulse(t,0,.24,1.4);
   // Upper-body reaction blends over the existing gait, leaving travel and leg phase intact.
   layer(w,{left:.55,right:-.57,leftElbow:-.22,rightElbow:-.24,tilt:-.06,head:-.10,headY:-1.4});
  } else if(pose==='strike'){
   const p=clamp(t/.85),wind=pulse(p,0,.19,.42),hit=pulse(p,.19,.45,1),w=reduced?0:Math.max(wind,hit);
   layer(w,{left:.27*wind+.36*hit,right:.48*wind-1.27*hit,leftElbow:.12,rightElbow:-.28-.43*hit,tilt:.14*hit-.05*wind,lift:3.5*hit,head:-.10*hit,weight:0,step:0})
  } else if(pose==='celebrate'||pose==='triumph'){
   const w=reduced?.75:smooth(t/.24)*(pose==='celebrate'?1-smooth((t-.42)/.25):1);
   const beat=reduced?0:Math.sin(a*6),jump=reduced?0:Math.pow(Math.max(0,Math.sin(a*5.2)),2)*5.3;
   layer(w,{left:1.38+.17*beat,right:-1.48+.14*beat,leftElbow:.27,rightElbow:-.25,tilt:.035*beat,lift:jump,head:-.05*beat,weight:0,step:0})
  } else if(pose==='defeat'){
   const w=reduced?1:smooth(t/.5);
   layer(w,{left:-.17,right:.13,leftElbow:-.08,rightElbow:.08,tilt:.11,head:.15,headY:2.0,weight:0,step:0});if(!reduced)o.blink=Math.max(o.blink,.22)
  } else if(pose==='ejected'){
   const w=reduced?1:smooth(t/.3),sway=reduced?0:Math.sin(a*2.7);
   layer(w,{left:.55+.08*sway,right:-.55+.08*sway,leftElbow:-.36,rightElbow:.36,tilt:.075*sway,head:-.04*sway,weight:0,step:0})
  } else if(pose==='ghost'){
   const w=reduced?1:smooth(t/.3),sway=reduced?0:Math.sin(a*2.1);
   layer(w,{left:.22+.08*sway,right:-.17+.08*sway,leftElbow:-.08,rightElbow:.08,tilt:.035*sway,lift:reduced?0:2.2*sway,head:-.035*sway,weight:0,step:0})
  }
  if(reduced){o.blink=0;o.lift=0;o.tilt=0;o.head=0}
  return o
 }
 function ghost(t,reduced=false){return reduced?{hover:7,trail:0}:{hover:9+3*Math.sin(t*2.4),trail:.20+.08*Math.sin(t*2.4)}}
 function fall(age,reduced=false){const p=reduced?1:smooth(Math.max(0,age)/.62);return {progress:p,angle:mix(Math.PI/2,-.22,p),rise:(1-p)*5,impact:reduced?0:pulse(age,.32,.55,.95)}}
 return {sample,seed,blink,ghost,fall,smooth}
})();
