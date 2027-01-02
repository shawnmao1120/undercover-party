/* Alpha 10: presentation-only locomotion, bounded snapshot motion and adaptive frame pacing.
   No player speed, collision, vision, role or server rules are changed by this module. */
'use strict';
globalThis.RemakeMotion=(()=>{
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 const damp=(a,b,dt,tau)=>a+(b-a)*(-Math.expm1(-dt/tau));
 const TAU=Math.PI*2;
 class Gait {
  constructor(p,time){this.reset(p,time)}
  reset(p,time){this.x=p.x;this.y=p.y;this.t=time;this.phase=0;this.speed=0;this.weight=0;this.run=0;this.face=p.face<0?-1:1;this.turn=this.face;this.lean=0;this.ghost=!!p.ghost;this.moving=false}
  update(p,time){
   const dt=time-this.t,dx=p.x-this.x,dy=p.y-this.y,d=Math.hypot(dx,dy);
   if(dt<0||dt>.35||!Number.isFinite(d)||d>Math.max(.90,dt*7.5)||this.ghost!==!!p.ghost){this.reset(p,time);return this.sample()}
   if(dt<=0)return this.sample();
   const raw=d/dt,active=d>1e-5&&raw>.10;
   this.moving=active;
   this.speed=damp(this.speed,active?raw:0,dt,active?.055:.085);
   this.weight=damp(this.weight,active?clamp(raw/.8,0,1):0,dt,active?.075:.105);
   this.run=damp(this.run,clamp((this.speed-3.65)/1.35,0,1),dt,.11);
   if(active)this.phase=(this.phase+d*3.8)%TAU;
   const face=p.face===-1?-1:p.face===1?1:this.face;
   this.face=face;
   // Brief turn anticipation. Never change the logical position or facing.
   this.turn=damp(this.turn,face,dt,.055);
   this.lean=damp(this.lean,active?clamp((dx-dy)/Math.max(d,1e-5),-1,1)*(.036+.047*this.run):0,dt,.085);
   this.x=p.x;this.y=p.y;this.t=time;
   if(this.weight<.003){this.weight=0;this.speed=0;this.run=0}
   return this.sample()
  }
  sample(){return {moving:this.moving,running:this.moving&&this.speed>4.25,phase:this.phase,speed:this.speed,weight:this.weight,runMix:this.run,face:this.turn<0?-1:1,turnScale:.76+.24*Math.abs(this.turn),lean:this.lean}}
 }
 // Interpolate only between server-provided positions. No extrapolation / no client authority.
 // A route may round a nearby blocked corner, but must have been validated by the caller.
 class SnapshotTrack {
  constructor(p,now){this.span=.3;this.reset(p,now)}
  reset(p,now){this.x=this.tx=p.x;this.y=this.ty=p.y;this.face=this.targetFace=p.face||1;this.ghost=!!p.ghost;this.at=now;this.route=[];this.remaining=0;this.length=0;this.moving=false;this.snapped=true}
  ingest(p,now,nav){
   const gap=(now-this.at)/1000;
   if(!Number.isFinite(gap)||gap<0||gap>1.5||!!p.ghost!==this.ghost){this.reset(p,now);return}
   if(gap>=.045)this.span=damp(this.span,clamp(gap,.09,1.05),gap,.6);
   this.at=now;
   if(p.x===this.tx&&p.y===this.ty){this.targetFace=p.face||this.face;if(!this.remaining)this.face=this.targetFace;return}
   const d=Math.hypot(p.x-this.x,p.y-this.y);
   if(!Number.isFinite(d)||d>3.5||d<.0001){this.reset(p,now);return}
   const route=nav.plan(this.x,this.y,p.x,p.y);
   if(!route||!route.length){this.reset(p,now);return}
   let x=this.x,y=this.y,length=0;
   for(const [a,b] of route){length+=Math.hypot(a-x,b-y);x=a;y=b}
   if(length>4.5){this.reset(p,now);return}
   // Follow the actual polling cadence rather than landing early on every packet.
   // Long packets are bounded, and repeated idle snapshots never extend a movement.
   this.remaining=clamp((gap>=.045?gap*.72+this.span*.28:this.span)+.025,.10,1.10);
   this.length=length;this.route=route;this.tx=p.x;this.ty=p.y;this.targetFace=p.face||this.face;this.snapped=false
  }
  step(dt,nav){
   this.moving=false;if(!this.remaining||!this.route.length||dt<=0)return;
   const f=Math.min(1,dt/this.remaining),step=nav.follow(this,this.route,this.length*f);
   this.length=Math.max(0,this.length-step.distance);this.remaining=Math.max(0,this.remaining-dt);
   this.moving=step.moving;
   if(step.blocked||f===1||!this.route.length){this.x=this.tx;this.y=this.ty;this.remaining=0;this.length=0;this.route=[];this.face=this.targetFace||this.face;if(step.blocked){this.moving=false;this.snapped=true}}
  }
 }
 // A 60 Hz target on capable devices, 30 Hz fallback under sustained load. Explicit
 // battery saving always uses 30; sample accounting is independent of game simulation.
 class FramePacer{
  constructor(){this.reset()}
  reset(){this.slow=false;this.cost=0;this.bad=0;this.good=0;this.raw=0;this.lastMode=null;this.rafAt=null;this.rafMean=0}
  tick(now,mode){if(mode!==this.lastMode){this.reset();this.lastMode=mode}const gap=this.rafAt===null?0:now-this.rafAt;this.rafAt=now;if(gap>0&&gap<100)this.rafMean=this.rafMean?this.rafMean*.92+gap*.08:gap}
  fps(mode){return mode==='low'||(mode==='auto'&&this.slow)?30:60}
  shouldDraw(now,last,mode){return now<last||now-last>=1000/this.fps(mode)-1.1}
  observe(cost,mode){
   if(mode!==this.lastMode){this.reset();this.lastMode=mode}
   cost=clamp(Number(cost)||0,0,100);this.cost=this.raw?this.cost*.90+cost*.10:cost;this.raw++;
   if(mode!=='auto')return;
   if(!this.slow){this.bad=(this.cost>14||this.rafMean>22)?this.bad+1:Math.max(0,this.bad-1);if(this.bad>=18){this.slow=true;this.good=0}}
   else{this.good=(this.cost<9&&(!this.rafMean||this.rafMean<19))?this.good+1:Math.max(0,this.good-2);if(this.good>=90){this.slow=false;this.bad=0}}
  }
 }
 return {Gait,SnapshotTrack,FramePacer,damp,clamp}
})();
